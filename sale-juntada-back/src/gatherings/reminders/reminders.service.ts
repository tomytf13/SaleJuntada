import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { GatheringReminder } from "@prisma/client";
import { createHash } from "node:crypto";
import * as push from "web-push";
import { PrismaService } from "../../prisma/prisma.service";
import { GatheringsService } from "../gatherings.service";
import { holdSeconds, isSendingHour, wasSentToday } from "./reminder-schedule";

const interval = 30 * 60_000;
const longestRetry = 24 * 60 * 60_000;
const timesPerPending = 3;
type Settlement = {
  needsShareConfirmation?: boolean;
  expenseRound?: number;
  shares?: Record<string, number>;
  allReady: boolean;
  transfers: Array<{ fromParticipantId: string; settled: boolean }>;
  expenses: Array<{ paidByParticipantId: string }>;
};

type Pending = {
  /** Identifica el pendiente para contar cuántas veces se avisó. */
  key: string;
  body: string;
  page: string;
};

export function pendingReminders(
  participant: {
    id: string;
    rsvpStatus: string | null;
    expensesReadyAt: Date | null;
  },
  gathering: { status: string; finalizedStart: Date | null },
  settlement: Settlement | null,
  now: Date,
): Pending[] {
  if (gathering.status === "CANCELLED") return [];
  const pending: Pending[] = [];
  if (
    gathering.status === "CONFIRMED" &&
    gathering.finalizedStart &&
    gathering.finalizedStart > now &&
    !participant.rsvpStatus
  ) {
    pending.push({
      key: `asistencia:${gathering.finalizedStart.toISOString()}`,
      body: "Avisale al grupo si vas.",
      page: "invitados",
    });
  }
  if (!settlement) return pending;
  const round = settlement.expenseRound ?? 1;
  if (
    settlement.allReady &&
    settlement.transfers.some(
      (t) => !t.settled && t.fromParticipantId === participant.id,
    )
  ) {
    pending.push({
      key: `transferencia:${round}`,
      body: "Te queda una transferencia por confirmar.",
      page: "cuentas/transferencias",
    });
  }
  const included = settlement.shares
    ? settlement.shares[participant.id] > 0
    : participant.rsvpStatus !== "NOT_GOING";
  if (!included || participant.expensesReadyAt) return pending;
  const hasExpenses = settlement.expenses.length > 0;
  // Sin fecha, el primer gasto es la única señal de que la juntada arrancó.
  const started =
    gathering.status === "CLOSED" ||
    (gathering.finalizedStart ? gathering.finalizedStart <= now : hasExpenses);
  if (!started) return pending;
  const paid = settlement.expenses.some(
    (e) => e.paidByParticipantId === participant.id,
  );
  // Hasta que se confirma el reparto, nadie puede marcar que terminó.
  const canFinish = !settlement.needsShareConfirmation;
  if (paid) {
    if (canFinish) {
      pending.push({
        key: `listo:${round}`,
        body: "Si ya cargaste todos tus gastos, marcá que terminaste.",
        page: "cuentas",
      });
    }
  } else if (
    hasExpenses ||
    (gathering.status !== "CLOSED" && participant.rsvpStatus === "GOING")
  ) {
    pending.push({
      key: `gastos:${round}`,
      body: canFinish
        ? "Cargá tus gastos o indicá que no tenés gastos."
        : "Si tenés gastos de la juntada, cargalos.",
      page: "cuentas",
    });
  }
  return pending;
}

function hashEndpoint(endpoint: string) {
  return createHash("sha256").update(endpoint).digest("hex");
}

