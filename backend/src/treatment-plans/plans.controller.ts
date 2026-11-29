import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import { PlansService } from './plans.service.js';
import { CreatePlanDto, ListPlansQuery, ScheduleInputDto, UpdatePlanDto, UpdatePlanStatusDto } from './plans.dto.js';

@ApiTags('Treatment plans')
@ApiBearerAuth()
@Controller('treatment-plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  /** Calculate the installment schedule without saving (form preview). */
  @Post('preview')
  @HttpCode(200)
  preview(@Body() dto: ScheduleInputDto) {
    return this.plans.preview(dto);
  }

  /** Treatment plans with payment progress, filterable by status, patient or dentist. */
  @Get()
  list(@Query() query: ListPlansQuery) {
    return this.plans.list(query);
  }

  /** Plan with its installment schedule and the state of each installment. */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.plans.findOne(id);
  }

  /** Create a plan; the installment schedule is generated from price, down payment and number of installments. */
  @Roles(Role.ADMIN, Role.DENTIST)
  @ApiConflictResponse({ description: 'The patient already has an active plan' })
  @Post()
  create(@Body() dto: CreatePlanDto) {
    return this.plans.create(dto);
  }

  /** Edit non-financial details. Price and installments are fixed once created. */
  @Roles(Role.ADMIN, Role.DENTIST)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePlanDto) {
    return this.plans.update(id, dto);
  }

  /** IN_TREATMENT → RETAINER → COMPLETED, or CANCELLED. */
  @Roles(Role.ADMIN, Role.DENTIST)
  @Patch(':id/status')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePlanStatusDto) {
    return this.plans.updateStatus(id, dto.status);
  }
}
