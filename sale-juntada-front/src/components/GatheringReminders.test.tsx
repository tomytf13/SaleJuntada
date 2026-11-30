import "@testing-library/jest-dom/vitest";
import { createHash } from "node:crypto";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GatheringReminders } from "./GatheringReminders";

const api = vi.hoisted(() => vi.fn());
vi.mock("../services/gatheringService", () => ({ reminderPreferences: api }));

const endpoint = "https://fcm.googleapis.com/fcm/send/actual";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const subscription = {
  endpoint,
  toJSON: () => ({ keys: { auth: "auth", p256dh: "p256dh" } }),
};
const getSubscription = vi.fn();

beforeEach(() => {
  getSubscription.mockResolvedValue(subscription);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: async () => "granted" });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => ({ active: {}, pushManager: { getSubscription } }) },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

function show(saved: string | null) {
  let stored = saved;
  api.mockImplementation(async (_g, _p, _d, _t, method, body) => {
    if (method === "PUT") stored = body.endpoint;
    return { enabled: Boolean(stored), publicKey: "AQID", endpointHash: stored ? hash(stored) : null };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GatheringReminders gatheringId="g" participantId="p" token="t" />
    </QueryClientProvider>,
  );
}

it("figura activado sólo si el servidor guarda la suscripción de este navegador", async () => {
  show(endpoint);
  expect(await screen.findByRole("button", { name: "Desactivar en este dispositivo" })).toBeEnabled();
  expect(screen.queryByRole("status")).toBeNull();
});

it("avisa que se desconectó y permite volver a activar si la suscripción cambió", async () => {
  show("https://fcm.googleapis.com/fcm/send/anterior");
  expect(await screen.findByRole("status")).toHaveTextContent("se desconectaron");
  const activate = screen.getByRole("button", { name: "Activar en este dispositivo" });
  await waitFor(() => expect(activate).toBeEnabled());
  fireEvent.click(activate);
  expect(await screen.findByRole("button", { name: "Desactivar en este dispositivo" })).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("g", "p", expect.any(String), "t", "PUT", {
    endpoint,
    auth: "auth",
    p256dh: "p256dh",
  });
  expect(screen.queryByRole("status")).toBeNull();
});

it("avisa que se desconectó si el navegador ya no tiene suscripción", async () => {
  getSubscription.mockResolvedValue(null);
  show(endpoint);
  expect(await screen.findByRole("status")).toHaveTextContent("se desconectaron");
  expect(screen.getByRole("button", { name: "Activar en este dispositivo" })).toBeInTheDocument();
});

it("sin avisos activados no habla de desconexión y explica la frecuencia", async () => {
  show(null);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Activar en este dispositivo" })).toBeEnabled(),
  );
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByText(/Como máximo un aviso por día/)).toBeInTheDocument();
});
