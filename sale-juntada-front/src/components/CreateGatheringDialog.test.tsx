import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gatheringService, type Gathering } from "../services/gatheringService";
import { CreateGatheringDialog } from "./CreateGatheringDialog";

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({
    user: { email: "ana@example.com", user_metadata: { full_name: "Ana" } },
    accessToken: "token",
  }),
}));
vi.mock("./LocationPicker", () => ({ LocationPicker: () => null }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Lo que manda el formulario si el navegador está en esa zona. */
async function createFrom(zone: string, day: string, start: string, end: string) {
  // Cambia a la vez la hora local de `Date` y la zona que informa `Intl`.
  vi.stubEnv("TZ", zone);
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
  const create = vi.spyOn(gatheringService, "create").mockResolvedValue({
    slug: "juntada-demo",
    status: "OPEN",
    participants: [],
  } as unknown as Gathering);
  render(
    <MemoryRouter>
      <CreateGatheringDialog open onClose={vi.fn()} />
    </MemoryRouter>,
  );

  const change = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  change("Desde", day);
  change("Hasta", day);
  change("Desde las", start);
  change("Hasta las", end);
  fireEvent.submit(screen.getByLabelText("Desde").closest("form")!);

  await waitFor(() => expect(create).toHaveBeenCalled());
  return create.mock.calls[0][0];
}

describe("CreateGatheringDialog desde otro país", () => {
  it.each([
    ["Europe/Madrid", "2027-06-12", "2027-06-12T17:00:00.000Z", "2027-06-12T21:00:00.000Z"],
    ["America/Mexico_City", "2027-06-12", "2027-06-13T01:00:00.000Z", "2027-06-13T05:00:00.000Z"],
    ["Asia/Tokyo", "2027-06-12", "2027-06-12T10:00:00.000Z", "2027-06-12T14:00:00.000Z"],
    ["Australia/Adelaide", "2027-06-12", "2027-06-12T09:30:00.000Z", "2027-06-12T13:30:00.000Z"],
  ])("usa la zona del navegador (%s)", async (zone, day, windowStart, windowEnd) => {
    const input = await createFrom(zone, day, "19:00", "23:00");

    expect(input).toMatchObject({
      timeZone: zone,
      windowStart,
      windowEnd,
      dailyStartMinutes: 19 * 60,
      dailyEndMinutes: 23 * 60,
    });
  });

  it("no corre la hora el día en que la medianoche no existe", async () => {
    // En Chile el reloj salta de las 00:00 a la 01:00 el 5/9/2027.
    const input = await createFrom("America/Santiago", "2027-09-05", "19:00", "23:00");

    expect(input.windowStart).toBe("2027-09-05T22:00:00.000Z");
    expect(input.windowEnd).toBe("2027-09-06T02:00:00.000Z");
  });

  it("calcula el borde de una hora repetida igual que el servidor", async () => {
    // En España las 02:00 del 31/10/2027 ocurren dos veces. El servidor toma
    // la segunda; si el navegador mandara la primera, la ventana quedaría una
    // hora corta y se perdería el último horario.
    const input = await createFrom("Europe/Madrid", "2027-10-30", "19:00", "02:00");

    expect(input.windowEnd).toBe("2027-10-31T01:00:00.000Z");
  });
});
