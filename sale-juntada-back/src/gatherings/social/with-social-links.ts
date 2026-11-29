import type { PrismaService } from "../../prisma/prisma.service";

type Member = { id: string; instagramUsername?: string | null };

/**
 * Suma las redes de cada cuenta a la lista del grupo. Usar sólo en la vista de
 * miembros. El `authUserId` se consulta aparte para que nunca entre en el
 * objeto que se serializa, y el teléfono sale sólo si su dueño lo activó.
 */
export async function withSocialLinks<T extends Member>(
  prisma: PrismaService,
  gatheringId: string,
  participants: T[],
) {
  if (!participants.length) return [];
  const accounts = await prisma.participant.findMany({
    where: { gatheringId, authUserId: { not: null } },
    select: { id: true, authUserId: true },
  });
  const profiles = accounts.length
    ? await prisma.userSocialProfile.findMany({
        where: {
          authUserId: { in: accounts.map((account) => account.authUserId!) },
        },
      })
    : [];
  const byAccount = new Map(
    profiles.map((profile) => [profile.authUserId, profile]),
  );
  const byParticipant = new Map(
    accounts.map((account) => [
      account.id,
      byAccount.get(account.authUserId!),
    ]),
  );
  return participants.map((participant) => {
    const profile = byParticipant.get(participant.id);
    return {
      ...participant,
      instagramUsername: profile
        ? profile.instagramUsername
        : (participant.instagramUsername ?? null),
      tiktokUsername: profile?.tiktokUsername ?? null,
      facebookUsername: profile?.facebookUsername ?? null,
      whatsappPhone: profile?.showWhatsapp ? profile.whatsappPhone : null,
    };
  });
}
