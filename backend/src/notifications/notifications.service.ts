import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AppointmentStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CLINIC } from '../common/clinic.js';
import { DAILY_RUN_HOUR, bangkokDate, bangkokDayRange, bangkokHour, remindersFor } from './reminders.js';

const patientSelect = { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true, email: true } as const;

/**
 * Simulated appointment reminders. Instead of calling an SMS / e-mail provider, each message is stored in
 * `notifications` and written to the log. The (appointment, channel) unique key makes every run idempotent:
 * running twice, or the daily timer and a manual click on the same day, never sends a second copy.
 */
@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Reminders');
  private timer?: NodeJS.Timeout;
  private lastAutoRun?: string;

  constructor(private readonly prisma: PrismaService) {}

  /** Checks every 10 minutes; after 18:00 Bangkok time it sends tomorrow's reminders once a day. */
  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.REMINDERS_AUTO === 'off') return;
    this.timer = setInterval(() => void this.autoRun(), 10 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async autoRun(now = new Date()) {
    const today = bangkokDate(now);
    if (bangkokHour(now) < DAILY_RUN_HOUR || this.lastAutoRun === today) return;
    this.lastAutoRun = today;
    try {
      const r = await this.sendReminders(bangkokDate(now, 1));
      this.log.log(`daily run for ${r.date}: ${r.sent} sent, ${r.skipped} already sent, ${r.appointments} appointments`);
    } catch (e) {
      this.lastAutoRun = undefined; // try again on the next tick
      this.log.error(`daily run failed: ${(e as Error).message}`);
    }
  }

  /** Sends reminders for every upcoming appointment on `date` (YYYY-MM-DD, Bangkok). Defaults to tomorrow. */
  async sendReminders(date = bangkokDate(new Date(), 1)) {
    const { from, to } = bangkokDayRange(date);
    const appointments = await this.prisma.appointment.findMany({
      where: { startAt: { gte: from, lt: to }, status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] } },
      include: { patient: { select: patientSelect }, dentist: { select: { fullName: true } } },
      orderBy: { startAt: 'asc' },
    });

    const messages = appointments.flatMap((a) =>
      remindersFor(
        { appointmentId: a.id, status: a.status, startAt: a.startAt, endAt: a.endAt, patient: a.patient, dentistName: a.dentist.fullName },
        CLINIC,
      ),
    );

    // createMany + skipDuplicates = only the messages not sent before are inserted
    const { count } = await this.prisma.notification.createMany({ data: messages, skipDuplicates: true });
    if (count) {
      // the "gateway": log what would have gone out
      for (const m of messages) this.log.log(`[${m.channel} → ${m.recipient}] ${m.message.split('\n')[0]}`);
    }
    return { date, appointments: appointments.length, sent: count, skipped: messages.length - count };
  }

  /** Sent reminders, newest first, optionally for one appointment */
  list(q: { appointmentId?: number; take?: number }) {
    return this.prisma.notification.findMany({
      where: { appointmentId: q.appointmentId },
      include: {
        appointment: {
          select: {
            id: true,
            startAt: true,
            endAt: true,
            status: true,
            patient: { select: patientSelect },
            dentist: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      take: q.take ?? 200,
    });
  }

  /** What tomorrow's run would cover — for the button label */
  async preview(date = bangkokDate(new Date(), 1)) {
    const { from, to } = bangkokDayRange(date);
    const where = { startAt: { gte: from, lt: to }, status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] } };
    const [appointments, alreadySent] = await Promise.all([
      this.prisma.appointment.count({ where }),
      this.prisma.appointment.count({ where: { ...where, notifications: { some: {} } } }),
    ]);
    return { date, appointments, alreadySent };
  }
}
