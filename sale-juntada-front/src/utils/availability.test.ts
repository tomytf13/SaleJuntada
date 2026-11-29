import { describe, expect, it } from "vitest";
import { formatAvailabilitySummary } from "./availability";

describe("formatAvailabilitySummary", () => {
  it("agrupa y ordena los horarios disponibles por día", () => {
    expect(
      formatAvailabilitySummary([
        {
          id: "second",
          startsAt: "2026-08-17T21:00:00",
          endsAt: "2026-08-18T00:00:00",
          kind: "AVAILABLE",
        },
        {
          id: "first",
          startsAt: "2026-08-17T19:00:00",
          endsAt: "2026-08-17T22:00:00",
          kind: "AVAILABLE",
        },
      ], undefined),
    ).toContain("19:00 y 21:00");
  });

  it("no presenta como respuesta una opción que no está disponible", () => {
    expect(
      formatAvailabilitySummary([
        {
          id: "maybe",
          startsAt: "2026-08-17T20:00:00",
          endsAt: "2026-08-17T23:00:00",
          kind: "MAYBE",
        },
      ], undefined),
    ).toBe("Todavía no respondió");
  });

  it("muestra día y hora en la zona de la juntada, no en la de quien mira", () => {
    const summary = formatAvailabilitySummary(
      [
        {
          id: "tokyo",
          startsAt: "2027-06-12T15:30:00Z",
          endsAt: "2027-06-12T18:30:00Z",
          kind: "AVAILABLE",
        },
      ],
      "Asia/Tokyo",
    );
    expect(summary).toContain("13");
    expect(summary).toContain("00:30");
  });
});
