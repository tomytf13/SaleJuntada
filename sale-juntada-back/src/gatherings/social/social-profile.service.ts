import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type { AuthIdentity } from "../../auth/supabase-auth.service";
import { ParticipantAuthService } from "../../participants/participant-auth.service";
import { PrismaService } from "../../prisma/prisma.service";
import type { SocialLinksDto } from "./social-links.dto";

@Injectable()
export class SocialProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly participantAuth: ParticipantAuthService,
  ) {}

  /** El perfil completo, incluido el número oculto: sólo para su dueño. */
  async get(
    gatheringId: string,
    participantId: string,
    token: string | undefined,
    identity: AuthIdentity,
  ) {
    const participant = await this.requireOwner(
      gatheringId,
      participantId,
      token,
      identity,
    );
    const profile = await this.prisma.userSocialProfile.findUnique({
      where: { authUserId: identity.id },
    });
    return {
      // Quien todavía no tiene perfil conserva el Instagram que había
      // cargado en esta juntada.
      instagramUsername: profile
        ? profile.instagramUsername
        : participant.instagramUsername,
      tiktokUsername: profile?.tiktokUsername ?? null,
      facebookUsername: profile?.facebookUsername ?? null,
      whatsappPhone: profile?.whatsappPhone ?? null,
      showWhatsapp: profile?.showWhatsapp ?? false,
    };
  }

  async save(
    gatheringId: string,
    participantId: string,
    token: string | undefined,
    identity: AuthIdentity,
    dto: SocialLinksDto,
  ) {
    await this.requireOwner(gatheringId, participantId, token, identity);
    if (dto.showWhatsapp && !dto.whatsappPhone) {
      throw new BadRequestException(
        "Escribí tu número para mostrar tu WhatsApp",
      );
    }
    const data = {
      instagramUsername: dto.instagramUsername || null,
      tiktokUsername: dto.tiktokUsername || null,
      facebookUsername: dto.facebookUsername || null,
      whatsappPhone: dto.whatsappPhone || null,
      showWhatsapp: dto.showWhatsapp,
    };
    await this.prisma.$transaction([
      this.prisma.userSocialProfile.upsert({
        where: { authUserId: identity.id },
        create: { authUserId: identity.id, ...data },
        update: data,
      }),
      // La columna anterior queda al día: un Instagram que se quita no tiene
      // que sobrevivir guardado en las juntadas viejas.
      this.prisma.participant.updateMany({
        where: { authUserId: identity.id },
        data: { instagramUsername: data.instagramUsername },
      }),
    ]);
    const memberships = await this.prisma.participant.findMany({
      where: { authUserId: identity.id },
      select: { gatheringId: true },
    });
    return {
      profile: data,
      gatheringIds: memberships.map((member) => member.gatheringId),
    };
  }

  private async requireOwner(
    gatheringId: string,
    participantId: string,
    token: string | undefined,
    identity: AuthIdentity,
  ) {
    const participant = await this.participantAuth.requireParticipant(
      gatheringId,
      participantId,
      token,
      "No podés ver ni editar las redes de otra persona",
    );
    if (participant.authUserId !== identity.id) {
      throw new ForbiddenException("Este acceso no pertenece a tu cuenta");
    }
    return participant;
  }
}
