import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { MAX_ZOOM, MIN_ZOOM, clampView, scaleFor, type CropView } from "../utils/photoCrop";
import { renderAvatar, renderCover, type LoadedPhoto } from "../utils/gatheringHelpers";

const FRAME = 240;
const STEP = 12;
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};

/** Mover y acercar la foto dentro del círculo antes de guardarla. */
export function PhotoCropper({
  photo,
  isSaving,
  onUse,
  onCancel,
  shape = "circle",
}: {
  photo: LoadedPhoto;
  isSaving: boolean;
  onUse(avatarUrl: string): void;
  onCancel(): void;
  /** Los avatares son redondos; la portada de la juntada, cuadrada. */
  shape?: "circle" | "square";
}) {
  const [view, setView] = useState<CropView>({ zoom: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const move = (dx: number, dy: number) =>
    setView((current) => clampView(photo, FRAME, { ...current, x: current.x + dx, y: current.y + dy }));
  const scale = scaleFor(photo, FRAME, view.zoom);
  const width = photo.width * scale;
  const height = photo.height * scale;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || isSaving) return;
    move(event.clientX - drag.current.x, event.clientY - drag.current.y);
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const release = () => {
    drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = arrows[event.key];
    if (!delta || isSaving) return;
    event.preventDefault();
    move(...delta);
  };

  return (
    <div className="photo-cropper">
      <p id="photo-cropper-help">Mové y acercá la foto dentro del {shape === "square" ? "recuadro" : "círculo"}.</p>
      <div
        className={shape === "square" ? "photo-cropper-frame square" : "photo-cropper-frame"}
        role="group"
        aria-label="Encuadre de la foto. Usá las flechas para moverla."
        aria-describedby="photo-cropper-help"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
      >
        <img
          src={photo.url}
          alt="Vista previa de tu foto"
          draggable={false}
          style={{
            width,
            height,
            left: (FRAME - width) / 2 + view.x,
            top: (FRAME - height) / 2 + view.y,
          }}
        />
      </div>
      <label className="photo-cropper-zoom">
        Acercar
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.05}
          value={view.zoom}
          disabled={isSaving}
          onChange={(event) =>
            setView((current) => clampView(photo, FRAME, { ...current, zoom: Number(event.target.value) }))
          }
        />
      </label>
      <button
        type="button"
        className="primary-button"
        disabled={isSaving}
        onClick={() => onUse((shape === "square" ? renderCover : renderAvatar)(photo, FRAME, view))}
      >
        {isSaving ? "Guardando…" : "Usar esta foto"}
      </button>
      <button type="button" className="text-link" disabled={isSaving} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
