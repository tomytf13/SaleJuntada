import { AdminPushService } from "./admin/admin-push.service";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { GatheringsModule } from "./gatherings/gatherings.module";
import { HealthController } from "./health/health.controller";
import { LocationsModule } from "./locations/locations.module";
import { ParticipantsModule } from "./participants/participants.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RsvpModule } from "./rsvp/rsvp.module";
import { ReportsController } from "./reports/reports.controller";
import { UsersModule } from "./users/users.module";

import { AdminController } from "./admin/admin.controller";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    ParticipantsModule,
    RsvpModule,
    GatheringsModule,
    LocationsModule,
    UsersModule,
  ],
  controllers: [HealthController, ReportsController, AdminController],
  providers: [AdminPushService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
