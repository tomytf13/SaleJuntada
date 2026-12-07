import {
  installState,
  requestInstall,
  subscribeInstall,
} from "../utils/installPrompt";
import { watchServiceWorkerUpdates } from "../utils/serviceWorkerUpdates";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const dismissalKey = "sale-juntada:pwa-install-dismissed:v1";

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

export function PwaStatus() {
  const [registration, setRegistration] = useState<
    ServiceWorkerRegistration | undefined
  >();
  const install = useSyncExternalStore(subscribeInstall, installState);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(dismissalKey) === "true",
  );
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, nextRegistration) {
      setRegistration(nextRegistration);
    },
  });

  useEffect(() => {
    if (!registration) return;
    return watchServiceWorkerUpdates(registration);
  }, [registration]);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const canOfferInstall =
    !dismissed &&
    !isStandalone() &&
    install !== "installed" &&
    (install === "ready" ||
      isIosDevice() ||
      /android/i.test(navigator.userAgent) ||
      showInstallHelp);
  if (!needRefresh && !offlineReady && online && !canOfferInstall) return null;

  const dismissInstall = () => {
    localStorage.setItem(dismissalKey, "true");
    setDismissed(true);
    setShowInstallHelp(false);
  };

  return (
    <aside className="pwa-status" aria-live="polite">
      {!online ? (
        <div>
          <strong>Estás sin conexión</strong>
          <span>
            Podés revisar la app; para guardar cambios necesitás internet.
          </span>
        </div>
      ) : needRefresh ? (
        <div>
          <strong>Hay una versión nueva</strong>
          <span>Actualizá para usar las últimas mejoras.</span>
          <div className="pwa-status-actions">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
            >
              Actualizar
            </button>
            <button type="button" onClick={() => setNeedRefresh(false)}>
              Más tarde
            </button>
          </div>
        </div>
      ) : offlineReady && !canOfferInstall ? (
        <div>
          <strong>Sale Juntada quedó lista</strong>
          <span>La interfaz básica ya puede abrirse sin conexión.</span>
          <button type="button" onClick={() => setOfflineReady(false)}>
            Entendido
          </button>
        </div>
      ) : (
        <div>
          <strong>Instalá Sale Juntada</strong>
          <span>
            {showInstallHelp
              ? isIosDevice()
                ? "Abrí el enlace en Safari, tocá Compartir y elegí Agregar a inicio."
                : "Abrí el enlace en Chrome o Edge. En el menú buscá Instalar aplicación o Agregar a la pantalla principal."
              : "Abrila desde tu pantalla de inicio como una app."}
          </span>
          <div className="pwa-status-actions">
            <button
              type="button"
              onClick={async () => {
                const outcome = await requestInstall();
                if (outcome === "manual") setShowInstallHelp(true);
                if (outcome === "accepted") setDismissed(true);
              }}
            >
              {install === "ready" ? "Instalar" : "Cómo instalar"}
            </button>
            <button type="button" onClick={dismissInstall}>
              Ahora no
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
