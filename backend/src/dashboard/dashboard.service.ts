import { Injectable } from '@nestjs/common';
import { AppointmentStatus, PlanStatus, Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { todayInBangkok } from '../billing/ledger.js';
import { addMonths } from '../billing/installments.js';
import { bahtOf, satangOf } from '../common/money.js';

/** Bangkok midnight of a YYYY-MM-DD date, as an instant */
const bangkokMidnight = (date: string) => new Date(`${date}T00:00:00+07:00`);

const MONTHS_IN_CHART = 6;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Everything on the home screen in one request. Money figures are only included for admin and staff;
   * a dentist's "today" list is their own schedule.
   */
  async summary(user: AuthUser) {
    const today = todayInBangkok();
    const dayStart = bangkokMidnight(today);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    const ownOnly = user.role === Role.DENTIST ? user.id : undefined;
    const money = user.role !== Role.DENTIST;

    const [todayAppointments, activePatients, recentNoShows, noShowCount30d] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { startAt: { gte: dayStart, lt: dayEnd }, dentistId: ownOnly, status: { not: AppointmentStatus.CANCELLED } },
        include: {
          patient: { select: { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true } },
          dentist: { select: { id: true, fullName: true } },
          visit: { select: { id: true } },
        },
        orderBy: { startAt: 'asc' },
      }),
      // A patient counts once even with a plan in treatment and another in retainer
      this.prisma.patient.count({ where: { plans: { some: { status: { in: [PlanStatus.IN_TREATMENT, PlanStatus.RETAINER] } } } } }),
      this.prisma.appointment.findMany({
        where: { status: AppointmentStatus.NO_SHOW, startAt: { gte: new Date(dayStart.getTime() - 30 * 86_400_000) }, dentistId: ownOnly },
        include: {
          patient: { select: { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true } },
          dentist: { select: { id: true, fullName: true } },
        },
        orderBy: { startAt: 'desc' },
        take: 8,
      }),
      this.prisma.appointment.count({
        where: { status: AppointmentStatus.NO_SHOW, startAt: { gte: new Date(dayStart.getTime() - 30 * 86_400_000) }, dentistId: ownOnly },
      }),
    ]);

    const counts = { total: todayAppointments.length, pending: 0, confirmed: 0, arrived: 0, noShow: 0 };
    for (const a of todayAppointments) {
      if (a.status === AppointmentStatus.PENDING) counts.pending++;
      else if (a.status === AppointmentStatus.CONFIRMED) counts.confirmed++;
      else if (a.status === AppointmentStatus.ARRIVED) counts.arrived++;
      else if (a.status === AppointmentStatus.NO_SHOW) counts.noShow++;
    }

    return {
      today,
      appointments: { counts, items: todayAppointments },
      activePatients,
      noShows: { last30Days: noShowCount30d, recent: recentNoShows },
      finance: money ? await this.finance(today) : null,
    };
  }

  private async finance(today: string) {
    const monthStart = `${today.slice(0, 7)}-01`;
    const firstChartMonth = addMonths(monthStart, -(MONTHS_IN_CHART - 1));

    const [byMonth, balance, overduePatients, todayTakings] = await Promise.all([
      // Revenue per Bangkok calendar month
      this.prisma.$queryRaw<{ month: string; total: string }[]>`
        SELECT to_char(paid_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM') AS month, SUM(amount)::text AS total
        FROM payments
        WHERE paid_at >= ${bangkokMidnight(firstChartMonth)} AND voided_at IS NULL
        GROUP BY 1`,
      // Outstanding and overdue across active plans + extra charges
      this.prisma.$queryRaw<{ outstanding: string | null; overdue: string | null }[]>`
        SELECT
          SUM(amount - paid_amount)::text AS outstanding,
          SUM(CASE WHEN due_date < ${new Date(today)}::date THEN amount - paid_amount ELSE 0 END)::text AS overdue
        FROM (
          SELECT i.amount, i.paid_amount, i.due_date
            FROM installments i JOIN treatment_plans p ON p.id = i.plan_id
           WHERE p.status <> 'CANCELLED' AND i.paid_amount < i.amount
          UNION ALL
          SELECT c.amount, c.paid_amount, c.charge_date
            FROM charges c WHERE c.paid_amount < c.amount AND c.voided_at IS NULL
        ) owed`,
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT COUNT(DISTINCT p.patient_id) AS n
          FROM installments i JOIN treatment_plans p ON p.id = i.plan_id
         WHERE p.status <> 'CANCELLED' AND i.paid_amount < i.amount AND i.due_date < ${new Date(today)}::date`,
      this.prisma.payment.aggregate({ _sum: { amount: true }, _count: true, where: { paidAt: { gte: bangkokMidnight(today) }, voidedAt: null } }),
    ]);

    const totals = new Map(byMonth.map((r) => [r.month, bahtOf(satangOf(r.total))]));
    const months = Array.from({ length: MONTHS_IN_CHART }, (_, i) => {
      const m = addMonths(firstChartMonth, i).slice(0, 7);
      return { month: m, total: totals.get(m) ?? 0 };
    });
    const thisMonth = months.at(-1)!.total;
    const lastMonth = months.at(-2)?.total ?? 0;

    return {
      revenue: {
        thisMonth,
        lastMonth,
        today: bahtOf(satangOf(todayTakings._sum.amount ?? 0)),
        paymentsToday: todayTakings._count,
        months,
      },
      outstanding: bahtOf(satangOf(balance[0]?.outstanding ?? 0)),
      overdue: bahtOf(satangOf(balance[0]?.overdue ?? 0)),
      overduePatients: Number(overduePatients[0]?.n ?? 0),
    };
  }
}
