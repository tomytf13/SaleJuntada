import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from "@nestjs/common";
import { SubscriptionDto, isPushEndpoint } from "./web-push";
import { ParticipantAuthService } from "../../participants/participant-auth.service";
import { GatheringAccountGuard } from "../gathering-account.guard";
import { RemindersService } from "./reminders.service";

@Controller("gatherings/:gatheringId/participants/:participantId/reminders")
@UseGuards(GatheringAccountGuard)
export class RemindersController {
  constructor(
    private readonly participants: ParticipantAuthService,
    private readonly reminders: RemindersService,
  ) {}

  @Get(":deviceId")
  async settings(
    @Param("gatheringId") gathering: string,
    @Param("participantId") participant: string,
    @Param("deviceId", ParseUUIDPipe) device: string,
    @Headers("x-participant-token") token?: string,
  ) {
    await this.participants.requireParticipant(gathering, participant, token);
    return this.reminders.settings(participant, device);
  }

  @Put(":deviceId")
  async enable(
    @Param("gatheringId") gathering: string,
    @Param("participantId") participant: string,
    @Param("deviceId", ParseUUIDPipe) device: string,
    @Body() body: SubscriptionDto,
    @Headers("x-participant-token") token?: string,
  ) {
    const member = await this.participants.requireActiveParticipant(
      gathering,
      participant,
      token,
    );
    if (!isPushEndpoint(body.endpoint))
      throw new BadRequestException(
        "El servicio push del navegador no es compatible",
      );
    await this.reminders.enable(member, device, body);
    return { enabled: true };
  }

  @Delete(":deviceId")
  async disable(
    @Param("gatheringId") gathering: string,
    @Param("participantId") participant: string,
    @Param("deviceId", ParseUUIDPipe) device: string,
    @Headers("x-participant-token") token?: string,
  ) {
    await this.participants.requireParticipant(gathering, participant, token);
    await this.reminders.disable(participant, device);
    return { enabled: false };
  }
}
