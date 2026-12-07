import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminService, type AlertSettings } from "../services/gatheringService";

export function PushoverSettings({ token, id }: { token: string; id: string }) {
  const client = useQueryClient();
  const queryKey = ["admin-alerts", id];
  const query = useQuery({
    queryKey,
    queryFn: () => adminService.alertSettings(token),
    gcTime: 0,
    retry: false,
  });
  return (
    <section className="pushover-settings">
      <h2>Avisos al celular</h2>
      {query.isPending ? (
        <p>Cargando preferencias…</p>
      ) : query.isError ? (
        <button onClick={() => void query.refetch()}>
          Reintentar carga de Pushover
        </button>
      ) : (
        <SettingsForm
          key={String(query.data.connected)}
          token={token}
          settings={query.data}
          saved={(data) => client.setQueryData(queryKey, data)}
        />
      )}
    </section>
  );
}
function SettingsForm({
  token,
  settings,
  saved,
}: {
  token: string;
  settings: AlertSettings;
  saved: (data: AlertSettings) => void;
}) {
  const [accounts, setAccounts] = useState(settings.accounts);
  const [gatherings, setGatherings] = useState(settings.gatherings);
  const [user, setUser] = useState("");
  const [appToken, setAppToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo completar la operación.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const result = await adminService.saveAlerts(token, {
            accounts,
            gatherings,
            ...(!settings.connected && {
              user: user.trim(),
              token: appToken.trim(),
            }),
          });
          saved(result);
          setMessage("Preferencias guardadas.");
        });
      }}
    >
      <fieldset disabled={busy}>
        <legend>
          Pushover · {settings.connected ? "Conectado" : "Sin conectar"}
        </legend>
        {!settings.connected && (
          <>
            <p>
              Instalá Pushover en tu celular, permití las notificaciones y
              registrá el dispositivo. Copiá tu{" "}
              <a href="https://pushover.net/" target="_blank" rel="noreferrer">
                User Key
              </a>{" "}
              y el API Token de{" "}
              <a
                href="https://pushover.net/apps/build"
                target="_blank"
                rel="noreferrer"
              >
                tu aplicación en Pushover
              </a>
              .
            </p>
            <label>
              User Key{" "}
              <input
                type="password"
                autoComplete="off"
                required
                minLength={30}
                maxLength={30}
                pattern="[a-zA-Z0-9]{30}"
                value={user}
                onChange={(e) => setUser(e.target.value)}
              />
            </label>
            <label>
              API Token{" "}
              <input
                type="password"
                autoComplete="off"
                required
                minLength={30}
                maxLength={30}
                pattern="[a-zA-Z0-9]{30}"
                value={appToken}
                onChange={(e) => setAppToken(e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          <input
            type="checkbox"
            checked={accounts}
            onChange={(e) => setAccounts(e.target.checked)}
          />{" "}
          Nuevo registro · tono Bike
        </label>
        <label>
          <input
            type="checkbox"
            checked={gatherings}
            onChange={(e) => setGatherings(e.target.checked)}
          />{" "}
          Nueva juntada · tono Magic
        </label>
        <div>
          <button type="submit">
            {settings.connected ? "Guardar preferencias" : "Conectar Pushover"}
          </button>
          {settings.connected && (
            <>
              {(["account", "gathering"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      await adminService.testAlert(token, kind);
                      setMessage(
                        "Pushover aceptó el aviso de prueba. Revisá tu celular.",
                      );
                    })
                  }
                >
                  Probar {kind === "account" ? "Bike" : "Magic"}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  void run(async () =>
                    saved(await adminService.disconnectAlerts(token)),
                  )
                }
              >
                Desconectar
              </button>
            </>
          )}
        </div>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}
