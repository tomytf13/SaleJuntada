import { IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { AVATAR_MAX_LENGTH } from "../dto/avatar";

export class PersonalizationDto {
  /** Imagen comprimida por el navegador; vacío la quita. Nunca una URL. */
  @IsOptional()
  @IsString()
  @MaxLength(AVATAR_MAX_LENGTH)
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
