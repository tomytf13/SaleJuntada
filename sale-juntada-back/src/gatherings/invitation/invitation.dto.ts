import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

/** Debajo de los 100 KB que la API acepta por pedido. */
export const COVER_MAX_LENGTH = 90_000;

export class PersonalizationDto {
  /** Imagen comprimida por el navegador; vacío la quita. Nunca una URL. */
  @IsOptional()
  @IsString()
  @MaxLength(COVER_MAX_LENGTH)
  @Matches(/^(?:data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2})?$/, {
    message: "Subí una imagen válida",
  })
  coverImage?: string;

  /** Enlace de YouTube; vacío quita la música. */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  musicUrl?: string;
}

export class DeclineInvitationDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;
}
