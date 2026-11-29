export type LinkNetwork = "instagram" | "tiktok" | "facebook";

const hosts: Record<LinkNetwork, string[]> = {
  instagram: ["instagram.com", "www.instagram.com"],
  tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com"],
  facebook: ["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.com", "www.fb.com"],
};

// Primer tramo de rutas que no son un perfil.
const notProfiles: Record<LinkNetwork, string[]> = {
  instagram: ["p", "reel", "reels", "stories", "explore", "accounts", "tv", "direct", "share"],
  tiktok: [],
  facebook: ["share", "sharer", "watch", "groups", "pages", "people", "events", "photo", "marketplace", "reel", "stories"],
};

/**
 * Usuario de un enlace de perfil, o `null` si el texto no es el enlace de un
 * perfil de esa red. Nunca se guarda el enlace: sólo el usuario, y la app
 * vuelve a armar la dirección con un dominio fijo.
 */
export function handleFromProfileLink(network: LinkNetwork, input: string): string | null {
  const text = input.trim();
  if (text.length > 300 || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port || !hosts[network].includes(url.hostname)) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 1) return null;
  const [first] = segments;
  if (network === "facebook" && first === "profile.php") {
    const id = url.searchParams.get("id");
    return id && /^\d{5,20}$/.test(id) ? id : null;
  }
  if (first.endsWith(".php") || notProfiles[network].includes(first.toLowerCase())) return null;
  if (network === "tiktok") return first.startsWith("@") ? first.slice(1) : null;
  return first;
}

/**
 * Lo que queda en el campo al pegar o salir de él: el usuario si era un enlace
 * de perfil, o `null` si parece un enlace que no sirve.
 */
export function readSocialInput(network: LinkNetwork, input: string): string | null {
  const text = input.trim();
  const fromLink = handleFromProfileLink(network, text);
  if (fromLink !== null) return fromLink;
  if (text.includes("/") || /(^|\.)(instagram|tiktok|facebook|fb)\.com\b/i.test(text)) return null;
  return text.replace(/^@/, "");
}
