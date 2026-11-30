import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { BillingService } from './billing.service.js';
import { CreateChargeDto, CreatePaymentDto, ListPaymentsQuery, VoidDto } from './billing.dto.js';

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

  /** Cancel an unpaid extra charge entered by mistake. It stays on record, marked voided, and is no longer owed. */
  @Roles(Role.ADMIN, Role.STAFF)
  @ApiBadRequestResponse({ description: 'Already voided, or a receipt already covers it (void that receipt first)' })
  @HttpCode(200)
  @Post('charges/:id/void')
  voidCharge(@Param('id', ParseIntPipe) id: number, @Body() dto: VoidDto, @CurrentUser() user: AuthUser) {
    return this.billing.voidCharge(id, dto, user);
  }

  /**
   * Cancel a receipt entered by mistake (admin only). The receipt keeps its number, is marked voided,
   * and the installments / charges it paid are owed again. Returns the updated receipt.
   */
  @Roles(Role.ADMIN)
  @ApiBadRequestResponse({ description: 'Already voided' })
  @HttpCode(200)
  @Post('payments/:id/void')
  voidPayment(@Param('id', ParseIntPipe) id: number, @Body() dto: VoidDto, @CurrentUser() user: AuthUser) {
    return this.billing.voidPayment(id, dto, user);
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
