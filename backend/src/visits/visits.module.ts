import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { VisitsController } from './visits.controller.js';
import { VisitsService } from './visits.service.js';
import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsService } from './attachments.service.js';

@Module({
  imports: [AppointmentsModule],
  controllers: [VisitsController, AttachmentsController],
  providers: [VisitsService, AttachmentsService],
})
export class VisitsModule {}
