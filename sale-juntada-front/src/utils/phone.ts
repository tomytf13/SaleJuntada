import {
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
} from "libphonenumber-js/min";

const countryNames = new Intl.DisplayNames(["es"], { type: "region" });

export const phoneCountries = getCountries()
  .map((country) => ({
    country,
    name: countryNames.of(country) ?? country,
    prefix: `+${getCountryCallingCode(country)}`,
    flag: String.fromCodePoint(...[...country].map((letter) => 127397 + letter.charCodeAt(0))),
  }))
  .sort((a, b) => a.name.localeCompare(b.name, "es"));

export function normalizeContactPhone(input: string, country: string): string | undefined {
  const value = input.trim();
  if (!value) return undefined;
  if (!isSupportedCountry(country)) throw new Error("Elegí el país de tu teléfono.");
  const phone = parsePhoneNumberFromString(value, { defaultCountry: country, extract: false });
  if (!phone || phone.ext || !phone.isPossible()) {
    throw new Error("Revisá el número de teléfono e incluí el código de área.");
  }
  if (phone.countryCallingCode !== getCountryCallingCode(country)) {
    throw new Error("El prefijo del número no coincide con el país elegido.");
  }
  return phone.number;
}

/**
 * Número para el perfil público, de cualquier país. Con `+` ya se entiende
 * solo; sin él hace falta el país elegido: no se adivina ninguno, porque el
 * prefijo equivocado llevaría el chat de WhatsApp a otra persona.
 */
export function normalizeWhatsappPhone(input: string, country: string): string {
  const value = input.trim();
  if (!value) return "";
  const selected = isSupportedCountry(country) ? country : undefined;
  if (!value.startsWith("+") && !selected) {
    throw new Error("Elegí el país de tu WhatsApp o escribí el número empezando con +.");
  }
  const phone = parsePhoneNumberFromString(value, { defaultCountry: selected, extract: false });
  if (!phone || phone.ext || !phone.isPossible()) {
    throw new Error("Revisá tu número de WhatsApp e incluí el código de área.");
  }
  return phone.number;
}

/** Lo que se reconoce de un número internacional: su país y la parte local. */
export function readInternationalPhone(input: string) {
  const value = input.trim();
  if (!value.startsWith("+")) return undefined;
  const phone = parsePhoneNumberFromString(value, { extract: false });
  return phone && { country: phone.country, nationalNumber: String(phone.nationalNumber) };
}
