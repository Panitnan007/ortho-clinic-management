import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { PortalController } from './portal.controller.js';
import { PortalService } from './portal.service.js';
import { ActivationController, PortalAccountController } from './activation.controller.js';
import { ActivationService } from './activation.service.js';

@Module({
  imports: [BillingModule],
  controllers: [PortalController, PortalAccountController, ActivationController],
  providers: [PortalService, ActivationService],
})
export class PortalModule {}
