import "./Social.css";
import { socialLinks, type SocialFields } from "../utils/socialLinks";
import { SocialIcon } from "./SocialIcon";

/** Fila de iconos clickeables debajo del nombre de cada persona. */
export function SocialLinks({ name, person }: { name: string; person: SocialFields }) {
  const links = socialLinks(person);
  if (!links.length) return null;
  return (
    <span className="social-links">
      {links.map((link) => (
        <a
          key={link.network}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${link.label} de ${name}`}
          title={link.label}
        >
          <SocialIcon network={link.network} />
        </a>
      ))}
    </span>
  );
}
