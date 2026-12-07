import { IsBoolean, IsIn, IsOptional, Matches } from "class-validator";
import { Throttle } from "@nestjs/throttler";
import { PushoverService } from "./pushover.service";
import {
  BadRequestException,
  Body,
  Delete,
  Post,
  Put,
  Controller,
  DefaultValuePipe,
  ForbiddenException,
  Get,
  Header,
  Headers,
  ParseIntPipe,
  Query,
} from "@nestjs/common";
import { SupabaseAuthService } from "../auth/supabase-auth.service";
import { PrismaService } from "../prisma/prisma.service";

const pageSize = 25;
type Counts = { total: number; current: number; previous: number };
type Account = { id: string; email: string | null; createdAt: Date };

class AlertSettings {
  @IsBoolean() accounts!: boolean;
  @IsBoolean() gatherings!: boolean;
  @IsOptional() @Matches(/^[a-zA-Z0-9]{30}$/) token?: string;
  @IsOptional() @Matches(/^[a-zA-Z0-9]{30}$/) user?: string;
}
class TestAlert {
  @IsIn(["account", "gathering"]) kind!: "account" | "gathering";
}

@Controller("admin")
export class AdminController {
  constructor(
    private readonly db: PrismaService,
    private readonly auth: SupabaseAuthService,
    private readonly pushover: PushoverService,
  ) {}

  private async authorize(authorization?: string) {
    const identity = await this.auth.requireIdentity(authorization);
    if (!identity.isSuperAdmin)
      throw new ForbiddenException("Necesitás acceso de superadministrador.");
    return identity.id;
  }

  @Get("pushover")
  @Header("Cache-Control", "private, no-store")
  async alertSettings(@Headers("authorization") auth?: string) {
    return this.pushover.status(await this.authorize(auth));
  }
  @Put("pushover")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async saveAlerts(
    @Headers("authorization") auth: string | undefined,
    @Body() input: AlertSettings,
  ) {
    const owner = await this.authorize(auth);
    if (Boolean(input.token) !== Boolean(input.user))
      throw new BadRequestException("Ingresá las dos claves.");
    return this.pushover.save(
      owner,
      input,
      input.token && input.user
        ? { token: input.token, user: input.user }
        : undefined,
    );
  }
  @Delete("pushover")
  async disconnectAlerts(@Headers("authorization") auth?: string) {
    return this.pushover.disconnect(await this.authorize(auth));
  }
  @Post("pushover/test")
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  async testAlert(
    @Headers("authorization") auth: string | undefined,
    @Body() input: TestAlert,
  ) {
    return this.pushover.test(await this.authorize(auth), input.kind);
  }

  @Get("growth")
  @Header("Cache-Control", "private, no-store")
  async growth(
    @Headers("authorization") authorization: string | undefined,
    @Query("days", new DefaultValuePipe(30), ParseIntPipe) days: number,
  ) {
    await this.authorize(authorization);
    if (![7, 30, 90].includes(days))
      throw new BadRequestException("Período inválido.");
    const now = Date.now();
    const duration = days * 86_400_000;
    const start = new Date(now - duration);
    const previous = new Date(now - 2 * duration);
    const [accounts, gatherings] = await Promise.all([
      this.db.$queryRaw<Counts[]>`
        SELECT count(*)::int AS total,
          count(*) FILTER (WHERE created_at >= ${start})::int AS current,
          count(*) FILTER (WHERE created_at >= ${previous} AND created_at < ${start})::int AS previous
        FROM auth.users WHERE deleted_at IS NULL AND is_anonymous IS NOT TRUE`,
      this.db.$queryRaw<Counts[]>`
        SELECT count(*)::int AS total,
          count(*) FILTER (WHERE "createdAt" >= ${start})::int AS current,
          count(*) FILTER (WHERE "createdAt" >= ${previous} AND "createdAt" < ${start})::int AS previous
        FROM "Gathering"`,
    ]);
    return { accounts: accounts[0], gatherings: gatherings[0] };
  }

  @Get("activity")
  @Header("Cache-Control", "private, no-store")
  async activity(
    @Headers("authorization") authorization: string | undefined,
    @Query("kind") kind: string,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    await this.authorize(authorization);
    if (page < 1 || page > 1_000_000)
      throw new BadRequestException("Página inválida.");
    const skip = (page - 1) * pageSize;
    if (kind === "accounts") {
      const rows = await this.db.$queryRaw<Account[]>`
        SELECT id, email, created_at AS "createdAt" FROM auth.users
        WHERE deleted_at IS NULL AND is_anonymous IS NOT TRUE
        ORDER BY created_at DESC, id DESC LIMIT ${pageSize + 1} OFFSET ${skip}`;
      return {
        items: rows.slice(0, pageSize),
        hasMore: rows.length > pageSize,
      };
    }
    if (kind !== "gatherings")
      throw new BadRequestException("Actividad inválida.");
    const rows = await this.db.gathering.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: pageSize + 1,
      select: {
        id: true,
        title: true,
        organizerName: true,
        createdAt: true,
        status: true,
        _count: { select: { participants: true } },
      },
    });
    return { items: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
  }
}
