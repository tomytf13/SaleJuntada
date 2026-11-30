import { ArrowLeft, PartyPopper } from "lucide-react";
import { Link } from "react-router-dom";
import "./Invitation.css";

/** Vuelve al inicio de la juntada desde cualquier módulo, con su portada. */
export function ModuleBackCard({ to, title, coverImage }: { to: string; title: string; coverImage?: string | null }) {
  return (
    <Link className="module-back" to={to}>
      <ArrowLeft size={20} aria-hidden="true" />
      <span className="module-back-cover" aria-hidden="true">
        {coverImage ? <img src={coverImage} alt="" /> : <PartyPopper size={20} />}
      </span>
      <span className="module-back-text">
        <strong>{title}</strong>
        <small>Volver al inicio de la juntada</small>
      </span>
    </Link>
  );
}
