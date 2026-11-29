import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { BillingService } from './billing.service.js';
import { CreateChargeDto, CreatePaymentDto, ListPaymentsQuery } from './billing.dto.js';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Balance summary, installment schedule with states, extra charges and payment history. */
  @Get('billing/patients/:patientId')
  patientBilling(@Param('patientId', ParseIntPipe) patientId: number) {
    return this.billing.patientBilling(patientId);
  }

  /** Installments and extra charges due today and not yet paid. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Get('billing/due-today')
  dueToday() {
    return this.billing.dueToday();
  }

  /** Overdue installments across all patients, oldest first. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Get('billing/overdue')
  overdue() {
    return this.billing.overdue();
  }

  /** Extra charge outside the plan (extraction, scaling, …). */
  @Roles(Role.ADMIN, Role.STAFF, Role.DENTIST)
  @Post('charges')
  createCharge(@Body() dto: CreateChargeDto, @CurrentUser() user: AuthUser) {
    return this.billing.createCharge(dto, user);
  }

  /** Take a payment. It is applied to the oldest outstanding items first; returns the receipt. */
  @Roles(Role.ADMIN, Role.STAFF)
  @ApiBadRequestResponse({ description: 'Nothing outstanding, or the amount exceeds what is owed' })
  @Post('payments')
  createPayment(@Body() dto: CreatePaymentDto, @CurrentUser() user: AuthUser) {
    return this.billing.createPayment(dto, user);
  }

  /** Payments (receipts) in a date range or for one patient, newest first. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Get('payments')
  listPayments(@Query() query: ListPaymentsQuery) {
    return this.billing.listPayments(query);
  }

  /** Data for the printable receipt (ใบเสร็จรับเงิน). */
  @Roles(Role.ADMIN, Role.STAFF)
  @Get('payments/:id/receipt')
  receipt(@Param('id', ParseIntPipe) id: number) {
    return this.billing.receipt(id);
  }
}
