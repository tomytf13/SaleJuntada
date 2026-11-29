import { normalizePaymentDestination } from "./payment-destination";

// Números de ejemplo publicados; no son cuentas de usuarios.
const CBU = "2850590940090418135201";
/** El verificador del segundo bloque es 0: la suma termina en cero. */
const ZERO_CHECK_CBU = "0170099220000067797370";
/** CVU armado para la prueba: prefijo 000 y verificadores correctos. */
const CVU = "0000003100000000000017";

describe("normalizePaymentDestination", () => {
  it.each([
    ["  MATE.Asado-26  ", "mate.asado-26"],
    [CBU, CBU],
    [ZERO_CHECK_CBU, ZERO_CHECK_CBU],
    [CVU, CVU],
    ["28505909-40090418135201", CBU],
    [" 2850 5909 4009 0418 1352 01 ", CBU],
  ])("acepta %j", (input, expected) => {
    expect(normalizePaymentDestination(input)).toBe(expected);
  });

  it("un valor vacío quita el dato", () => {
    expect(normalizePaymentDestination("   ")).toBeNull();
  });

  it.each([
    ["con un dígito cambiado en el primer bloque", "2850591940090418135201"],
    ["con un dígito cambiado en el segundo", "2850590940090418135202"],
    ["con dos dígitos invertidos", "2850590940090418153201"],
  ])("rechaza un CBU %s", (_, input) => {
    expect(() => normalizePaymentDestination(input)).toThrow("no es válido");
  });

  it.each([CBU.slice(0, 20), CBU.slice(0, 21), `${CBU}0`])(
    "rechaza un CBU incompleto o con números de más (%s)",
    (input) => {
      expect(() => normalizePaymentDestination(input)).toThrow(
        `escribiste ${input.length}`,
      );
    },
  );

  it.each(["corto", "alias con espacios", "nombre@banco", "a".repeat(21)])(
    "rechaza %j",
    (input) => {
      expect(() => normalizePaymentDestination(input)).toThrow("Cargá un alias");
    },
  );
});
