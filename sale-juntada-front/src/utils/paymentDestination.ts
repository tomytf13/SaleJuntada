/**
 * A dónde transferirle a una persona: su alias o su CBU/CVU. Las reglas son
 * las mismas que aplica el servidor en `payment-destination.ts`.
 */
const ALIAS = /^[a-z0-9.-]{6,20}$/;
/** Desde cuántos números se entiende que quiso escribir un CBU o CVU. */
const BANK_KEY_ATTEMPT_LENGTH = 15;

export function isBankKey(value: string) {
  return /^\d{22}$/.test(value);
}

/** Cómo nombrar el dato que cargó alguien. */
export function paymentKind(value: string) {
  return isBankKey(value) ? "CBU/CVU" : "Alias";
}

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

export function parsePaymentDestination(
  input: string,
): { value: string; error?: undefined } | { error: string } {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return { value: "" };

  // Los bancos y billeteras a veces los muestran separados en bloques.
  const digits = normalized.replace(/[\s-]/g, "");
  if (/^\d+$/.test(digits) && digits.length >= BANK_KEY_ATTEMPT_LENGTH) {
    if (digits.length !== 22) {
      return {
        error: `Un CBU o CVU tiene 22 números y escribiste ${digits.length}.`,
      };
    }
    return hasValidCheckDigits(digits)
      ? { value: digits }
      : {
          error:
            "Ese CBU o CVU no es válido. Revisá los números o copialo desde tu banco o billetera.",
        };
  }

  return ALIAS.test(normalized)
    ? { value: normalized }
    : {
        error:
          "Cargá un alias de 6 a 20 caracteres (letras, números, punto o guion) o un CBU o CVU de 22 números.",
      };
}