/** La causa de un envío fallido, sin la dirección privada de la suscripción. */
function describeFailure(error: unknown, endpoint: string) {
  const detail =
    error instanceof push.WebPushError
      ? `estado ${error.statusCode}: ${error.body}`
      : error instanceof Error
        ? error.message
        : String(error);
  return detail
    .split(endpoint)
    .join("[suscripción]")
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

function errorMessage(error: unknown) {
  return (error instanceof Error ? error.message : String(error))
    .replace(/\s+/g, " ")
    .slice(0, 300);
}

@Injectable()
export class RemindersService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly log = new Logger(RemindersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly gatherings: GatheringsService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(
      () =>
        void this.tick().catch((error: unknown) =>
          this.log.warn(
            `No se pudieron revisar los recordatorios: ${errorMessage(error)}`,
          ),
        ),
      15_000,
    );
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async keys() {
    const saved = await this.prisma.reminderSigningKey.findUnique({
      where: { id: 1 },
    });
    return (
      saved ??
      this.prisma.reminderSigningKey.upsert({
        where: { id: 1 },
        update: { id: 1 },
        create: { id: 1, ...push.generateVAPIDKeys() },
      })
    );
  }

  async settings(participantId: string, deviceId: string) {
    const [subscription, keys] = await Promise.all([
      this.prisma.gatheringReminder.findUnique({
        where: { participantId_deviceId: { participantId, deviceId } },
        select: { endpoint: true },
      }),
      this.keys(),
    ]);
    return {
      enabled: Boolean(subscription),
      publicKey: keys.publicKey,
      // Permite al navegador saber si la suscripción guardada sigue siendo la suya.
      endpointHash: subscription ? hashEndpoint(subscription.endpoint) : null,
    };
  }

  async enable(
    participant: { id: string; authUserId: string | null },
    deviceId: string,
    {
      endpoint,
      p256dh,
      auth,
    }: Pick<GatheringReminder, "endpoint" | "p256dh" | "auth">,
  ) {
    const data = { endpoint, p256dh, auth, failures: 0 };
    const nextCheck = new Date(Date.now() + interval);
    await this.prisma.gatheringReminder.upsert({
      where: {
        participantId_deviceId: { participantId: participant.id, deviceId },
      },
      update: { ...data, nextCheck },
      create: { participantId: participant.id, deviceId, ...data, nextCheck },
    });
    // El navegador tiene una sola suscripción: si cambió, las otras juntadas
    // de la misma cuenta en este dispositivo tienen que usar la nueva.
    if (participant.authUserId) {
      await this.prisma.gatheringReminder.updateMany({
        where: {
          deviceId,
          endpoint: { not: endpoint },
          participant: { authUserId: participant.authUserId },
        },
        data,
      });
    }
  }
  disable(participantId: string, deviceId: string) {
    return this.prisma.gatheringReminder.deleteMany({
      where: { participantId, deviceId },
    });
  }

  private async tick() {
    if (this.running || !isSendingHour(new Date())) return;
    this.running = true;
    try {
      const due = await this.prisma.gatheringReminder.findMany({
        where: { nextCheck: { lte: new Date() } },
        orderBy: { nextCheck: "asc" },
        take: 100,
      });
      for (const row of due) {
        try {
          await this.deliver(row);
        } catch (error) {
          this.log.warn(
            `No se pudo preparar un recordatorio: ${errorMessage(error)}`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async deliver(row: GatheringReminder) {
    const { participantId, deviceId, endpoint, nextCheck } = row;
    const now = new Date();
    const claim = await this.prisma.gatheringReminder.updateMany({
      where: { participantId, deviceId, endpoint, nextCheck },
      data: { nextCheck: new Date(now.getTime() + interval) },
    });
    if (!claim.count || wasSentToday(row.lastSentAt, now)) return;
    const person = await this.prisma.participant.findUnique({
      where: { id: participantId },
      select: {
        id: true,
        gatheringId: true,
        rsvpStatus: true,
        expensesReadyAt: true,
        gathering: {
          select: {
            status: true,
            slug: true,
            title: true,
            finalizedStart: true,
            disabledServices: true,
          },
        },
      },
    });
    if (!person) return;
    const g = person.gathering;
    if (g.status === "CANCELLED") {
      await this.disable(participantId, deviceId);
      return;
    }
    const settlement = g.disabledServices.includes("cuentas")
      ? null
      : await this.gatherings.getExpenseSettlement(person.gatheringId);
    const counts = (row.sentCounts ?? {}) as Record<string, number>;
    const pending = pendingReminders(person, g, settlement, now).filter(
      ({ key }) => (counts[key] ?? 0) < timesPerPending,
    );
    if (!pending.length) return;
    const keys = await this.keys();
    try {
      await push.sendNotification(
        { endpoint, keys: { auth: row.auth, p256dh: row.p256dh } },
        JSON.stringify({
          title: g.title,
          body: pending.map((p) => p.body).join(" "),
          url: `/j/${g.slug}/${pending[0].page}`,
          tag: `sale-juntada-${participantId}`,
        }),
        {
          TTL: holdSeconds(now),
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
        await this.prisma.gatheringReminder.deleteMany({
          where: { participantId, deviceId, endpoint },
        });
        return;
      }
      const failures = row.failures + 1;
      const wait = Math.min(interval * 2 ** (failures - 1), longestRetry);
      this.log.warn(
        `No se pudo enviar un recordatorio a ${new URL(endpoint).hostname} ` +
          `(intento ${failures}, reintento en ${wait / 60_000} min): ` +
          describeFailure(error, endpoint),
      );
      await this.prisma.gatheringReminder.updateMany({
        where: { participantId, deviceId, endpoint },
        data: { failures, nextCheck: new Date(now.getTime() + wait) },
      });
      return;
    }
    await this.prisma.gatheringReminder.updateMany({
      where: { participantId, deviceId },
      data: {
        lastSentAt: now,
        failures: 0,
        sentCounts: {
          ...counts,
          ...Object.fromEntries(
            pending.map(({ key }) => [key, (counts[key] ?? 0) + 1]),
          ),
        },
      },
    });
  }
}
