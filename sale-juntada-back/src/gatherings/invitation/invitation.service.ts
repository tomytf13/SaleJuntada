import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthIdentity } from "../../auth/supabase-auth.service";
import { ParticipantAuthService } from "../../participants/participant-auth.service";
import { PrismaService } from "../../prisma/prisma.service";
import type { PersonalizationDto } from "./invitation.dto";
import { youTubeVideoId } from "./youtube";

/** Tope de avisos por juntada, para que un enlace reenviado no se llene de ruido. */
export const MAX_DECLINES = 100;

@Injectable()
export class InvitationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly participantAuth: ParticipantAuthService,
  ) {}

  async personalize(
    gatheringId: string,
    participantId: string,
    token: string | undefined,
    dto: PersonalizationDto,
  ) {
    await this.participantAuth.requireOrganizer(gatheringId, participantId, token);
    const data: { coverImage?: string | null; musicVideoId?: string | null } = {};
    if (dto.coverImage !== undefined) data.coverImage = dto.coverImage || null;
    if (dto.musicUrl !== undefined) {
      const link = dto.musicUrl.trim();
      const id = link ? youTubeVideoId(link) : null;
      if (link && !id) {
        throw new BadRequestException("Pegá el enlace de un video de YouTube");
      }
      data.musicVideoId = id;
    }
    const result = await this.prisma.gathering.updateMany({
      where: { id: gatheringId, status: { notIn: ["CANCELLED", "CLOSED"] } },
      data,
    });
    if (!result.count) {
      throw new ConflictException("La juntada ya no admite cambios");
    }
    return this.prisma.gathering.findUniqueOrThrow({
      where: { id: gatheringId },
      select: { coverImage: true, musicVideoId: true },
    });
  }

  /** Si esta cuenta avisó que no puede ir. */
  async declineStatus(slug: string, identity: AuthIdentity) {
    const gathering = await this.find(slug);
    const row = await this.prisma.invitationDecline.findUnique({
      where: { gatheringId_authUserId: { gatheringId: gathering.id, authUserId: identity.id } },
      select: { gatheringId: true },
    });
    return { declined: Boolean(row) };
  }

  async decline(slug: string, identity: AuthIdentity, name: string | undefined) {
    const gathering = await this.find(slug);
    if (gathering.status === "CANCELLED" || gathering.status === "CLOSED") {
      throw new ConflictException("La juntada ya no recibe respuestas");
    }
    const member = await this.prisma.participant.findUnique({
      where: { gatheringId_authUserId: { gatheringId: gathering.id, authUserId: identity.id } },
      select: { id: true },
    });
    if (member) {
      throw new ConflictException("Ya te sumaste: respondé desde la juntada");
    }
    const key = { gatheringId: gathering.id, authUserId: identity.id };
    const display = (name?.trim() || identity.email?.split("@")[0] || "Invitado").slice(0, 80);
    const existing = await this.prisma.invitationDecline.findUnique({
      where: { gatheringId_authUserId: key },
      select: { gatheringId: true },
    });
    if (!existing && (await this.prisma.invitationDecline.count({ where: { gatheringId: gathering.id } })) >= MAX_DECLINES) {
      throw new ConflictException("Esta juntada ya no recibe más avisos");
    }
    await this.prisma.invitationDecline.upsert({
      where: { gatheringId_authUserId: key },
      create: { ...key, name: display },
      update: { name: display },
    });
    return { declined: true, gatheringId: gathering.id };
  }

  async withdrawDecline(slug: string, identity: AuthIdentity) {
    const gathering = await this.find(slug);
    await this.prisma.invitationDecline.deleteMany({
      where: { gatheringId: gathering.id, authUserId: identity.id },
    });
    return { declined: false, gatheringId: gathering.id };
  }

  private async find(slug: string) {
    const gathering = await this.prisma.gathering.findUnique({
      where: { slug },
      select: { id: true, status: true },
    });
    if (!gathering) throw new NotFoundException("Juntada no encontrada");
    return gathering;
  }
}
