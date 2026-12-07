import { ReviewNotificationsService } from "./reminders/review-notifications.service";
import { RemindersService } from "./reminders/reminders.service";
import { RemindersController } from "./reminders/reminders.controller";
import { GatheringAccountGuard } from "./gathering-account.guard";
import { ChecklistService } from "./checklist.service";
import { Module } from "@nestjs/common";
import { InvitationController } from "./invitation/invitation.controller";
import { InvitationService } from "./invitation/invitation.service";
import { SocialProfileController } from "./social/social-profile.controller";
import { SocialProfileService } from "./social/social-profile.service";
import { ParticipantsModule } from "../participants/participants.module";
import { RsvpModule } from "../rsvp/rsvp.module";
import { GatheringsController } from "./gatherings.controller";
import { GatheringsGateway } from "./gatherings.gateway";
import { GatheringsService } from "./gatherings.service";

@Module({
  imports: [ParticipantsModule, RsvpModule],
  controllers: [GatheringsController, RemindersController, SocialProfileController, InvitationController],
  providers: [ReviewNotificationsService, RemindersService, GatheringAccountGuard, GatheringsService, GatheringsGateway, ChecklistService, SocialProfileService, InvitationService],
})
export class GatheringsModule {}
