import type { SocialNetwork } from "../utils/socialLinks";

const instagram = (
  <>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <path d="M17.2 6.8h.01" />
  </>
);
const note = "M14 3v12.5a4.5 4.5 0 1 1-4.5-4.5M14 3c.4 2.9 2.5 4.9 5.5 5.2";
const facebook = "M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z";
const bubble = "M3 21l1.65-4.9A8.8 8.8 0 1 1 8 19.4z";
const handset = "M8.9 7.9c.3-.1.7-.1.9.1l1.1 2.4-.8 1.1c.8 1.6 1.9 2.6 3.5 3.4l1-1 2.3 1.1c.1.9-.9 2.1-2.2 2.1-3.2 0-7-3.9-7-6.9 0-1.1.5-2 1.2-2.3z";

/** Círculo con el color de cada red. Decorativo: el nombre lo pone quien lo usa. */
export function SocialIcon({ network }: { network: SocialNetwork }) {
  return (
    <span className={`social-icon social-icon-${network}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {network === "instagram" ? <g stroke="#fff" strokeWidth="2.2">{instagram}</g> : null}
        {network === "tiktok" ? (
          <g strokeWidth="2.4">
            <path d={note} stroke="#25f4ee" transform="translate(-1 -.6)" />
            <path d={note} stroke="#fe2c55" transform="translate(1 .6)" />
            <path d={note} stroke="#fff" />
          </g>
        ) : null}
        {network === "facebook" ? <path d={facebook} fill="#fff" /> : null}
        {network === "whatsapp" ? (
          <>
            <path d={bubble} stroke="#fff" strokeWidth="2" />
            <path d={handset} fill="#fff" />
          </>
        ) : null}
      </svg>
    </span>
  );
}
