import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRegisterSW } from "virtual:pwa-register/react";
import { adminService, type AlertSettings } from "../services/gatheringService";

export function AdminPushSettings({
  token,
  id,
}: {
  token: string;
  id: string;
}) {
  useRegisterSW({});
  const client = useQueryClient();
  const queryKey = ["admin-web-push", id];
  const query = useQuery({
    queryKey,
    queryFn: () => adminService.alertSettings(token),
    gcTime: 0,
    retry: false,
  });
  return (
    <section className="admin-push-settings">
      <h2>Avisos al celular</h2>
      {query.isPending ? (
        <p>Cargando preferencias…</p>
      ) : query.isError ? (
        <button onClick={() => void query.refetch()}>
          Reintentar carga de avisos
        </button>
      ) : (
        <Settings
          key={String(query.data.endpoint)}
          token={token}
          settings={query.data}
          saved={(data) => client.setQueryData(queryKey, data)}
        />
      )}
    </section>
  );
}

function Settings({
  token,
  settings,
  saved,
}: {
  token: string;
  settings: AlertSettings;
  saved: (data: AlertSettings) => void;
}) {
  const supported =
    "PushManager" in window &&
    "Notification" in window &&
    "serviceWorker" in navigator;
  const [accounts, setAccounts] = useState(settings.accounts);
  const [gatherings, setGatherings] = useState(settings.gatherings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [localEndpoint, setLocalEndpoint] = useState("");
  useEffect(() => {
    if (!supported) return;
    let active = true;
    void navigator.serviceWorker
      .getRegistration()
      .then((r) => r?.pushManager.getSubscription())
      .then((s) => {
        if (active && Notification.permission === "granted")
          setLocalEndpoint(s?.endpoint ?? "");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [supported]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No pudimos actualizar los avisos.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function connect() {
    if ((await Notification.requestPermission()) !== "granted")
      throw new Error(
        "Habilitá las notificaciones de Sale Juntada en los ajustes de tu dispositivo.",
      );
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active)
      throw new Error(
        "La app está terminando de instalarse. Volvé a intentar en unos segundos.",
      );
    const key = settings.publicKey.replace(/-/g, "+").replace(/_/g, "/");
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(atob(key), (c) =>
          c.charCodeAt(0),
        ),
      }));
    const keys = subscription.toJSON().keys;
    if (!keys?.auth || !keys.p256dh)
      throw new Error("El navegador no pudo registrar este dispositivo.");
    saved(
      await adminService.saveAlerts(token, {
        accounts,
        gatherings,
        endpoint: subscription.endpoint,
        auth: keys.auth,
        p256dh: keys.p256dh,
      }),
    );
    setLocalEndpoint(subscription.endpoint);
    setMessage("Preferencias guardadas.");
  }
  const here = Boolean(
    settings.endpoint && settings.endpoint === localEndpoint,
  );
  return (
    <fieldset disabled={busy}>
      <legend>
        {here
          ? "Avisos activos en este dispositivo"
          : settings.endpoint
            ? "Hay un dispositivo registrado"
            : "Activá los avisos desde tu celular"}
      </legend>
      <p>
        Recibí una notificación aunque cierres Sale Juntada. Con la app abierta,
        cada evento tiene su tono. Con el celular bloqueado se usa el sonido del
        sistema.
      </p>
      {!supported && (
        <p>
          En iPhone con iOS 16.4 o posterior, agregá Sale Juntada a la pantalla
          de inicio y abrila desde su ícono. En Android, abrí el panel en
          Chrome.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          checked={accounts}
          disabled={!supported}
          onChange={(e) => setAccounts(e.target.checked)}
        />{" "}
        Nuevos registros
      </label>
      <label>
        <input
          type="checkbox"
          checked={gatherings}
          disabled={!supported}
          onChange={(e) => setGatherings(e.target.checked)}
        />{" "}
        Nuevas juntadas
      </label>
      <div>
        {supported && (
          <button onClick={() => void run(connect)}>
            {here
              ? "Guardar preferencias"
              : settings.endpoint
                ? "Cambiar a este dispositivo"
                : "Activar en este dispositivo"}
          </button>
        )}
        {settings.endpoint && (
          <>
            {(["account", "gathering"] as const).map((kind) => (
              <button
                key={kind}
                onClick={() =>
                  void run(async () => {
                    await adminService.testAlert(token, kind);
                    setMessage("Prueba enviada al dispositivo registrado.");
                  })
                }
              >
                Probar {kind === "account" ? "registro" : "juntada"}
              </button>
            ))}
            <button
              onClick={() =>
                void run(async () =>
                  saved(await adminService.disconnectAlerts(token)),
                )
              }
            >
              Desactivar avisos
            </button>
          </>
        )}
      </div>
      <p role="status">{message}</p>
    </fieldset>
  );
}
