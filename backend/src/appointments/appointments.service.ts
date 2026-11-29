import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { AppointmentStatus, Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import {
  BLOCKING_STATUSES,
  canReschedule,
  validateStatusChange,
  validateTimeRange,
  type TimeRange,
} from './appointments.rules.js';
import type {
  CancelAppointmentDto,
  ConflictQuery,
  CreateAppointmentDto,
  ListAppointmentsQuery,
  RescheduleAppointmentDto,
} from './appointments.dto.js';

type Tx = Prisma.TransactionClient;

const MAX_RANGE_DAYS = 62;

/** Shape returned to clients: enough for a calendar cell without extra requests. */
const appointmentInclude = {
  patient: { select: { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true } },
  dentist: { select: { id: true, fullName: true } },
  // lets the UI know a treatment record already exists for this appointment
  visit: { select: { id: true } },
  // reminders already sent (simulated SMS / e-mail)
  notifications: { select: { channel: true, sentAt: true }, orderBy: { sentAt: 'asc' } },
} satisfies Prisma.AppointmentInclude;

const timeFmt = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short' });

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: ListAppointmentsQuery) {
    if (!q.patientId && (!q.from || !q.to)) {
      throw new BadRequestException('กรุณาระบุช่วงวันที่ (from, to) หรือ patientId');
    }
    const from = q.from ? new Date(q.from) : undefined;
    const to = q.to ? new Date(q.to) : undefined;
    if (from && to) {
      if (to <= from) throw new BadRequestException('ช่วงวันที่ไม่ถูกต้อง');
      if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
        throw new BadRequestException(`ช่วงวันที่ต้องไม่เกิน ${MAX_RANGE_DAYS} วัน`);
      }
    }
    return this.prisma.appointment.findMany({
      where: {
        dentistId: q.dentistId,
        patientId: q.patientId,
        status: q.status,
        // Anything that overlaps the window, not just what starts inside it
        ...(from && to ? { startAt: { lt: to }, endAt: { gt: from } } : {}),
      },
      include: appointmentInclude,
      orderBy: { startAt: q.patientId && !from ? 'desc' : 'asc' },
    });
  }

  async findOne(id: number) {
    const appt = await this.prisma.appointment.findUnique({ where: { id }, include: appointmentInclude });
    if (!appt) throw new NotFoundException('ไม่พบนัดหมาย');
    return appt;
  }

  /** Lets the form warn about a clash before the user presses save. */
  async conflicts(q: ConflictQuery) {
    const range = { startAt: new Date(q.startAt), endAt: new Date(q.endAt) };
    const [dentist, patient] = await Promise.all([
      this.findOverlapping(this.prisma, { dentistId: q.dentistId }, range, q.excludeId),
      q.patientId ? this.findOverlapping(this.prisma, { patientId: q.patientId }, range, q.excludeId) : [],
    ]);
    return { dentist, patient: patient.filter((p) => p.dentistId !== q.dentistId) };
  }

  create(dto: CreateAppointmentDto, user: AuthUser) {
    return this.prisma.$transaction((tx) => this.createWithin(tx, dto, user));
  }

  /**
   * Same rules as create(), inside a caller's transaction — used when a visit books the next appointment,
   * so a clash rolls back the visit too instead of leaving it saved without its follow-up.
   */
  async createWithin(tx: Tx, dto: CreateAppointmentDto, user: AuthUser) {
    const range = this.parseRange(dto.startAt, dto.endAt);
    await this.assertPatientExists(tx, dto.patientId);
    await this.assertDentist(tx, dto.dentistId);
    await this.assertNoConflicts(tx, dto.dentistId, dto.patientId, range);
    return tx.appointment.create({
      data: {
        patientId: dto.patientId,
        dentistId: dto.dentistId,
        ...range,
        reason: dto.reason,
        note: dto.note,
        createdById: user.id,
      },
      include: appointmentInclude,
    });
  }

  /** Moving an appointment sends it back to "pending" — the patient has to confirm the new time. */
  async reschedule(id: number, dto: RescheduleAppointmentDto) {
    const range = this.parseRange(dto.startAt, dto.endAt);
    return this.prisma.$transaction(async (tx) => {
      const appt = await this.getForUpdate(tx, id);
      if (!canReschedule(appt.status)) {
        throw new BadRequestException('เลื่อนได้เฉพาะนัดที่ยังรอยืนยันหรือยืนยันแล้วเท่านั้น');
      }
      const dentistId = dto.dentistId ?? appt.dentistId;
      if (dentistId !== appt.dentistId) await this.assertDentist(tx, dentistId);
      await this.assertNoConflicts(tx, dentistId, appt.patientId, range, id);
      return tx.appointment.update({
        where: { id },
        data: { ...range, dentistId, status: AppointmentStatus.PENDING },
        include: appointmentInclude,
      });
    });
  }

  async updateStatus(id: number, status: AppointmentStatus) {
    return this.prisma.$transaction(async (tx) => {
      const appt = await this.getForUpdate(tx, id);
      const error = validateStatusChange(appt, status);
      if (error) throw new BadRequestException(error);
      return tx.appointment.update({ where: { id }, data: { status }, include: appointmentInclude });
    });
  }

  async cancel(id: number, dto: CancelAppointmentDto) {
    return this.prisma.$transaction(async (tx) => {
      const appt = await this.getForUpdate(tx, id);
      const error = validateStatusChange(appt, AppointmentStatus.CANCELLED);
      if (error) throw new BadRequestException(error);
      return tx.appointment.update({
        where: { id },
        data: { status: AppointmentStatus.CANCELLED, cancelReason: dto.reason.trim() },
        include: appointmentInclude,
      });
    });
  }

  // ─── helpers ───

  private parseRange(startAt: string, endAt: string): TimeRange {
    const range = { startAt: new Date(startAt), endAt: new Date(endAt) };
    const error = validateTimeRange(range);
    if (error) throw new BadRequestException(error);
    return range;
  }

  /** Locks the row so two concurrent status changes can't both pass validation. */
  private async getForUpdate(tx: Tx, id: number) {
    const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM appointments WHERE id = ${id} FOR UPDATE`;
    if (!rows.length) throw new NotFoundException('ไม่พบนัดหมาย');
    return tx.appointment.findUniqueOrThrow({ where: { id } });
  }

  private findOverlapping(db: Tx, who: { dentistId?: number; patientId?: number }, range: TimeRange, excludeId?: number) {
    return db.appointment.findMany({
      where: {
        ...who,
        id: excludeId ? { not: excludeId } : undefined,
        status: { in: [...BLOCKING_STATUSES] },
        // Half-open overlap, same rule as rangesOverlap() and the DB constraint
        startAt: { lt: range.endAt },
        endAt: { gt: range.startAt },
      },
      include: appointmentInclude,
      orderBy: { startAt: 'asc' },
    });
  }

  /**
   * Checks both sides of a double booking: the dentist's chair and the patient's own schedule.
   * The dentist rule is also enforced by an EXCLUDE constraint, which catches two requests racing past this check.
   */
  private async assertNoConflicts(tx: Tx, dentistId: number, patientId: number, range: TimeRange, excludeId?: number) {
    const [dentistClash] = await this.findOverlapping(tx, { dentistId }, range, excludeId);
    if (dentistClash) {
      throw new ConflictException({
        message: `${dentistClash.dentist.fullName} มีนัดกับคุณ${dentistClash.patient.firstName} ${this.describe(dentistClash)} อยู่แล้ว`,
        conflict: dentistClash,
      });
    }
    const [patientClash] = await this.findOverlapping(tx, { patientId }, range, excludeId);
    if (patientClash) {
      throw new ConflictException({
        message: `คนไข้มีนัดกับ${patientClash.dentist.fullName} ${this.describe(patientClash)} อยู่แล้ว`,
        conflict: patientClash,
      });
    }
  }

  private describe(a: TimeRange) {
    return `วันที่ ${dateFmt.format(a.startAt)} เวลา ${timeFmt.format(a.startAt)}–${timeFmt.format(a.endAt)} น.`;
  }

  private async assertPatientExists(tx: Tx, id: number) {
    if (!(await tx.patient.count({ where: { id } }))) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
  }

  private async assertDentist(tx: Tx, id: number) {
    const ok = await tx.user.count({ where: { id, role: Role.DENTIST, isActive: true } });
    if (!ok) throw new BadRequestException('ทันตแพทย์ที่เลือกไม่ถูกต้อง');
  }
}
