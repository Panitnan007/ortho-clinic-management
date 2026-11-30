import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { PatientsModule } from './patients/patients.module.js';
import { AppointmentsModule } from './appointments/appointments.module.js';
import { PlansModule } from './treatment-plans/plans.module.js';
import { BillingModule } from './billing/billing.module.js';
import { VisitsModule } from './visits/visits.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AuditModule } from './audit/audit.module.js';
import { PortalModule } from './portal/portal.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Registers the global authentication guard: every route needs a bearer token unless marked @Public().
    // Must be imported before the RolesGuard below — global guards run in registration order.
    AuthenticationModule.forRoot({
      accessToken: {
        key: process.env.JWT_SECRET!,
        ttl: (process.env.JWT_EXPIRES_IN ?? '8h') as Duration,
      },
      refreshToken: false,
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    PatientsModule,
    AppointmentsModule,
    PlansModule,
    BillingModule,
    VisitsModule,
    DashboardModule,
    NotificationsModule,
    AuditModule,
    PortalModule,
  ],
})
export class AppModule {}
