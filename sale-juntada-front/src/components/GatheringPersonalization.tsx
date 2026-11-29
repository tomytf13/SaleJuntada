import { useEffect, useId, useState, type FormEvent } from "react";
import { ImagePlus, Music2 } from "lucide-react";
import { invitationService, type Personalization } from "../services/invitationService";
import type { Gathering } from "../services/gatheringService";
import { loadPhoto, type LoadedPhoto } from "../utils/gatheringHelpers";
import { youTubeVideoId } from "../utils/youtube";
import { PhotoCropper } from "./PhotoCropper";
import "./ParticipantProfileEditor.css";
import "./Invitation.css";

function VideoPreview({ videoId }: { videoId: string }) {
  return (
    <iframe
      className="personalization-video"
      title="Vista previa del video de YouTube"
      src={`https://www.youtube-nocookie.com/embed/${videoId}?playsinline=1&rel=0`}
      allow="encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

/** Portada y música de la juntada. Sólo para quien organiza. */
export function GatheringPersonalization({ gathering, participantId, token, onSaved }: {
  gathering: Gathering; participantId: string; token: string;
  onSaved(result: Personalization): void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  useEffect(() => () => photo?.release(), [photo]);
  const typed = link.trim() ? youTubeVideoId(link) : null;

  async function save(input: { coverImage?: string; musicUrl?: string }, message: string) {
    setBusy(true); setError(""); setDone("");
    try {
      onSaved(await invitationService.personalize(gathering.id, participantId, token, input));
      setDone(message);
      if (input.coverImage !== undefined) setPhoto(null);
      if (input.musicUrl !== undefined) setLink("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos guardar los cambios.");
    } finally { setBusy(false); }
  }

  const submitMusic = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (typed) void save({ musicUrl: link.trim() }, "Música guardada.");
  };

  return (
    <section className="personalization">
      <button type="button" className="personalization-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <ImagePlus size={20} aria-hidden="true" />
        <span><strong>Portada y música</strong><small>Personalizá tu invitación</small></span>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open ? (
        <div id={id} className="personalization-body">
          <div className="personalization-block">
            <h3>Portada</h3>
            {photo ? (
              <PhotoCropper key={photo.url} photo={photo} shape="square" isSaving={busy} onUse={(url) => void save({ coverImage: url }, "Portada guardada.")} onCancel={() => setPhoto(null)} />
            ) : (
              <>
                <p>Aparece junto al nombre. La ve cualquiera que tenga el enlace de invitación.</p>
                {gathering.coverImage ? <img className="personalization-cover" src={gathering.coverImage} alt="Portada actual" /> : null}
                <label className="profile-photo-upload"><ImagePlus size={18} aria-hidden="true" />{gathering.coverImage ? "Cambiar imagen" : "Elegir imagen"}
                  <input type="file" accept="image/*" disabled={busy} onChange={async (event) => {
                    const file = event.target.files?.[0]; event.target.value = "";
                    if (!file) return;
                    setError(""); setDone("");
                    try { setPhoto(await loadPhoto(file)); }
                    catch (caught) { setError(caught instanceof Error ? caught.message : "No pudimos abrir esa imagen."); }
                  }} />
                </label>
                {gathering.coverImage ? <button type="button" className="text-link" disabled={busy} onClick={() => void save({ coverImage: "" }, "Quitaste la portada.")}>Quitar portada</button> : null}
              </>
            )}
          </div>
          <form className="personalization-block" onSubmit={submitMusic} noValidate>
            <h3><Music2 size={18} aria-hidden="true" /> Música</h3>
            <p>El video se ve en la invitación y lo puede escuchar cualquiera que tenga el enlace.</p>
            {gathering.musicVideoId && !link.trim() ? <VideoPreview videoId={gathering.musicVideoId} /> : null}
            <label htmlFor={`${id}-link`}>Enlace de YouTube</label>
            <input id={`${id}-link`} type="url" inputMode="url" value={link} maxLength={300} placeholder="https://youtu.be/…" autoCapitalize="none" spellCheck={false} disabled={busy} onChange={(event) => { setLink(event.target.value); setDone(""); }} />
            {link.trim() && !typed ? <p role="alert" className="form-error">Ese enlace no es de un video de YouTube. Copialo desde “Compartir” en YouTube.</p> : null}
            {typed ? <><VideoPreview videoId={typed} /><button type="submit" className="primary-button" disabled={busy}>{busy ? "Guardando…" : "Guardar música"}</button></> : null}
            {gathering.musicVideoId && !link.trim() ? <button type="button" className="text-link" disabled={busy} onClick={() => void save({ musicUrl: "" }, "Quitaste la música.")}>Quitar música</button> : null}
          </form>
          {error ? <p role="alert" className="form-error">{error}</p> : null}
          {done ? <p role="status">{done}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
