import { ArrowRight, LogIn } from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useGathering } from "../hooks/useGathering";
import { GatheringHero } from "../components/GatheringHero";
import { AccountDialog } from "../components/AccountDialog";
import { declineIntent } from "../utils/declineIntent";
import "../components/Invitation.css";
import { PwaStatus } from "../components/PwaStatus";
import { ApiError, gatheringService } from "../services/gatheringService";
import { NotFoundGathering } from "./NotFoundGathering";
import { GatheringSkeleton } from "./GatheringSkeleton";

export function PublicInvitation() {
  const { slug = "" } = useParams();
  const { gathering, isPending, error, refetch } = useGathering(slug);
  const [loginOpen, setLoginOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const loadedSlug = gathering?.slug;
  useEffect(() => {
    if (loadedSlug) void gatheringService.openInvitation(loadedSlug).catch(() => {});
  }, [loadedSlug]);
  if (isPending) return <GatheringSkeleton />;
  if (error instanceof ApiError && error.status === 404)
    return <NotFoundGathering />;
  if (!gathering)
    return (
      <main className="join-gathering">
        <h1>No pudimos abrir esta juntada.</h1>
        <button onClick={() => void refetch()}>Reintentar</button>
      </main>
    );
  const share = async () => {
    try {
      const url = `${window.location.origin}/j/${slug}`;
      if (navigator.share)
        await navigator.share({ title: gathering.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMessage("Invitación copiada");
      }
    } catch {
      setShareMessage("Podés copiar el enlace desde la barra del navegador.");
    }
  };
  // Aceptar o avisar que no va, mientras la juntada reciba respuestas.
  const answer = gathering.status !== "CLOSED" && gathering.status !== "CANCELLED" ? (
    <section className="join-gathering invitation-entry">
      <span className="invitation-entry-icon" aria-hidden="true">
        <LogIn size={24} />
      </span>
      <div className="invitation-entry-copy">
        <h2>{gathering.status === "CONFIRMED" ? "¿Venís?" : "¿Cuándo podés?"}</h2>
        <p>{gathering.status === "CONFIRMED"
          ? "Para responder, ingresá con Google."
          : "Para responder, ingresá con Google. Después marcás los horarios que te quedan bien."}</p>
        <button className="primary-button" onClick={() => { declineIntent.remember(slug, false); setLoginOpen(true); }}>
          Aceptar invitación
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        <button type="button" className="invitation-secondary invitation-decline" onClick={() => { declineIntent.remember(slug, true); setLoginOpen(true); }}>
          No puedo ir
        </button>
      </div>
    </section>
  ) : null;
  return (
    <main className="app-root gathering-app">
      <header className="topbar">
        <Link className="brand" to="/" aria-label="Sale Juntada, inicio">
          <img className="brand-mark" src="/favicon.svg" alt="" width="37" height="37" />
          Sale Juntada
        </Link>
        <button className="text-link" onClick={() => setLoginOpen(true)}>
          Ingresar
        </button>
      </header>
      <GatheringHero
        gathering={{ ...gathering, isParticipant: false, participants: [] }}
        onShare={() => void share()}
        playMusic
        answer={answer}
      />
      {gathering.status === "CLOSED" && <p className="status-banner">Esta juntada terminó. Si participaste, ingresá para ver tus cuentas y dejar tu opinión.</p>}
      {shareMessage ? <p role="status">{shareMessage}</p> : null}
      <AccountDialog open={loginOpen} onClose={() => setLoginOpen(false)} />
      <PwaStatus />
    </main>
  );
}
