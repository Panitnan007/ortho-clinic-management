import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, PlanStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BillingService } from '../billing/billing.service.js';
import { CLINIC } from '../common/clinic.js';
import type { AuthUser } from '../auth/auth.types.js';

const apptSelect = { id: true, startAt: true, endAt: true, status: true, reason: true, dentist: { select: { fullName: true } } } as const;

/**
 * The patient portal: a signed-in patient sees their own appointments and balance — nothing else.
 * Every query is keyed by the patient linked to the account, never by an id from the request.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
  ) {}

  private patientIdOf(user: AuthUser): number {
    if (!user.patientId) throw new ForbiddenException('บัญชีนี้ยังไม่ได้เชื่อมกับข้อมูลคนไข้ กรุณาติดต่อคลินิก');
    return user.patientId;
  }

  async overview(user: AuthUser) {
    const patientId = this.patientIdOf(user);
    const now = new Date();
    const [patient, upcoming, recent, billing] = await Promise.all([
      this.prisma.patient.findUnique({ where: { id: patientId }, select: { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true } }),
      this.prisma.appointment.findMany({
        where: { patientId, endAt: { gte: now }, status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] } },
        select: apptSelect,
        orderBy: { startAt: 'asc' },
        take: 12,
      }),
      this.prisma.appointment.findMany({
        where: { patientId, startAt: { lt: now }, status: { in: [AppointmentStatus.ARRIVED, AppointmentStatus.NO_SHOW] } },
        select: apptSelect,
        orderBy: { startAt: 'desc' },
        take: 6,
      }),
      this.billing.patientBilling(patientId),
    ]);
    if (!patient) throw new NotFoundException('ไม่พบข้อมูลคนไข้');

    return {
      patient,
      clinic: CLINIC,
      upcoming,
      recent,
      balance: billing.summary,
      plans: billing.plans
        .filter((p) => p.status !== PlanStatus.CANCELLED)
        .map(({ id, type, title, status, totalPrice, installmentCount, installments }) => ({ id, type, title, status, totalPrice, installmentCount, installments })),
      // Voided receipts are an internal correction; the patient sees what they actually paid
      payments: billing.payments
        .filter((p) => !p.voidedAt)
        .map(({ id, receiptNo, paidAt, amount, method, items }) => ({ id, receiptNo, paidAt, amount, method, items })),
    };
  }

  /** One of the patient's own receipts. Someone else's receipt answers 404, as if it didn't exist. */
  async receipt(user: AuthUser, paymentId: number) {
    const patientId = this.patientIdOf(user);
    const own = await this.prisma.payment.count({ where: { id: paymentId, patientId, voidedAt: null } });
    if (!own) throw new NotFoundException('ไม่พบใบเสร็จ');
    return this.billing.receipt(paymentId);
  }
}
