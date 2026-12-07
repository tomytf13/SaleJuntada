import { IsString, Matches, MaxLength } from "class-validator";
import * as push from "web-push";
import { PrismaService } from "../../prisma/prisma.service";
export class SubscriptionDto {
  @IsString() @MaxLength(2048) endpoint!: string;
  @Matches(/^[A-Za-z0-9_-]{87}$/) p256dh!: string;
  @Matches(/^[A-Za-z0-9_-]{22}$/) auth!: string;
}

export function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "fcm.googleapis.com" ||
        url.hostname === "web.push.apple.com" ||
        url.hostname === "updates.push.services.mozilla.com" ||
        url.hostname.endsWith(".push.services.mozilla.com") ||
        url.hostname.endsWith(".notify.windows.com") ||
        url.hostname.endsWith(".push.apple.com"))
    );
  } catch {
    return false;
  }
}

export async function signingKeys(prisma: PrismaService) {
  const saved = await prisma.reminderSigningKey.findUnique({
    where: { id: 1 },
  });
  return (
    saved ??
    prisma.reminderSigningKey.upsert({
      where: { id: 1 },
      update: { id: 1 },
      create: { id: 1, ...push.generateVAPIDKeys() },
    })
  );
}
