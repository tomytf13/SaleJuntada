import { Body, Controller, Get, Headers, Param, Put, UseGuards } from "@nestjs/common";
import { SupabaseAuthService } from "../../auth/supabase-auth.service";
import { GatheringAccountGuard } from "../gathering-account.guard";
import { GatheringsGateway } from "../gatherings.gateway";
import { SocialLinksDto } from "./social-links.dto";
import { SocialProfileService } from "./social-profile.service";

@Controller("gatherings/:gatheringId/participants/:participantId/social-links")
@UseGuards(GatheringAccountGuard)
export class SocialProfileController {
  constructor(
    private readonly auth: SupabaseAuthService,
    private readonly social: SocialProfileService,
    private readonly gateway: GatheringsGateway,
  ) {}

  @Get()
  async get(
    @Param("gatheringId") gatheringId: string,
    @Param("participantId") participantId: string,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-participant-token") token: string | undefined,
  ) {
    const identity = await this.auth.requireIdentity(authorization);
    return this.social.get(gatheringId, participantId, token, identity);
  }

  @Put()
  async save(
    @Param("gatheringId") gatheringId: string,
    @Param("participantId") participantId: string,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-participant-token") token: string | undefined,
    @Body() dto: SocialLinksDto,
  ) {
    const identity = await this.auth.requireIdentity(authorization);
    const { profile, gatheringIds } = await this.social.save(
      gatheringId,
      participantId,
      token,
      identity,
      dto,
    );
    // El perfil es de la cuenta: se actualizan en vivo todos sus grupos.
    for (const id of gatheringIds) this.gateway.participantsChanged(id);
    return profile;
  }
}
