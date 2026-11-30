import { Body, Controller, Delete, Get, Headers, Param, Post, Put, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { SupabaseAuthService } from "../../auth/supabase-auth.service";
import { GatheringAccountGuard } from "../gathering-account.guard";
import { GatheringsGateway } from "../gatherings.gateway";
import { DeclineInvitationDto, PersonalizationDto } from "./invitation.dto";
import { InvitationService } from "./invitation.service";

@Controller("gatherings")
@UseGuards(GatheringAccountGuard)
export class InvitationController {
  constructor(
    private readonly auth: SupabaseAuthService,
    private readonly invitations: InvitationService,
    private readonly gateway: GatheringsGateway,
  ) {}

  @Put(":gatheringId/participants/:participantId/personalization")
  async personalize(
    @Param("gatheringId") gatheringId: string,
    @Param("participantId") participantId: string,
    @Headers("x-participant-token") token: string | undefined,
    @Body() dto: PersonalizationDto,
  ) {
    const result = await this.invitations.personalize(gatheringId, participantId, token, dto);
    this.gateway.participantsChanged(gatheringId);
    return result;
  }

  @Get(":slug/decline")
  async declineStatus(@Param("slug") slug: string, @Headers("authorization") authorization: string | undefined) {
    return this.invitations.declineStatus(slug, await this.auth.requireIdentity(authorization));
  }

  @Post(":slug/decline")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async decline(
    @Param("slug") slug: string,
    @Headers("authorization") authorization: string | undefined,
    @Body() dto: DeclineInvitationDto,
  ) {
    const identity = await this.auth.requireIdentity(authorization);
    const { gatheringId, declined } = await this.invitations.decline(slug, identity, dto.name);
    this.gateway.participantsChanged(gatheringId);
    return { declined };
  }

  @Delete(":slug/decline")
  async withdrawDecline(@Param("slug") slug: string, @Headers("authorization") authorization: string | undefined) {
    const identity = await this.auth.requireIdentity(authorization);
    const { gatheringId, declined } = await this.invitations.withdrawDecline(slug, identity);
    this.gateway.participantsChanged(gatheringId);
    return { declined };
  }
}
