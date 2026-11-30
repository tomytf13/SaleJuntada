import type { PrismaService } from "../../prisma/prisma.service";

/**
 * Quienes avisaron que no van, sólo para la vista de miembros. Si alguien
 * después se sumó, su aviso deja de contar. Nunca sale el `authUserId`.
 */
export async function declinedGuests(
  prisma: PrismaService,
  gatheringId: string,
  declines: { authUserId: string; name: string }[] = [],
) {
  if (!declines.length) return [];
  const joined = await prisma.participant.findMany({
    where: { gatheringId, authUserId: { in: declines.map((row) => row.authUserId) } },
    select: { authUserId: true },
  });
  const members = new Set(joined.map((row) => row.authUserId));
  return declines.filter((row) => !members.has(row.authUserId)).map(({ name }) => ({ name }));
}
