import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { AppointmentStatus, Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AppointmentsService } from '../appointments/appointments.service.js';
import { ACTIVE_PLAN_STATUSES } from '../treatment-plans/plans.rules.js';
import { fromSatang, toSatang } from '../billing/installments.js';
import { todayInBangkok } from '../billing/ledger.js';
import type { CreateVisitDto, ListVisitsQuery, UpdateVisitDto } from './visits.dto.js';

type Tx = Prisma.TransactionClient;

const apptSelect = { id: true, startAt: true, endAt: true, status: true, reason: true } as const;

const visitInclude = {
  patient: { select: { id: true, hn: true, firstName: true, lastName: true, nickname: true } },
  dentist: { select: { id: true, fullName: true } },
  plan: { select: { id: true, type: true, title: true, status: true } },
  appointment: { select: apptSelect },
  nextAppointment: { select: { ...apptSelect, dentist: { select: { id: true, fullName: true } } } },
  attachments: { select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true } },
} satisfies Prisma.VisitInclude;

/** Appointment statuses a visit can be recorded against: the patient must actually have come. */
const RECORDABLE: readonly AppointmentStatus[] = [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.ARRIVED];

@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentsService,
  ) {}

  list(q: ListVisitsQuery) {
    return this.prisma.visit.findMany({
      where: { patientId: q.patientId, planId: q.planId, dentistId: q.dentistId },
      include: visitInclude,
      orderBy: { visitDate: 'desc' },
      take: 200,
    });
  }

  async findOne(id: number) {
    const visit = await this.prisma.visit.findUnique({ where: { id }, include: visitInclude });
    if (!visit) throw new NotFoundException('ไม่พบบันทึกการรักษา');
    return visit;
  }

  /**
   * Records a visit and, optionally, books the next appointment — all or nothing:
   * if the next appointment clashes, nothing is saved and the dentist can pick another time.
   */
  async create(dto: CreateVisitDto, user: AuthUser) {
    const dentistId = this.resolveDentist(dto, user);

    const visitId = await this.prisma.$transaction(async (tx) => {
      if (!(await tx.patient.count({ where: { id: dto.patientId } }))) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
      if (!(await tx.user.count({ where: { id: dentistId, role: Role.DENTIST, isActive: true } }))) {
        throw new BadRequestException('ทันตแพทย์ที่เลือกไม่ถูกต้อง');
      }

      const appointmentId = dto.appointmentId ? await this.checkInAppointment(tx, dto.appointmentId, dto.patientId) : undefined;
      const planId = await this.resolvePlan(tx, dto.patientId, dto.planId);

      const next = dto.nextAppointment
        ? await this.appointments.createWithin(tx, { ...dto.nextAppointment, patientId: dto.patientId, dentistId }, user)
        : undefined;

      const visit = await tx.visit.create({
        data: {
          patientId: dto.patientId,
          dentistId,
          planId,
          appointmentId,
          nextAppointmentId: next?.id,
          visitDate: dto.visitDate ? new Date(dto.visitDate) : new Date(),
          procedures: dto.procedures.trim(),
          notes: dto.notes?.trim() || null,
        },
      });

      // Charges are dated by the visit's Bangkok calendar day and linked to the same plan
      if (dto.charges?.length) {
        const chargeDate = new Date(todayInBangkok(visit.visitDate));
        await tx.charge.createMany({
          data: dto.charges.map((c) => ({
            patientId: dto.patientId,
            planId,
            description: c.description.trim(),
            amount: fromSatang(toSatang(c.amount)),
            chargeDate,
            createdById: user.id,
          })),
        });
      }
      return visit.id;
    });
    return this.findOne(visitId);
  }

  /** Only the dentist who wrote the note (or an admin) may change it. */
  async update(id: number, dto: UpdateVisitDto, user: AuthUser) {
    const visit = await this.findOne(id);
    if (user.role !== Role.ADMIN && visit.dentist.id !== user.id) {
      throw new ForbiddenException('แก้ไขได้เฉพาะบันทึกการรักษาของตนเอง');
    }
    await this.prisma.visit.update({
      where: { id },
      data: { procedures: dto.procedures?.trim(), notes: dto.notes === undefined ? undefined : dto.notes.trim() || null },
    });
    return this.findOne(id);
  }

  // ─── helpers ───

  private resolveDentist(dto: CreateVisitDto, user: AuthUser): number {
    if (user.role === Role.DENTIST) return user.id;
    if (!dto.dentistId) throw new BadRequestException('กรุณาระบุทันตแพทย์ผู้ทำการรักษา');
    return dto.dentistId;
  }

  /** Validates the appointment and marks the patient as arrived. */
  private async checkInAppointment(tx: Tx, appointmentId: number, patientId: number): Promise<number> {
    const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM appointments WHERE id = ${appointmentId} FOR UPDATE`;
    if (!rows.length) throw new NotFoundException('ไม่พบนัดหมาย');
    const appt = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId }, include: { visit: { select: { id: true } } } });
    if (appt.patientId !== patientId) throw new BadRequestException('นัดหมายนี้ไม่ใช่ของคนไข้รายนี้');
    if (!RECORDABLE.includes(appt.status)) throw new BadRequestException('ไม่สามารถบันทึกการรักษาให้นัดที่ยกเลิกหรือไม่มาตามนัดได้');
    if (appt.visit) throw new ConflictException('นัดหมายนี้มีบันทึกการรักษาแล้ว');
    if (appt.status !== AppointmentStatus.ARRIVED) {
      await tx.appointment.update({ where: { id: appointmentId }, data: { status: AppointmentStatus.ARRIVED } });
    }
    return appointmentId;
  }

  /** Uses the given plan (must be the patient's), or falls back to the patient's active plan if any. */
  private async resolvePlan(tx: Tx, patientId: number, planId?: number): Promise<number | null> {
    if (planId) {
      const plan = await tx.treatmentPlan.findFirst({ where: { id: planId, patientId } });
      if (!plan) throw new BadRequestException('แผนการรักษาไม่ใช่ของคนไข้รายนี้');
      return plan.id;
    }
    const active = await tx.treatmentPlan.findFirst({
      where: { patientId, status: { in: [...ACTIVE_PLAN_STATUSES] } },
      select: { id: true },
    });
    return active?.id ?? null;
  }
}
