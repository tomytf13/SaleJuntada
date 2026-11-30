import { Logger } from "@nestjs/common";
import * as push from "web-push";
import { pendingReminders, RemindersService } from "./reminders.service";

jest.mock("web-push", () => ({
  ...jest.requireActual("web-push"),
  sendNotification: jest.fn(),
}));

const now = new Date("2026-11-22T19:00:00Z");
const future = {
  status: "CONFIRMED",
  finalizedStart: new Date("2026-11-22T22:00:00Z"),
};
const started = {
  status: "CONFIRMED",
  finalizedStart: new Date("2026-11-22T15:00:00Z"),
};
const person = { id: "me", rsvpStatus: null, expensesReadyAt: null };
const going = { ...person, rsvpStatus: "GOING" };
const empty = { allReady: false, transfers: [], expenses: [] };
const friendPaid = { ...empty, expenses: [{ paidByParticipantId: "friend" }] };
const iPaid = { ...empty, expenses: [{ paidByParticipantId: "me" }] };
const owing = {
  ...friendPaid,
  allReady: true,
  expenseRound: 2,
  transfers: [{ fromParticipantId: "me", settled: false }],
};
const pages = (...args: Parameters<typeof pendingReminders>) =>
  pendingReminders(...args).map((p) => p.page);
const keys = (...args: Parameters<typeof pendingReminders>) =>
  pendingReminders(...args).map((p) => p.key);

describe("recordatorios personales", () => {
  it("pide asistencia sólo antes de una fecha confirmada y sin respuesta", () => {
    expect(pages(person, future, null, now)).toEqual(["invitados"]);
    for (const rsvpStatus of ["GOING", "NOT_GOING", "MAYBE"]) {
      expect(pages({ ...person, rsvpStatus }, future, null, now)).toEqual([]);
    }
    expect(pages(person, { ...future, status: "OPEN" }, null, now)).toEqual([]);
    expect(pages(person, future, null, future.finalizedStart)).toEqual([]);
  });

  it("una fecha nueva es un pendiente de asistencia nuevo", () => {
    const moved = {
      ...future,
      finalizedStart: new Date("2026-11-29T22:00:00Z"),
    };
    expect(keys(person, moved, null, now)).not.toEqual(
      keys(person, future, null, now),
    );
  });

  it("no pide gastos antes de que empiece la juntada, aunque ya haya cargados", () => {
    expect(pages(going, future, friendPaid, now)).toEqual([]);
    expect(pages(going, future, iPaid, now)).toEqual([]);
    expect(pages(going, started, friendPaid, now)).toEqual(["cuentas"]);
    expect(pages(going, started, empty, now)).toEqual(["cuentas"]);
  });

  it("sin fecha pide gastos recién cuando alguien carga el primero", () => {
    const undated = { status: "OPEN", finalizedStart: null };
    expect(pages(going, undated, empty, now)).toEqual([]);
    expect(pages(person, undated, friendPaid, now)).toEqual(["cuentas"]);
  });

  it("a quien ya cargó un gasto le pide que marque que terminó", () => {
    const [pending] = pendingReminders(going, started, iPaid, now);
    expect(pending).toMatchObject({ key: "listo:1", page: "cuentas" });
    expect(pending.body).toContain("marcá que terminaste");
    expect(
      pages({ ...going, expensesReadyAt: now }, started, iPaid, now),
    ).toEqual([]);
  });

  it("sin reparto confirmado no pide marcar el cierre, que todavía no se puede", () => {
    const unconfirmed = { needsShareConfirmation: true };
    expect(pages(going, started, { ...iPaid, ...unconfirmed }, now)).toEqual(
      [],
    );
    const [pending] = pendingReminders(
      going,
      started,
      { ...friendPaid, ...unconfirmed },
      now,
    );
    expect(pending.body).toBe("Si tenés gastos de la juntada, cargalos.");
  });

  it("no pide gastos a quien no participa del reparto o ya cerró su carga", () => {
    expect(
      pages(going, started, { ...friendPaid, shares: { me: 0 } }, now),
    ).toEqual([]);
    expect(
      pages({ ...person, rsvpStatus: "NOT_GOING" }, started, friendPaid, now),
    ).toEqual([]);
    expect(
      pages({ ...going, expensesReadyAt: now }, started, friendPaid, now),
    ).toEqual([]);
  });

  it("con la juntada terminada sólo avisa si hay cuentas pendientes", () => {
    const closed = { ...future, status: "CLOSED" };
    expect(pages(going, closed, empty, now)).toEqual([]);
    expect(pages(going, closed, friendPaid, now)).toEqual(["cuentas"]);
    expect(
      pages({ ...going, expensesReadyAt: now }, closed, owing, now),
    ).toEqual(["cuentas/transferencias"]);
  });

  it("recuerda sólo las transferencias propias, definitivas y pendientes", () => {
    const ready = { ...going, expensesReadyAt: now };
    expect(keys(ready, future, owing, now)).toEqual(["transferencia:2"]);
    expect(pages(ready, future, { ...owing, allReady: false }, now)).toEqual(
      [],
    );
    expect(
      pages(
        ready,
        future,
        {
          ...owing,
          transfers: [{ fromParticipantId: "friend", settled: false }],
        },
        now,
      ),
    ).toEqual([]);
    expect(pages(ready, future, { ...owing, transfers: [] }, now)).toEqual([]);
    expect(
      pages(ready, { ...future, status: "CANCELLED" }, owing, now),
    ).toEqual([]);
  });
});

