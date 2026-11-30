import { IsString, MaxLength } from "class-validator";

export class UpdatePaymentAliasDto {
  /** Alias o CBU/CVU. El formato lo valida `normalizePaymentDestination`. */
  @IsString()
  @MaxLength(40)
  paymentAlias!: string;
}
