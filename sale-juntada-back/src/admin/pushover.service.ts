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

type Keys = { token: string; user: string };
type Kind = "account" | "gathering";
type Preferences = { accounts: boolean; gatherings: boolean };
type Delivery = {
  id: bigint;
  kind: Kind;
  credentials: string;
  attempts: number;
  occurred_at: Date;
};

const alerts = {
  account: {
    title: "Nuevo registro",
    message: "Se registró una persona en Sale Juntada.",
    sound: "bike",
  },
  gathering: {
    title: "Nueva juntada",
    message: "Se creó una juntada en Sale Juntada.",
    sound: "magic",
  },
};

@Injectable()
export class PushoverService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushoverService.name);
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
        "La conexión a Pushover todavía no está configurada.",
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
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
  }
  private decrypt(value: string): Keys {
    const data = Buffer.from(value, "base64");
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

  private async post(path: string, values: Record<string, string>) {
    let response: Response;
    try {
      response = await fetch("https://api.pushover.net/1/" + path + ".json", {
        method: "POST",
        body: new URLSearchParams(values),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ServiceUnavailableException(
        "Pushover no respondió. Probá de nuevo.",
      );
    }
    if (response.status === 400)
      throw new BadRequestException(
        "Revisá las claves y que tu celular esté registrado en Pushover.",
      );
    if (!response.ok || (await response.json()).status !== 1)
      throw new ServiceUnavailableException(
        "Pushover no pudo procesar el aviso.",
      );
  }

  async status(owner: string) {
    const [row] = await this.db.$queryRaw<
      Preferences[]
    >`SELECT accounts, gatherings FROM sj_alerts.recipient WHERE owner_id=${owner}::uuid`;
    return {
      connected: Boolean(row),
      accounts: row?.accounts ?? true,
      gatherings: row?.gatherings ?? true,
    };
  }
  async save(owner: string, prefs: Preferences, keys?: Keys) {
    if (keys) {
      const credentials = this.encrypt(keys);
      await this.post("users/validate", keys);
      await this.db
        .$executeRaw`INSERT INTO sj_alerts.recipient(owner_id,credentials,accounts,gatherings)
        VALUES (${owner}::uuid,${credentials},${prefs.accounts},${prefs.gatherings})
        ON CONFLICT(owner_id) DO UPDATE SET credentials=excluded.credentials, accounts=excluded.accounts, gatherings=excluded.gatherings`;
    } else {
      const n = await this.db
        .$executeRaw`UPDATE sj_alerts.recipient SET accounts=${prefs.accounts}, gatherings=${prefs.gatherings} WHERE owner_id=${owner}::uuid`;
      if (!n) throw new BadRequestException("Conectá Pushover primero.");
    }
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
    if (!row) throw new BadRequestException("Conectá Pushover primero.");
    await this.post("messages", {
      ...this.decrypt(row.credentials),
      ...alerts[kind],
      message: "Aviso de prueba de Sale Juntada.",
    });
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
          WHERE d.available_at<=now() AND u.deleted_at IS NULL AND u.raw_app_meta_data->'sale_juntada_super_admin'='true'::jsonb
          AND CASE d.kind WHEN 'account' THEN r.accounts ELSE r.gatherings END
          ORDER BY d.available_at,d.id LIMIT 1 FOR UPDATE OF d SKIP LOCKED)
          UPDATE sj_alerts.delivery d SET attempts=attempts+1,available_at=now()+interval '1 minute'
          FROM next WHERE d.id=next.id RETURNING d.id,d.kind,d.occurred_at,d.attempts,next.credentials`;
        if (!row) break;
        try {
          await this.post("messages", {
            ...this.decrypt(row.credentials),
            ...alerts[row.kind],
            timestamp: String(Math.floor(row.occurred_at.getTime() / 1000)),
            url: "https://salejuntada.com.ar/admin",
            url_title: "Abrir panel",
          });
        } catch {
          const delay = Math.min(3600, 30 * 2 ** Math.min(row.attempts, 7));
          await this.db
            .$executeRaw`UPDATE sj_alerts.delivery SET available_at=now()+make_interval(secs=>${delay}::int) WHERE id=${row.id} AND attempts=${row.attempts}`;
          this.logger.warn("Entrega de Pushover pendiente de reintento.");
          break;
        }
        await this.db
          .$executeRaw`DELETE FROM sj_alerts.delivery WHERE id=${row.id} AND attempts=${row.attempts}`;
      }
    } catch {
      this.logger.error("No se pudo procesar la cola de Pushover.");
    } finally {
      this.busy = false;
    }
  }
}
