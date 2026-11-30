import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PlanStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CounterService } from '../prisma/counter.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { fromSatang, toSatang } from './installments.js';
import { allocatePayment, installmentState, summarizeBalance, todayInBangkok, type DueItem } from './ledger.js';
import { bahtOf, dateOnly, satangOf } from '../common/money.js';
import { CLINIC, PAYMENT_METHOD_LABEL, PLAN_TYPE_LABEL } from '../common/clinic.js';
import type { CreateChargeDto, CreatePaymentDto, ListPaymentsQuery, VoidDto } from './billing.dto.js';

type Tx = Prisma.TransactionClient;

const patientSelect = { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true } as const;

const paymentInclude = {
  patient: { select: { ...patientSelect, address: true } },
  receivedBy: { select: { id: true, fullName: true } },
  voidedBy: { select: { id: true, fullName: true } },
  allocations: {
    include: {
      installment: { include: { plan: { select: { id: true, type: true, title: true, installmentCount: true } } } },
      charge: { select: { id: true, description: true, chargeDate: true } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.PaymentInclude;

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: CounterService,
  ) {}

  /** Everything money-related for one patient: balance, schedule, charges and payment history. */
  async patientBilling(patientId: number) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: patientSelect });
    if (!patient) throw new NotFoundException('ไม่พบข้อมูลคนไข้');

    const [plans, charges, payments] = await Promise.all([
      this.prisma.treatmentPlan.findMany({
        where: { patientId },
        include: { installments: { orderBy: { seq: 'asc' } } },
        orderBy: { startDate: 'desc' },
      }),
      this.prisma.charge.findMany({ where: { patientId }, orderBy: { chargeDate: 'desc' } }),
      this.prisma.payment.findMany({
        where: { patientId },
        include: {
          receivedBy: { select: { fullName: true } },
          voidedBy: { select: { fullName: true } },
          allocations: {
            include: {
              installment: { select: { seq: true, plan: { select: { installmentCount: true } } } },
              charge: { select: { description: true } },
            },
            orderBy: { id: 'asc' },
          },
        },
        orderBy: { paidAt: 'desc' },
      }),
    ]);

    const today = todayInBangkok();
    const installmentRows = plans.flatMap((p) =>
      p.installments.map((i) => ({
        amount: satangOf(i.amount),
        paid: satangOf(i.paidAmount),
        dueDate: dateOnly(i.dueDate),
        planCancelled: p.status === PlanStatus.CANCELLED,
      })),
    );
    // Voided charges are listed for the record but owe nothing
    const chargeRows = charges.filter((c) => !c.voidedAt).map((c) => ({ amount: satangOf(c.amount), paid: satangOf(c.paidAmount) }));
    const s = summarizeBalance(installmentRows, chargeRows, today);

    return {
      patient,
      summary: {
        billed: bahtOf(s.billed),
        paid: bahtOf(s.paid),
        outstanding: bahtOf(s.outstanding),
        overdueAmount: bahtOf(s.overdueAmount),
        overdueCount: s.overdueCount,
        nextDue: s.nextDue && { dueDate: s.nextDue.dueDate, amount: bahtOf(s.nextDue.amount) },
      },
      plans: plans.map((p) => ({
        id: p.id,
        type: p.type,
        title: p.title,
        status: p.status,
        totalPrice: bahtOf(satangOf(p.totalPrice)),
        installmentCount: p.installmentCount,
        installments: p.installments.map((i) => {
          const amount = satangOf(i.amount);
          const paid = satangOf(i.paidAmount);
          const dueDate = dateOnly(i.dueDate);
          return {
            id: i.id,
            seq: i.seq,
            dueDate,
            amount: bahtOf(amount),
            paid: bahtOf(paid),
            outstanding: bahtOf(Math.max(0, amount - paid)),
            state: installmentState({ amount, paid, dueDate, planCancelled: p.status === PlanStatus.CANCELLED }, today),
          };
        }),
      })),
      charges: charges.map((c) => ({
        id: c.id,
        planId: c.planId,
        description: c.description,
        chargeDate: dateOnly(c.chargeDate),
        amount: bahtOf(satangOf(c.amount)),
        paid: bahtOf(satangOf(c.paidAmount)),
        voidedAt: c.voidedAt,
        voidReason: c.voidReason,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        receiptNo: p.receiptNo,
        paidAt: p.paidAt,
        amount: bahtOf(satangOf(p.amount)),
        method: p.method,
        receivedBy: p.receivedBy?.fullName ?? null,
        voidedAt: p.voidedAt,
        voidReason: p.voidReason,
        voidedBy: p.voidedBy?.fullName ?? null,
        // What this payment settled, e.g. "งวดที่ 3/24", "เงินดาวน์", "ถอนฟัน"
        items: p.allocations.map((a) => ({
          label: a.installment
            ? a.installment.seq === 0
              ? 'เงินดาวน์'
              : `งวดที่ ${a.installment.seq}/${a.installment.plan.installmentCount}`
            : a.charge!.description,
          amount: bahtOf(satangOf(a.amount)),
        })),
      })),
    };
  }

  /**
   * Everything falling due today and not yet paid — installments (active plans) and extra charges —
   * so the front desk can collect and print a receipt the same day.
   */
  async dueToday() {
    const today = new Date(todayInBangkok());
    const [installments, charges] = await Promise.all([
      this.prisma.installment.findMany({
        where: {
          dueDate: today,
          paidAmount: { lt: this.prisma.installment.fields.amount },
          plan: { status: { not: PlanStatus.CANCELLED } },
        },
        include: { plan: { select: { id: true, type: true, installmentCount: true, patient: { select: patientSelect } } } },
        orderBy: { id: 'asc' },
      }),
      this.prisma.charge.findMany({
        where: { chargeDate: today, voidedAt: null, paidAmount: { lt: this.prisma.charge.fields.amount } },
        include: { patient: { select: patientSelect } },
        orderBy: { id: 'asc' },
      }),
    ]);
    return [
      ...installments.map((i) => ({
        kind: 'INSTALLMENT' as const,
        id: i.id,
        label: i.seq === 0 ? `เงินดาวน์ ${PLAN_TYPE_LABEL[i.plan.type]}` : `งวดที่ ${i.seq}/${i.plan.installmentCount} ${PLAN_TYPE_LABEL[i.plan.type]}`,
        patient: i.plan.patient,
        outstanding: bahtOf(satangOf(i.amount) - satangOf(i.paidAmount)),
      })),
      ...charges.map((c) => ({
        kind: 'CHARGE' as const,
        id: c.id,
        label: c.description,
        patient: c.patient,
        outstanding: bahtOf(satangOf(c.amount) - satangOf(c.paidAmount)),
      })),
    ];
  }

  /** Installments past their due date and not fully paid, across all patients (cancelled plans excluded). */
  async overdue() {
    const today = new Date(todayInBangkok());
    const rows = await this.prisma.installment.findMany({
      where: {
        dueDate: { lt: today },
        paidAmount: { lt: this.prisma.installment.fields.amount },
        plan: { status: { not: PlanStatus.CANCELLED } },
      },
      include: {
        plan: { select: { id: true, type: true, installmentCount: true, patient: { select: patientSelect } } },
      },
      orderBy: { dueDate: 'asc' },
    });
    const todayStr = todayInBangkok();
    return rows.map((i) => ({
      installmentId: i.id,
      seq: i.seq,
      installmentCount: i.plan.installmentCount,
      planId: i.plan.id,
      planType: i.plan.type,
      patient: i.plan.patient,
      dueDate: dateOnly(i.dueDate),
      daysOverdue: Math.round((Date.parse(todayStr) - i.dueDate.getTime()) / 86_400_000),
      outstanding: bahtOf(satangOf(i.amount) - satangOf(i.paidAmount)),
    }));
  }

  async createCharge(dto: CreateChargeDto, user: AuthUser) {
    if (!(await this.prisma.patient.count({ where: { id: dto.patientId } }))) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
    if (dto.planId) {
      const plan = await this.prisma.treatmentPlan.findFirst({ where: { id: dto.planId, patientId: dto.patientId } });
      if (!plan) throw new BadRequestException('แผนการรักษาไม่ใช่ของคนไข้รายนี้');
    }
    const charge = await this.prisma.charge.create({
      data: {
        patientId: dto.patientId,
        planId: dto.planId,
        description: dto.description.trim(),
        amount: fromSatang(toSatang(dto.amount)),
        chargeDate: new Date(dto.chargeDate ?? todayInBangkok()),
        createdById: user.id,
      },
    });
    return { ...charge, amount: dto.amount, paidAmount: 0, chargeDate: dateOnly(charge.chargeDate) };
  }

  /**
   * Records a payment and applies it to the oldest outstanding items first (see allocatePayment).
   * The patient row is locked for the whole transaction, so two cashiers taking money from the same
   * patient at the same moment are processed one after the other and can't over-pay an installment.
   */
  async createPayment(dto: CreatePaymentDto, user: AuthUser) {
    const amount = toSatang(dto.amount);
    const paymentId = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM patients WHERE id = ${dto.patientId} FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('ไม่พบข้อมูลคนไข้');

      const dues = await this.outstandingItems(tx, dto.patientId);
      const totalOutstanding = dues.reduce((s, d) => s + d.outstanding, 0);
      if (totalOutstanding === 0) throw new BadRequestException('คนไข้ไม่มียอดค้างชำระ');
      if (amount > totalOutstanding) {
        throw new BadRequestException(`ยอดชำระเกินยอดค้างชำระ (คงเหลือ ${bahtOf(totalOutstanding).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท)`);
      }

      const { allocations } = allocatePayment(amount, dues);
      for (const a of allocations) {
        const data = { paidAmount: { increment: fromSatang(a.amount) } };
        if (a.kind === 'INSTALLMENT') await tx.installment.update({ where: { id: a.id }, data });
        else await tx.charge.update({ where: { id: a.id }, data });
      }

      const paidAt = new Date();
      const payment = await tx.payment.create({
        data: {
          receiptNo: await this.counters.nextReceiptNo(paidAt, tx),
          patientId: dto.patientId,
          amount: fromSatang(amount),
          method: dto.method,
          paidAt,
          note: dto.note,
          receivedById: user.id,
          allocations: {
            create: allocations.map((a) => ({
              installmentId: a.kind === 'INSTALLMENT' ? a.id : null,
              chargeId: a.kind === 'CHARGE' ? a.id : null,
              amount: fromSatang(a.amount),
            })),
          },
        },
      });
      return payment.id;
    });
    return this.receipt(paymentId);
  }

  /**
   * Cancels a receipt entered by mistake. Nothing is deleted: the receipt keeps its number and its
   * allocations as history, is marked voided (who, when, why), and every installment or charge it settled
   * is owed again. The patient row is locked, as when taking a payment.
   */
  async voidPayment(paymentId: number, dto: VoidDto, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      const found = await tx.payment.findUnique({ where: { id: paymentId }, select: { patientId: true } });
      if (!found) throw new NotFoundException('ไม่พบใบเสร็จ');
      await tx.$queryRaw`SELECT id FROM patients WHERE id = ${found.patientId} FOR UPDATE`;

      // Read again under the lock, so two people voiding the same receipt can't reverse it twice
      const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { allocations: true } });
      if (payment.voidedAt) throw new BadRequestException('ใบเสร็จนี้ถูกยกเลิกไปแล้ว');

      for (const a of payment.allocations) {
        const data = { paidAmount: { decrement: a.amount } };
        if (a.installmentId) await tx.installment.update({ where: { id: a.installmentId }, data });
        else if (a.chargeId) await tx.charge.update({ where: { id: a.chargeId }, data });
      }
      await tx.payment.update({
        where: { id: paymentId },
        data: { voidedAt: new Date(), voidReason: dto.reason.trim(), voidedById: user.id },
      });
    });
    return this.receipt(paymentId);
  }

  /**
   * Cancels an extra charge entered by mistake (kept on record, no longer owed). Only an unpaid charge:
   * if a receipt already covers it, that receipt is voided first, so the money trail stays consistent.
   */
  async voidCharge(chargeId: number, dto: VoidDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.charge.findUnique({ where: { id: chargeId }, select: { patientId: true } });
      if (!found) throw new NotFoundException('ไม่พบรายการค่าใช้จ่าย');
      await tx.$queryRaw`SELECT id FROM patients WHERE id = ${found.patientId} FOR UPDATE`;

      const charge = await tx.charge.findUniqueOrThrow({ where: { id: chargeId } });
      if (charge.voidedAt) throw new BadRequestException('รายการนี้ถูกยกเลิกไปแล้ว');
      if (satangOf(charge.paidAmount) > 0) {
        throw new BadRequestException('รายการนี้มีการชำระเงินแล้ว กรุณายกเลิกใบเสร็จที่ชำระรายการนี้ก่อน');
      }
      const voided = await tx.charge.update({
        where: { id: chargeId },
        data: { voidedAt: new Date(), voidReason: dto.reason.trim(), voidedById: user.id },
      });
      return { ...voided, amount: bahtOf(satangOf(voided.amount)), paidAmount: 0, chargeDate: dateOnly(voided.chargeDate) };
    });
  }

  async listPayments(q: ListPaymentsQuery) {
    const payments = await this.prisma.payment.findMany({
      where: {
        patientId: q.patientId,
        paidAt: { gte: q.from ? new Date(q.from) : undefined, lt: q.to ? new Date(q.to) : undefined },
      },
      include: { patient: { select: patientSelect }, receivedBy: { select: { fullName: true } } },
      orderBy: { paidAt: 'desc' },
      take: 500,
    });
    return payments.map((p) => ({ ...p, amount: bahtOf(satangOf(p.amount)) }));
  }

  /** Everything a printed receipt needs, including the balance left after this payment. */
  async receipt(paymentId: number) {
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: paymentInclude });
    if (!p) throw new NotFoundException('ไม่พบใบเสร็จ');
    const balance = await this.patientBilling(p.patientId);

    return {
      id: p.id,
      clinic: CLINIC,
      receiptNo: p.receiptNo,
      paidAt: p.paidAt,
      patient: p.patient,
      method: p.method,
      methodLabel: PAYMENT_METHOD_LABEL[p.method],
      receivedBy: p.receivedBy?.fullName ?? null,
      note: p.note,
      voided: p.voidedAt ? { at: p.voidedAt, reason: p.voidReason, by: p.voidedBy?.fullName ?? null } : null,
      items: p.allocations.map((a) => {
        if (a.installment) {
          const { seq, plan } = a.installment;
          const label = PLAN_TYPE_LABEL[plan.type];
          return {
            description: seq === 0 ? `เงินดาวน์ ${label}` : `ค่างวดที่ ${seq}/${plan.installmentCount} ${label}`,
            dueDate: dateOnly(a.installment.dueDate),
            amount: bahtOf(satangOf(a.amount)),
          };
        }
        return {
          description: a.charge!.description,
          dueDate: dateOnly(a.charge!.chargeDate),
          amount: bahtOf(satangOf(a.amount)),
        };
      }),
      total: bahtOf(satangOf(p.amount)),
      // Balance as it stands now (equals "after this payment" when printed right away)
      outstandingAfter: balance.summary.outstanding,
    };
  }

  /** Unpaid installments of non-cancelled plans + unpaid charges, as allocation input. */
  private async outstandingItems(tx: Tx, patientId: number): Promise<DueItem[]> {
    const [installments, charges] = await Promise.all([
      tx.installment.findMany({
        where: {
          plan: { patientId, status: { not: PlanStatus.CANCELLED } },
          paidAmount: { lt: tx.installment.fields.amount },
        },
      }),
      tx.charge.findMany({ where: { patientId, voidedAt: null, paidAmount: { lt: tx.charge.fields.amount } } }),
    ]);
    return [
      ...installments.map((i) => ({
        kind: 'INSTALLMENT' as const,
        id: i.id,
        dueDate: dateOnly(i.dueDate),
        order: i.seq,
        outstanding: satangOf(i.amount) - satangOf(i.paidAmount),
      })),
      ...charges.map((c) => ({
        kind: 'CHARGE' as const,
        id: c.id,
        dueDate: dateOnly(c.chargeDate),
        order: c.id,
        outstanding: satangOf(c.amount) - satangOf(c.paidAmount),
      })),
    ];
  }
}
