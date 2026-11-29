const hosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const videoId = /^[A-Za-z0-9_-]{11}$/;

/**
 * Identificador del video, o `null` si el texto no es un enlace de YouTube.
 * Sólo se guarda esto: la dirección del reproductor la arma la app, así nadie
 * puede meter otro sitio dentro de la invitación.
 */
export function youTubeVideoId(input: string): string | null {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port) return null;
  const [first, second] = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined;
  if (url.hostname === "youtu.be") id = first;
  else if (hosts.has(url.hostname)) {
    if (first === "watch") id = url.searchParams.get("v");
    else if (first === "shorts" || first === "live" || first === "embed") id = second;
  }
  return id && videoId.test(id) ? id : null;
}
