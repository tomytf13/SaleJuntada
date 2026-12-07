import * as push from "web-push";
import { signingKeys, SubscriptionDto } from "../gatherings/reminders/web-push";
import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";

type Keys = SubscriptionDto;
type Kind = "account" | "gathering";
type Preferences = { accounts: boolean; gatherings: boolean };
type Delivery = {
  id: bigint;
  kind: Kind;
  credentials: string;
  attempts: number;
  owner_id: string;
};

const alerts = {
  account: {
    title: "Nuevo registro",
    message: "Se registró una persona en Sale Juntada.",
  },
  gathering: {
    title: "Nueva juntada",
    message: "Se creó una juntada en Sale Juntada.",
  },
};

@Injectable()
export class AdminPushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AdminPushService.name);
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;
  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    if (process.env.PUSHOVER_ENCRYPTION_KEY) {
      this.timer = setInterval(() => void this.drain(), 10000);
      this.timer.unref();
    }
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private key() {
    const key = Buffer.from(
      process.env.PUSHOVER_ENCRYPTION_KEY ?? "",
      "base64",
    );
    if (key.length !== 32)
      throw new ServiceUnavailableException(
        "La entrega de avisos todavía no está configurada.",
      );
    return key;
  }
  private encrypt(keys: Keys) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key(), iv);
    const data = Buffer.concat([
      cipher.update(JSON.stringify(keys), "utf8"),
      cipher.final(),
    ]);
    return (
      "wp1:" + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64")
    );
  }
  private decrypt(value: string): Keys {
    const data = Buffer.from(value.slice(4), "base64");
    const cipher = createDecipheriv(
      "aes-256-gcm",
      this.key(),
      data.subarray(0, 12),
    );
    cipher.setAuthTag(data.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        cipher.update(data.subarray(28)),
        cipher.final(),
      ]).toString("utf8"),
    );
  }

  private async send(
    credentials: string,
    kind: Kind,
    tag: string,
    test = false,
  ) {
    const { endpoint, p256dh, auth } = this.decrypt(credentials);
    const { publicKey, privateKey } = await signingKeys(this.db);
    await push.sendNotification(
      { endpoint, keys: { auth, p256dh } },
      JSON.stringify({
        title: alerts[kind].title,
        body: test ? "Aviso de prueba de Sale Juntada." : alerts[kind].message,
        kind,
        tag,
        url: "/admin",
      }),
      {
        TTL: 86400,
        timeout: 8000,
        vapidDetails: {
          subject: "https://salejuntada.com.ar",
          publicKey,
          privateKey,
        },
      },
    );
  }
  async status(owner: string) {
    const [row] = await this.db.$queryRaw<
      (Preferences & { credentials: string })[]
    >`SELECT accounts,gatherings,credentials FROM sj_alerts.recipient WHERE owner_id=${owner}::uuid AND credentials LIKE 'wp1:%'`;
    const { publicKey } = await signingKeys(this.db);
    return {
      publicKey,
      endpoint: row ? this.decrypt(row.credentials).endpoint : null,
      accounts: row?.accounts ?? true,
      gatherings: row?.gatherings ?? true,
    };
  }
  async save(owner: string, input: Preferences & Keys) {
    const { endpoint, p256dh, auth } = input;
    const credentials = this.encrypt({ endpoint, p256dh, auth });
    await this.db
      .$executeRaw`INSERT INTO sj_alerts.recipient(owner_id,credentials,accounts,gatherings)
      VALUES (${owner}::uuid,${credentials},${input.accounts},${input.gatherings})
      ON CONFLICT(owner_id) DO UPDATE SET credentials=excluded.credentials,accounts=excluded.accounts,gatherings=excluded.gatherings`;
    return this.status(owner);
  }
  async disconnect(owner: string) {
    await this.db
      .$executeRaw`DELETE FROM sj_alerts.recipient WHERE owner_id=${owner}::uuid`;
    return this.status(owner);
  }

  async test(owner: string, kind: Kind) {
    const [row] = await this.db.$queryRaw<
      { credentials: string }[]
    >`SELECT credentials FROM sj_alerts.recipient WHERE owner_id=${owner}::uuid`;
    if (!row || !row.credentials.startsWith("wp1:"))
      throw new BadRequestException("Activá los avisos primero.");
    try {
      await this.send(row.credentials, kind, "admin-test-" + kind, true);
    } catch {
      throw new ServiceUnavailableException(
        "No se pudo enviar la prueba. Volvé a activar los avisos en el celular.",
      );
    }
    return { sent: true };
  }

  private async drain() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let i = 0; i < 12; i++) {
        const [row] = await this.db.$queryRaw<Delivery[]>`WITH next AS (
          SELECT d.id,r.credentials FROM sj_alerts.delivery d JOIN sj_alerts.recipient r USING (owner_id)
          JOIN auth.users u ON u.id=r.owner_id
          WHERE r.credentials LIKE 'wp1:%' AND d.available_at<=now() AND u.deleted_at IS NULL AND u.raw_app_meta_data->'sale_juntada_super_admin'='true'::jsonb
          AND CASE d.kind WHEN 'account' THEN r.accounts ELSE r.gatherings END
          ORDER BY d.available_at,d.id LIMIT 1 FOR UPDATE OF d SKIP LOCKED)
          UPDATE sj_alerts.delivery d SET attempts=attempts+1,available_at=now()+interval '1 minute'
          FROM next WHERE d.id=next.id RETURNING d.id,d.kind,d.owner_id,d.attempts,next.credentials`;
        if (!row) break;
        try {
          await this.send(
            row.credentials,
            row.kind,
            "admin-" + row.id.toString(),
          );
        } catch (error) {
          if (
            error instanceof push.WebPushError &&
            [404, 410].includes(error.statusCode)
          ) {
            await this.db
              .$executeRaw`DELETE FROM sj_alerts.recipient WHERE owner_id=${row.owner_id}::uuid AND credentials=${row.credentials}`;
            continue;
          }
          const delay = Math.min(3600, 30 * 2 ** Math.min(row.attempts, 7));
          await this.db
            .$executeRaw`UPDATE sj_alerts.delivery SET available_at=now()+make_interval(secs=>${delay}::int) WHERE id=${row.id} AND attempts=${row.attempts}`;
          this.logger.warn("Entrega de aviso pendiente de reintento.");
          break;
        }
        await this.db
          .$executeRaw`DELETE FROM sj_alerts.delivery WHERE id=${row.id} AND attempts=${row.attempts}`;
      }
    } catch {
      this.logger.error("No se pudo procesar la cola de avisos.");
    } finally {
      this.busy = false;
    }
  }
}
