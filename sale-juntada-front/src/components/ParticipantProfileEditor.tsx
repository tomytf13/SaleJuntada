import { useEffect, useState } from "react";
import { Camera, Check } from "lucide-react";
import { gatheringService, type Participant } from "../services/gatheringService";
import { avatarPresets, loadPhoto, type LoadedPhoto } from "../utils/gatheringHelpers";
import { ParticipantAvatar } from "./ParticipantAvatar";
import { PhotoCropper } from "./PhotoCropper";
import "./ParticipantProfileEditor.css";

export function ParticipantProfileEditor({ gatheringId, participant, token, googlePhoto, onSaved }: {
  gatheringId: string;
  participant: Participant;
  token: string;
  googlePhoto?: string | null;
  onSaved(avatarUrl: string): void;
}) {
  // `null` = sin cambios pendientes: se muestra lo que ya está guardado.
  const [draft, setDraft] = useState<string | null>(null);
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const [applyToAll, setApplyToAll] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<"all" | "here" | null>(null);
  const selected = draft ?? participant.avatarUrl ?? "emoji:🦆";
  const choose = (value: string) => { setDraft(value); setSaved(null); setError(""); };
  useEffect(() => () => photo?.release(), [photo]);

  const save = async (avatarUrl: string) => {
    setBusy(true); setError(""); setSaved(null);
    try {
      const result = await gatheringService.updateAvatar(gatheringId, participant.id, token, avatarUrl, applyToAll);
      onSaved(result.avatarUrl ?? avatarUrl);
      setDraft(null);
      setPhoto(null);
      setSaved(applyToAll ? "all" : "here");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos guardar tu avatar. Probá otra vez.");
    } finally { setBusy(false); }
  };

  const everywhere = <label className="profile-apply-all">
    <input type="checkbox" checked={applyToAll} disabled={busy} onChange={event => setApplyToAll(event.target.checked)} />
    Usarlo en todas mis juntadas
  </label>;

  return <section className="participant-profile-editor" aria-label="Tu perfil en esta juntada">
    <div className="profile-avatar-preview"><ParticipantAvatar name={participant.name} avatarUrl={selected} /><div><h3>Tu perfil en esta juntada</h3><p>{participant.name} · Elegí cómo te ve el grupo.</p></div></div>
    {photo ? <>
      {everywhere}
      <PhotoCropper key={photo.url} photo={photo} isSaving={busy} onUse={url => void save(url)} onCancel={() => { setPhoto(null); setError(""); }} />
    </> : <fieldset className="avatar-picker" disabled={busy}>
      <legend>Elegí tu foto o un ícono</legend>
      <label className="profile-photo-upload"><Camera size={18} aria-hidden="true" />Elegir de mi fototeca
        <input type="file" accept="image/*" onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = "";
          if (!file) return;
          setBusy(true); setError(""); setSaved(null);
          try { setPhoto(await loadPhoto(file)); setDraft(null); }
          catch (caught) { setError(caught instanceof Error ? caught.message : "No pudimos abrir esa imagen."); }
          finally { setBusy(false); }
        }} />
      </label>
      <small>Hasta 12 MB. Vas a poder encuadrarla antes de guardar.</small>
      <div className="avatar-options">
        {[...avatarPresets, "🥳", "🎂", "⚽", "🎮", "🎸", "🌸"].map(emoji => <button key={emoji} type="button" aria-label={`Usar ${emoji} como avatar`} aria-pressed={selected === `emoji:${emoji}`} className={selected === `emoji:${emoji}` ? "selected" : ""} onClick={() => choose(`emoji:${emoji}`)}>{emoji}</button>)}
      </div>
      {googlePhoto ? <button className="text-link" type="button" onClick={() => choose(googlePhoto)}>Usar mi foto de Google</button> : null}
    </fieldset>}
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {saved ? <p className="profile-avatar-saved" role="status"><Check size={16} aria-hidden="true" />{saved === "all" ? "Guardado. Lo ven tus grupos y se usará en tus próximas juntadas." : "Guardado. Lo ve el grupo de esta juntada."}</p> : null}
    {!photo ? <>
      {everywhere}
      <button className="primary-button" type="button" disabled={busy || (draft === null && !applyToAll)} onClick={() => void save(selected)}>{busy ? "Guardando…" : "Guardar avatar"}</button>
    </> : null}
  </section>;
}
