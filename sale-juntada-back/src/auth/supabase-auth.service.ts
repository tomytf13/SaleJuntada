import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AuthIdentity = {
  id: string;
  email: string | null;
  expiresAt?: number;
  isAppAdmin?: boolean;
  isSuperAdmin?: boolean;
};

@Injectable()
export class SupabaseAuthService {
  private readonly client: SupabaseClient | null;

  constructor(config: ConfigService) {
    const url = config.get<string>("SUPABASE_URL")?.trim();
    const publishableKey = config
      .get<string>("SUPABASE_PUBLISHABLE_KEY")
      ?.trim();

    this.client =
      url && publishableKey
        ? createClient(url, publishableKey, {
            auth: {
              autoRefreshToken: false,
              detectSessionInUrl: false,
              persistSession: false,
            },
          })
        : null;
  }

  async requireIdentity(
    authorization: string | undefined,
  ): Promise<AuthIdentity> {
    if (!this.client) {
      throw new ServiceUnavailableException(
        "El acceso con Supabase todavía no está configurado",
      );
    }

    const token = this.readBearerToken(authorization);
    const { data, error } = await this.client.auth.getClaims(token);
    const subject = data?.claims?.sub;
    if (
      error ||
      typeof subject !== "string" ||
      !subject ||
      data?.claims?.is_anonymous === true
    ) {
      throw new UnauthorizedException("Tu sesión venció. Volvé a ingresar");
    }

    // A signed JWT can outlive the account that issued it.
    const live = await this.client.auth.getUser(token);
    if (live.error || live.data.user?.id !== subject) {
      throw new UnauthorizedException("Tu sesión venció. Volvé a ingresar");
    }
    return {
      id: subject,
      ...(live.data.user.app_metadata?.sale_juntada_super_admin === true && { isSuperAdmin: true }),
      ...(live.data.user.app_metadata?.sale_juntada_admin === true && { isAppAdmin: true }),
      ...(typeof data.claims.exp === "number"
        ? { expiresAt: data.claims.exp }
        : {}),
      email: typeof data.claims.email === "string" ? data.claims.email : null,
    };
  }

  async optionalIdentity(
    authorization: string | undefined,
  ): Promise<AuthIdentity | null> {
    if (!authorization?.trim()) return null;
    return this.requireIdentity(authorization);
  }

  private readBearerToken(authorization: string | undefined) {
    const [scheme, token] = authorization?.trim().split(/\s+/) ?? [];
    if (scheme?.toLowerCase() !== "bearer" || !token) {
      throw new UnauthorizedException("Necesitás ingresar a tu cuenta");
    }
    return token;
  }
}
