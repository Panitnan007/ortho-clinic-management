import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import { PatientsService } from './patients.service.js';
import { CreatePatientDto, SearchPatientsQuery, UpdatePatientDto } from './patients.dto.js';

@ApiTags('Patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  /** Search by HN, name or phone (paginated). */
  @Get()
  search(@Query() query: SearchPatientsQuery) {
    return this.patients.search(query);
  }

  /** One patient, with allergies and medical notes. */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.patients.findOne(id);
  }

  /** Register a new patient — HN is generated automatically. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Post()
  create(@Body() dto: CreatePatientDto) {
    return this.patients.create(dto);
  }

  /** Edit patient details (HN cannot change). */
  @Roles(Role.ADMIN, Role.STAFF)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePatientDto) {
    return this.patients.update(id, dto);
  }
}
