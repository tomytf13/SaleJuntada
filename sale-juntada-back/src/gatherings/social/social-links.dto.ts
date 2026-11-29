import { Transform } from "class-transformer";
import { IsBoolean, IsString, Matches, MaxLength } from "class-validator";
import { handleFromProfileLink, type LinkNetwork } from "./profile-link";

// Se acepta el usuario o el enlace del perfil, pero se guarda sólo el usuario:
// la URL la arma la app con un dominio fijo, así nadie puede publicar un link
// arbitrario. Cualquier otro enlace queda igual y la validación lo rechaza.
const handle =
  (network: LinkNetwork) =>
  ({ value }: { value: unknown }) =>
    typeof value === "string"
      ? (handleFromProfileLink(network, value) ?? value)
          .trim()
          .replace(/^@/, "")
          .toLowerCase()
      : value;

/**
 * Número de cualquier país: wa.me lo necesita internacional y sin separadores.
 * La única regla propia de un país es para +54, porque los celulares
 * argentinos llevan un 9 después y casi nadie lo escribe.
 */
const phone = ({ value }: { value: unknown }) =>
  typeof value === "string"
    ? value.replace(/[\s().-]/g, "").replace(/^\+54(?!9)/, "+549")
    : value;

export class SocialLinksDto {
  @Transform(handle("instagram"))
  @IsString()
  @MaxLength(30)
  @Matches(/^(?:[a-z0-9_](?:[a-z0-9_.]*[a-z0-9_])?)?$/, {
    message: "En Instagram ingresá tu usuario o el enlace de tu perfil",
  })
  instagramUsername: string;

  @Transform(handle("tiktok"))
  @IsString()
  @MaxLength(24)
  @Matches(/^(?:[a-z0-9_.]*[a-z0-9_])?$/, {
    message: "En TikTok ingresá tu usuario o el enlace de tu perfil",
  })
  tiktokUsername: string;

  @Transform(handle("facebook"))
  @IsString()
  @MaxLength(50)
  @Matches(/^(?!.*\.php$)(?:[a-z0-9][a-z0-9.]{3,48}[a-z0-9])?$/, {
    message:
      "En Facebook ingresá tu usuario o el enlace de tu perfil",
  })
  facebookUsername: string;

  @Transform(phone)
  @IsString()
  @Matches(/^(?:\+[1-9]\d{6,14})?$/, {
    message: "En WhatsApp ingresá el número con código de país y de área",
  })
  whatsappPhone: string;

  @IsBoolean()
  showWhatsapp: boolean;
}
