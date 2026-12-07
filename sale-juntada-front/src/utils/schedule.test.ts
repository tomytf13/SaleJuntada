import { describe, it, expect } from "vitest";
import { calendarDate, scheduleInstant, shiftDay, windowDaySpan } from "./schedule";
import { decorateSlot } from "./gatheringHelpers";
const zone = "America/Argentina/Tucuman";
describe("horarios nocturnos", () => {
  it("mantiene el día del evento aunque UTC esté en el siguiente", () => {
    expect(calendarDate("2026-10-11T00:00:00Z", zone)).toBe("2026-10-10");
    expect(scheduleInstant("2026-10-10", 1260, zone).toISOString()).toBe(
      "2026-10-11T00:00:00.000Z",
    );
    expect(scheduleInstant("2026-10-10", 1680, zone).toISOString()).toBe(
      "2026-10-11T07:00:00.000Z",
    );
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("muestra la hora de fin y el cruce de día en una opción", () => {
    expect(
      decorateSlot(
        {
          id: "night",
          startsAt: "2026-10-11T00:00:00Z",
          endsAt: "2026-10-11T07:00:00Z",
        },
        zone,
      ).range,
    ).toBe("21:00 – 04:00 (día siguiente)");
  });
});
describe("juntadas en otra zona que la de quien mira", () => {
  // 12 y 13 de junio en Tokio; en UTC o en América arranca el día anterior.
  const tokyo = {
    windowStart: "2027-06-11T23:00:00Z",
    windowEnd: "2027-06-13T14:00:00Z",
    dailyEndMinutes: 1380,
    timeZone: "Asia/Tokyo",
  };
  it("cuenta los días a duplicar en la zona de la juntada", () => {
    expect(windowDaySpan(tokyo)).toBe(1);
  });
  it("no suma el día en el que termina una franja nocturna", () => {
    expect(
      windowDaySpan({
        windowStart: "2027-06-12T10:00:00Z",
        windowEnd: "2027-06-12T17:00:00Z",
        dailyEndMinutes: 1560,
        timeZone: "Asia/Tokyo",
      }),
    ).toBe(0);
  });
});
