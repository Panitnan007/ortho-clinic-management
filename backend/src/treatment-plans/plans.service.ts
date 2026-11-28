import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PlanStatus, Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildSchedule, fromSatang, ScheduleError, summarizeSchedule, toSatang } from '../billing/installments.js';
import { installmentState, summarizeBalance, todayInBangkok } from '../billing/ledger.js';
import { bahtOf, dateOnly, satangOf } from '../common/money.js';
import { ACTIVE_PLAN_STATUSES, canChangePlanStatus } from './plans.rules.js';
import type { CreatePlanDto, ListPlansQuery, ScheduleInputDto, UpdatePlanDto } from './plans.dto.js';

const planInclude = {
  patient: { select: { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true } },
  dentist: { select: { id: true, fullName: true } },
  installments: { orderBy: { seq: 'asc' } },
} satisfies Prisma.TreatmentPlanInclude;

type PlanWithInstallments = Prisma.TreatmentPlanGetPayload<{ include: typeof planInclude }>;

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  /** What the schedule would look like — the form shows this before saving. */
  preview(dto: ScheduleInputDto) {
    const s = this.schedule(dto, summarizeSchedule);
    return {
      downPayment: bahtOf(s.downPayment),
      financed: bahtOf(s.financed),
      perInstallment: bahtOf(s.perInstallment),
      lastInstallment: bahtOf(s.lastInstallment),
      firstDueDate: s.firstDueDate,
      lastDueDate: s.lastDueDate,
      schedule: s.schedule.map((i) => ({ ...i, amount: bahtOf(i.amount) })),
    };
  }

  async list(q: ListPlansQuery) {
    const plans = await this.prisma.treatmentPlan.findMany({
      where: { status: q.status, patientId: q.patientId, dentistId: q.dentistId },
      include: planInclude,
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
    });
    const today = todayInBangkok();
    return plans.map((p) => this.present(p, today, false));
  }

  async findOne(id: number) {
    const plan = await this.prisma.treatmentPlan.findUnique({ where: { id }, include: planInclude });
    if (!plan) throw new NotFoundException('ไม่พบแผนการรักษา');
    return this.present(plan, todayInBangkok(), true);
  }

  async create(dto: CreatePlanDto) {
    const schedule = this.schedule(dto, buildSchedule);
    const plan = await this.prisma.$transaction(async (tx) => {
      // Serialise plan creation per patient so two requests can't both pass the "one active plan" check
      const locked = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM patients WHERE id = ${dto.patientId} FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
      await this.assertDentist(tx, dto.dentistId);

      const active = await tx.treatmentPlan.findFirst({
        where: { patientId: dto.patientId, status: { in: [...ACTIVE_PLAN_STATUSES] } },
      });
      if (active) throw new ConflictException('คนไข้มีแผนการรักษาที่ยังไม่สิ้นสุดอยู่แล้ว กรุณาปิดหรือยกเลิกแผนเดิมก่อน');

      return tx.treatmentPlan.create({
        data: {
          patientId: dto.patientId,
          dentistId: dto.dentistId,
          type: dto.type,
          title: dto.title,
          totalPrice: fromSatang(toSatang(dto.totalPrice)),
          downPayment: fromSatang(toSatang(dto.downPayment)),
          installmentCount: dto.installmentCount,
          startDate: new Date(dto.startDate),
          estimatedMonths: dto.estimatedMonths,
          note: dto.note,
          installments: {
            create: schedule.map((i) => ({ seq: i.seq, dueDate: new Date(i.dueDate), amount: fromSatang(i.amount) })),
          },
        },
        include: planInclude,
      });
    });
    return this.present(plan, todayInBangkok(), true);
  }

  async update(id: number, dto: UpdatePlanDto) {
    await this.findOne(id);
    if (dto.dentistId) await this.assertDentist(this.prisma, dto.dentistId);
    await this.prisma.treatmentPlan.update({ where: { id }, data: dto });
    return this.findOne(id);
  }

  async updateStatus(id: number, status: PlanStatus) {
    const plan = await this.prisma.treatmentPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('ไม่พบแผนการรักษา');
    if (!canChangePlanStatus(plan.status, status)) throw new BadRequestException('ไม่สามารถเปลี่ยนสถานะแผนการรักษานี้ได้');
    // Optimistic check: only update if nobody changed the status in between
    const { count } = await this.prisma.treatmentPlan.updateMany({ where: { id, status: plan.status }, data: { status } });
    if (!count) throw new ConflictException('สถานะแผนถูกเปลี่ยนโดยผู้ใช้อื่น กรุณาโหลดใหม่');
    return this.findOne(id);
  }

  // ─── helpers ───

  /** Runs the schedule maths on baht inputs, turning rule violations into 400s. */
  private schedule<T>(dto: ScheduleInputDto, fn: (input: Parameters<typeof buildSchedule>[0]) => T): T {
    try {
      return fn({
        totalPrice: toSatang(dto.totalPrice),
        downPayment: toSatang(dto.downPayment),
        installmentCount: dto.installmentCount,
        startDate: dto.startDate,
      });
    } catch (e) {
      if (e instanceof ScheduleError) throw new BadRequestException(e.message);
      throw new BadRequestException('ข้อมูลแผนผ่อนชำระไม่ถูกต้อง');
    }
  }

  private async assertDentist(db: Prisma.TransactionClient, id: number) {
    const ok = await db.user.count({ where: { id, role: Role.DENTIST, isActive: true } });
    if (!ok) throw new BadRequestException('ทันตแพทย์ที่เลือกไม่ถูกต้อง');
  }

  /** Converts money to baht numbers and adds payment progress (and per-installment state when detailed). */
  private present(plan: PlanWithInstallments, today: string, detailed: boolean) {
    const cancelled = plan.status === PlanStatus.CANCELLED;
    const rows = plan.installments.map((i) => ({
      id: i.id,
      seq: i.seq,
      dueDate: dateOnly(i.dueDate),
      amount: satangOf(i.amount),
      paid: satangOf(i.paidAmount),
      planCancelled: cancelled,
    }));
    const balance = summarizeBalance(rows, [], today);
    const { installments: _, ...rest } = plan;
    return {
      ...rest,
      totalPrice: bahtOf(satangOf(plan.totalPrice)),
      downPayment: bahtOf(satangOf(plan.downPayment)),
      startDate: dateOnly(plan.startDate),
      progress: {
        paid: bahtOf(balance.paid),
        outstanding: bahtOf(balance.outstanding),
        overdueAmount: bahtOf(balance.overdueAmount),
        overdueCount: balance.overdueCount,
        nextDue: balance.nextDue && { dueDate: balance.nextDue.dueDate, amount: bahtOf(balance.nextDue.amount) },
        paidInstallments: rows.filter((r) => r.seq > 0 && r.paid >= r.amount).length,
      },
      ...(detailed && {
        installments: rows.map(({ planCancelled: __, ...r }) => ({
          ...r,
          amount: bahtOf(r.amount),
          paid: bahtOf(r.paid),
          outstanding: bahtOf(Math.max(0, r.amount - r.paid)),
          state: installmentState({ ...r, planCancelled: cancelled }, today),
        })),
      }),
    };
  }
}
