import { useEffect, useState, type ReactNode } from "react";
import { invitationService } from "../services/invitationService";
import { declineIntent } from "../utils/declineIntent";
import "./Invitation.css";

/**
 * "No puedo ir" junto a aceptar. Avisar no suma a la persona al grupo, y
 * siempre puede cambiar de idea. `children` es el camino para aceptar.
 */
export function InvitationAnswer({ slug, name, children }: { slug: string; name: string; children: ReactNode }) {
  const [step, setStep] = useState<"asking" | "confirming" | "declined">(() => (declineIntent.read(slug) ? "confirming" : "asking"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    invitationService.declineStatus(slug).then(
      (status) => {
        if (!cancelled && status.declined) setStep("declined");
      },
      () => {},
    );
    return () => { cancelled = true; };
  }, [slug]);

  async function run(action: () => Promise<{ declined: boolean }>) {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      declineIntent.remember(slug, false);
      setStep(result.declined ? "declined" : "asking");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos guardar tu respuesta.");
    } finally {
      setBusy(false);
    }
  }

  const alert = error ? <p role="alert" className="form-error">{error}</p> : null;

  if (step === "declined") {
    return (
      <section className="join-gathering invitation-answer">
        <p role="status"><strong>Listo.</strong> Avisamos que no podés ir. Lo ve el grupo de la juntada.</p>
        {alert}
        <button type="button" className="invitation-secondary" disabled={busy} onClick={() => void run(() => invitationService.withdrawDecline(slug))}>Cambié de idea</button>
      </section>
    );
  }

  if (step === "confirming") {
    return (
      <section className="join-gathering invitation-answer">
        <h2>¿Avisamos que no podés ir?</h2>
        <p>El grupo va a ver tu nombre. No te sumás a la juntada.</p>
        {alert}
        <button type="button" className="primary-button" disabled={busy} onClick={() => void run(() => invitationService.decline(slug, name))}>{busy ? "Avisando…" : "Sí, avisar"}</button>
        <button type="button" className="invitation-secondary" disabled={busy} onClick={() => { declineIntent.remember(slug, false); setStep("asking"); setError(""); }}>Volver</button>
      </section>
    );
  }

  return (
    <>
      {children}
      <button type="button" className="invitation-secondary invitation-decline" onClick={() => setStep("confirming")}>No puedo ir</button>
    </>
  );
}
