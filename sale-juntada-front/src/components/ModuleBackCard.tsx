import { ArrowLeft, PartyPopper } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Vuelve al inicio de la juntada desde cualquier módulo. El ícono ocupa el
 * lugar de la portada hasta que las juntadas puedan tener una imagen propia.
 */
export function ModuleBackCard({ to, title }: { to: string; title: string }) {
  return (
    <Link className="module-back" to={to}>
      <ArrowLeft size={20} aria-hidden="true" />
      <span className="module-back-cover" aria-hidden="true">
        <PartyPopper size={20} />
      </span>
      <span className="module-back-text">
        <strong>{title}</strong>
        <small>Volver al inicio de la juntada</small>
      </span>
    </Link>
  );
}
