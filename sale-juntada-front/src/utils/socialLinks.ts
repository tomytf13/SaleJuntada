export type SocialNetwork = "instagram" | "tiktok" | "facebook" | "whatsapp";

export type SocialFields = {
  instagramUsername?: string | null;
  tiktokUsername?: string | null;
  facebookUsername?: string | null;
  whatsappPhone?: string | null;
};

const handle = /^[a-z0-9_.]+$/i;

const networks = [
  {
    network: "instagram",
    label: "Instagram",
    field: "instagramUsername",
    valid: handle,
    href: (value: string) => `https://www.instagram.com/${encodeURIComponent(value)}/`,
  },
  {
    network: "tiktok",
    label: "TikTok",
    field: "tiktokUsername",
    valid: handle,
    href: (value: string) => `https://www.tiktok.com/@${encodeURIComponent(value)}`,
  },
  {
    network: "facebook",
    label: "Facebook",
    field: "facebookUsername",
    valid: handle,
    // Sólo números es el identificador de un perfil sin nombre de usuario.
    href: (value: string) =>
      /^\d+$/.test(value)
        ? `https://www.facebook.com/profile.php?id=${value}`
        : `https://www.facebook.com/${encodeURIComponent(value)}`,
  },
  {
    network: "whatsapp",
    label: "WhatsApp",
    field: "whatsappPhone",
    valid: /^\+[1-9]\d{6,14}$/,
    href: (value: string) => `https://wa.me/${value.slice(1)}`,
  },
] as const;

/** Enlaces listos para mostrar, siempre con el dominio fijo de cada red. */
export function socialLinks(person: SocialFields) {
  return networks.flatMap(({ network, label, field, valid, href }) => {
    const value = person[field];
    return value && valid.test(value) ? [{ network, label, href: href(value) }] : [];
  });
}
