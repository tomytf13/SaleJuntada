import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import * as push from "web-push";
import { PrismaService } from "../../prisma/prisma.service";
import { signingKeys } from "./web-push";

@Injectable()
export class ReviewNotificationsService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly log = new Logger(ReviewNotificationsService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.deliverDue(), 15000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async deliverDue() {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.db.gatheringReminder.findMany({
        where: { reviewDueAt: { lte: new Date() } },
        orderBy: { reviewDueAt: "asc" },
        take: 40,
        include: {
          participant: {
            select: { gathering: { select: { slug: true, title: true } } },
          },
        },
      });
      if (!due.length) return;
      const keys = await signingKeys(this.db);
      for (const row of due) {
        const device = {
          participantId: row.participantId,
          deviceId: row.deviceId,
          endpoint: row.endpoint,
        };
        const lease = new Date(Date.now() + 60000);
        const claim = await this.db.gatheringReminder.updateMany({
          where: { ...device, reviewDueAt: row.reviewDueAt },
          data: { reviewDueAt: lease },
        });
        if (!claim.count) continue;
        const where = { ...device, reviewDueAt: lease };
        const gathering = row.participant.gathering;
        try {
          await push.sendNotification(
            {
              endpoint: row.endpoint,
              keys: { auth: row.auth, p256dh: row.p256dh },
            },
            JSON.stringify({
              title: gathering.title,
              body: "La juntada terminó. ¿Cómo estuvo? Puntuala del 1 al 5 y dejá tu opinión.",
              url: "/j/" + encodeURIComponent(gathering.slug) + "#opinion",
              tag: "review-" + row.participantId,
            }),
            {
              TTL: 86400,
              timeout: 5000,
              vapidDetails: {
                subject: "https://salejuntada.com.ar",
                publicKey: keys.publicKey,
                privateKey: keys.privateKey,
              },
            },
          );
        } catch (error) {
          if (
            error instanceof push.WebPushError &&
            [404, 410].includes(error.statusCode)
          ) {
            await this.db.gatheringReminder.deleteMany({ where });
          } else {
            const delay = Math.min(
              6 * 3600000,
              60000 * 2 ** Math.min(row.reviewAttempts, 9),
            );
            await this.db.gatheringReminder.updateMany({
              where,
              data: {
                reviewDueAt: new Date(Date.now() + delay),
                reviewAttempts: { increment: 1 },
              },
            });
          }
          continue;
        }
        await this.db.gatheringReminder.updateMany({
          where,
          data: { reviewDueAt: null, reviewAttempts: 0 },
        });
      }
    } catch {
      this.log.warn("No se pudieron procesar las invitaciones a puntuar.");
    } finally {
      this.running = false;
    }
  }
}
