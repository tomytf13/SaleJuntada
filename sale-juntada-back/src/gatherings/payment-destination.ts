import { BadRequestException } from "@nestjs/common";

const ALIAS = /^[a-z0-9.-]{6,20}$/;
const BANK_KEY_LENGTH = 22;
/**
 * Desde cuántos números seguidos se entiende que alguien quiso escribir un
 * CBU o CVU. Sin este corte, uno al que le faltan dos dígitos entraba como
 * "alias" de 20 caracteres y recién se notaba al intentar transferir.
 */
const BANK_KEY_ATTEMPT_LENGTH = 15;

/** Dígito verificador de cada bloque del CBU. El CVU usa el mismo cálculo. */
function checkDigit(digits: string, weights: number[]) {
  const sum = weights.reduce(
    (total, weight, index) => total + weight * Number(digits[index]),
    0,
  );
  return (10 - (sum % 10)) % 10;
}

function hasValidCheckDigits(key: string) {
  return (
    checkDigit(key.slice(0, 7), [7, 1, 3, 9, 7, 1, 3]) === Number(key[7]) &&
    checkDigit(
      key.slice(8, 21),
      [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3],
    ) === Number(key[21])
  );
}

/**
 * A dónde transferirle a una persona: su alias o su CBU/CVU. Los dos viven en
 * `paymentAlias` y no se confunden, porque un alias tiene como máximo 20
 * caracteres y un CBU o CVU son 22 números.
 */
export function normalizePaymentDestination(value: string) {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;

  // Los bancos y billeteras a veces los muestran separados en bloques.
  const digits = normalized.replace(/[\s-]/g, "");
  if (/^\d+$/.test(digits) && digits.length >= BANK_KEY_ATTEMPT_LENGTH) {
    if (digits.length !== BANK_KEY_LENGTH) {
      throw new BadRequestException(
        `Un CBU o CVU tiene 22 números y escribiste ${digits.length}`,
      );
    }
    if (!hasValidCheckDigits(digits)) {
      throw new BadRequestException(
        "Ese CBU o CVU no es válido. Revisá los números o copialo desde tu banco o billetera",
      );
    }
    return digits;
  }

  if (!ALIAS.test(normalized)) {
    throw new BadRequestException(
      "Cargá un alias de 6 a 20 caracteres (letras, números, punto o guion) o un CBU o CVU de 22 números",
    );
  }
  return normalized;
}