describe("envío de recordatorios", () => {
  const endpoint = "https://fcm.googleapis.com/fcm/send/secreto";
  const send = push.sendNotification as jest.Mock;
  const row = {
    participantId: "me",
    deviceId: "device",
    endpoint,
    p256dh: "p256dh",
    auth: "auth",
    nextCheck: new Date("2026-11-22T00:00:00Z"),
    lastSentAt: null as Date | null,
    sentCounts: {} as Record<string, number>,
    failures: 0,
  };
  // 12:00 en Argentina.
  const noon = new Date("2026-11-22T15:00:00Z");

  function setup(overrides: Partial<typeof row> = {}) {
    const reminders = {
      findMany: jest.fn().mockResolvedValue([{ ...row, ...overrides }]),
      findUnique: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      upsert: jest.fn(),
    };
    const prisma = {
      gatheringReminder: reminders,
      reminderSigningKey: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ publicKey: "public", privateKey: "private" }),
      },
      participant: {
        findUnique: jest.fn().mockResolvedValue({
          ...person,
          gatheringId: "gathering",
          gathering: {
            status: "CONFIRMED",
            slug: "asado",
            title: "Asado",
            finalizedStart: new Date("2026-11-23T00:00:00Z"),
            disabledServices: ["cuentas"],
          },
        }),
      },
    };
    const service = new RemindersService(prisma as never, {} as never);
    const tick = () => (service as unknown as { tick(): Promise<void> }).tick();
    return { service, reminders, tick };
  }
  const attendance = "asistencia:2026-11-23T00:00:00.000Z";

  beforeEach(() => {
    jest.useFakeTimers({ now: noon });
    send.mockReset().mockResolvedValue({});
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("envía, guarda el aviso por unas horas y cuenta el pendiente", async () => {
    const { reminders, tick } = setup();
    await tick();
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(send.mock.calls[0][1])).toMatchObject({
      title: "Asado",
      body: "Avisale al grupo si vas.",
      url: "/j/asado/invitados",
    });
    expect(send.mock.calls[0][2].TTL).toBe(4 * 3600);
    expect(reminders.updateMany).toHaveBeenLastCalledWith({
      where: { participantId: "me", deviceId: "device" },
      data: { lastSentAt: noon, failures: 0, sentCounts: { [attendance]: 1 } },
    });
  });

  it.each([
    ["antes de las 10", "2026-11-22T12:59:59Z"],
    ["desde las 21", "2026-11-23T00:00:00Z"],
    ["de madrugada", "2026-11-22T06:00:00Z"],
  ])("no revisa ni envía %s de Argentina", async (_label, time) => {
    jest.setSystemTime(new Date(time));
    const { reminders, tick } = setup();
    await tick();
    expect(reminders.findMany).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("no deja el aviso en espera más allá de las 21", async () => {
    jest.setSystemTime(new Date("2026-11-22T23:30:00Z"));
    const { tick } = setup();
    await tick();
    expect(send.mock.calls[0][2].TTL).toBe(30 * 60);
  });

  it("envía como máximo un aviso por día argentino", async () => {
    // Las 10:30 del mismo día en Argentina.
    const today = setup({ lastSentAt: new Date("2026-11-22T13:30:00Z") });
    await today.tick();
    expect(send).not.toHaveBeenCalled();
    // Las 20:30 del día anterior, que en UTC cae en el mismo día de hace menos de 24 h.
    const yesterday = setup({ lastSentAt: new Date("2026-11-21T23:30:00Z") });
    await yesterday.tick();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("deja de insistir al tercer aviso del mismo pendiente", async () => {
    const third = setup({ sentCounts: { [attendance]: 2 } });
    await third.tick();
    expect(third.reminders.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sentCounts: { [attendance]: 3 } }),
      }),
    );
    send.mockClear();
    await setup({ sentCounts: { [attendance]: 3 } }).tick();
    expect(send).not.toHaveBeenCalled();
  });

  it("borra la suscripción que el servicio push da por vencida", async () => {
    send.mockRejectedValue(
      new push.WebPushError("gone", 410, {}, "", endpoint),
    );
    const { reminders, tick } = setup();
    await tick();
    expect(reminders.deleteMany).toHaveBeenCalledWith({
      where: { participantId: "me", deviceId: "device", endpoint },
    });
  });

  it.each([
    [0, 30],
    [2, 120],
    [20, 24 * 60],
  ])(
    "tras %i fallos previos reintenta en %i min y registra la causa",
    async (failures, minutes) => {
      send.mockRejectedValue(
        new push.WebPushError(
          "rejected",
          403,
          {},
          `clave inválida para ${endpoint}`,
          endpoint,
        ),
      );
      const { reminders, tick } = setup({ failures });
      await tick();
      expect(reminders.updateMany).toHaveBeenLastCalledWith({
        where: { participantId: "me", deviceId: "device", endpoint },
        data: {
          failures: failures + 1,
          nextCheck: new Date(noon.getTime() + minutes * 60_000),
        },
      });
      const message = (Logger.prototype.warn as jest.Mock).mock.calls[0][0];
      expect(message).toContain("estado 403: clave inválida");
      expect(message).toContain("fcm.googleapis.com");
      expect(message).not.toContain("secreto");
    },
  );

  it("informa la huella de la suscripción guardada, no su dirección", async () => {
    const { service, reminders } = setup();
    reminders.findUnique.mockResolvedValue({ endpoint });
    const settings = await service.settings("me", "device");
    expect(settings).toEqual({
      enabled: true,
      publicKey: "public",
      endpointHash:
        "6becf5f6dfde2906cec79c2147ef3636555e4400beac5046411fc127655c0d20",
    });
  });

  it("al activar actualiza las otras juntadas de la misma cuenta en el dispositivo", async () => {
    const { service, reminders } = setup();
    const subscription = { endpoint, p256dh: "nuevo", auth: "nuevo" };
    await service.enable(
      { id: "me", authUserId: "account" },
      "device",
      subscription,
    );
    expect(reminders.updateMany).toHaveBeenCalledWith({
      where: {
        deviceId: "device",
        endpoint: { not: endpoint },
        participant: { authUserId: "account" },
      },
      data: { ...subscription, failures: 0 },
    });
  });

  it("sin cuenta vinculada no toca otras juntadas", async () => {
    const { service, reminders } = setup();
    await service.enable({ id: "me", authUserId: null }, "device", {
      endpoint,
      p256dh: "p",
      auth: "a",
    });
    expect(reminders.updateMany).not.toHaveBeenCalled();
  });
});
