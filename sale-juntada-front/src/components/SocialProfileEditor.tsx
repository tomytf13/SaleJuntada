import { useEffect, useId, useState, type FormEvent } from "react";
import "./ParticipantProfileEditor.css";
import "./Social.css";
import { socialService, type SocialProfile, type SocialProfileInput } from "../services/socialService";
import { normalizeWhatsappPhone, phoneCountries, readInternationalPhone } from "../utils/phone";
import { socialLinks, type SocialNetwork } from "../utils/socialLinks";
import { SocialIcon } from "./SocialIcon";

const handles: { key: "instagramUsername" | "tiktokUsername" | "facebookUsername"; network: SocialNetwork; label: string; prefix: string; max: number; placeholder: string }[] = [
  { key: "instagramUsername", network: "instagram", label: "Instagram", prefix: "@", max: 31, placeholder: "tu.usuario" },
  { key: "tiktokUsername", network: "tiktok", label: "TikTok", prefix: "@", max: 25, placeholder: "tu.usuario" },
  { key: "facebookUsername", network: "facebook", label: "Facebook", prefix: "", max: 50, placeholder: "nombre.de.usuario" },
];

const toForm = (profile: SocialProfile): SocialProfileInput => ({
  instagramUsername: profile.instagramUsername ?? "",
  tiktokUsername: profile.tiktokUsername ?? "",
  facebookUsername: profile.facebookUsername ?? "",
  whatsappPhone: profile.whatsappPhone ?? "",
  showWhatsapp: profile.showWhatsapp,
});

export function SocialProfileEditor({ gatheringId, participantId, token, onSaved }: {
  gatheringId: string; participantId: string; token: string;
  onSaved(profile: SocialProfile): void;
}) {
  const id = useId();
  // `saved` es lo que hay en el servidor; `form`, lo que se está editando.
  const [saved, setSaved] = useState<SocialProfileInput | null>(null);
  const [form, setForm] = useState<SocialProfileInput | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [country, setCountry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    socialService.get(gatheringId, participantId, token).then(
      (profile) => {
        if (cancelled) return;
        setSaved(toForm(profile));
        setForm(toForm(profile));
        setError("");
      },
      () => {
        if (!cancelled) setError("No pudimos cargar tus redes.");
      },
    );
    return () => { cancelled = true; };
  }, [gatheringId, participantId, token, attempt]);

  // Sin saber lo que hay guardado no se muestra el formulario: guardar campos
  // vacíos borraría las redes.
  if (!form || !saved) {
    return (
      <section className="participant-profile-editor social-editor">
        <h3>Tus redes</h3>
        {error ? (
          <>
            <p role="alert" className="form-error">{error}</p>
            <button type="button" className="primary-button" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Reintentar</button>
          </>
        ) : <p role="status">Cargando tus redes…</p>}
      </section>
    );
  }

  const change = (patch: Partial<SocialProfileInput>) => {
    setForm({ ...form, ...patch });
    setDone(false);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const [testLink] = socialLinks({ whatsappPhone: saved.whatsappPhone });
  // Un número que empieza con + manda sobre el selector.
  const typed = readInternationalPhone(form.whatsappPhone);
  const shownCountry = typed?.country ?? country;
  // Al elegir otro país se quita el prefijo anterior para que valga el nuevo.
  const chooseCountry = (next: string) => {
    setCountry(next);
    change(typed ? { whatsappPhone: typed.nationalNumber } : {});
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    setError("");
    setDone(false);
    let whatsappPhone: string;
    try {
      whatsappPhone = normalizeWhatsappPhone(form.whatsappPhone, country);
      if (form.showWhatsapp && !whatsappPhone) throw new Error("Escribí tu número para mostrar tu WhatsApp.");
    } catch (caught) {
      setError((caught as Error).message);
      return;
    }
    setBusy(true);
    try {
      const profile = await socialService.save(gatheringId, participantId, token, { ...form, whatsappPhone });
      setSaved(toForm(profile));
      setForm(toForm(profile));
      setDone(true);
      onSaved(profile);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos guardar tus redes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="participant-profile-editor social-editor" onSubmit={submit} noValidate>
      <h3>Tus redes</h3>
      <p>Son opcionales y valen para todas tus juntadas. Las ven quienes se unieron a una juntada en la que estás.</p>
      {handles.map((item) => (
        <div className="social-field" key={item.key}>
          <label htmlFor={`${id}-${item.network}`}><SocialIcon network={item.network} />{item.label}</label>
          <div className="social-input">
            {item.prefix ? <span aria-hidden="true">{item.prefix}</span> : null}
            <input id={`${id}-${item.network}`} value={form[item.key]} maxLength={item.max} placeholder={item.placeholder} autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={busy} aria-describedby={item.network === "facebook" ? `${id}-facebook-help` : undefined} onChange={(event) => change({ [item.key]: event.target.value })} />
          </div>
          {item.network === "facebook" ? <small id={`${id}-facebook-help`}>El nombre que aparece después de facebook.com/</small> : null}
        </div>
      ))}
      <div className="social-field social-field-whatsapp">
        <label htmlFor={`${id}-whatsapp`}><SocialIcon network="whatsapp" />WhatsApp</label>
        <select className="social-country" aria-label="País de tu WhatsApp" value={shownCountry} disabled={busy} onChange={(event) => chooseCountry(event.target.value)}>
          <option value="">Elegí tu país</option>
          {phoneCountries.map((item) => (
            <option key={item.country} value={item.country}>{item.flag} {item.name} ({item.prefix})</option>
          ))}
        </select>
        <div className="social-input">
          <input id={`${id}-whatsapp`} type="tel" inputMode="tel" autoComplete="tel" value={form.whatsappPhone} maxLength={32} placeholder="Código de área y número" disabled={busy} aria-describedby={`${id}-whatsapp-help`} onChange={(event) => change(event.target.value.trim() ? { whatsappPhone: event.target.value } : { whatsappPhone: event.target.value, showWhatsapp: false })} />
        </div>
        <label className="social-toggle"><input type="checkbox" checked={form.showWhatsapp} disabled={busy} onChange={(event) => change({ showWhatsapp: event.target.checked })} />Mostrar mi WhatsApp al grupo</label>
        <small id={`${id}-whatsapp-help`}>
          Elegí tu país, o pegá el número completo empezando con +. Quienes lo vean van a poder conocer tu número y escribirte. Sólo se muestra si activás esta opción.
          {testLink && !dirty ? <> <a href={testLink.href} target="_blank" rel="noopener noreferrer">Probar mi enlace de WhatsApp</a></> : null}
        </small>
      </div>
      <p>En las redes, escribí solo el usuario, sin pegar enlaces. Dejá un campo vacío para quitarlo.</p>
      {error ? <p role="alert" className="form-error">{error}</p> : null}
      {done ? <p role="status">Tus redes quedaron guardadas.</p> : null}
      <button className="primary-button" disabled={busy || !dirty}>{busy ? "Guardando…" : "Guardar mis redes"}</button>
    </form>
  );
}
