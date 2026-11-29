/** Ajuste de una foto dentro de un marco cuadrado: zoom y desplazamiento en px del marco. */
export type CropView = { zoom: number; x: number; y: number };
type Size = { width: number; height: number };

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;

/** Con zoom 1 el lado corto de la foto llena justo el marco. */
export function scaleFor(size: Size, frame: number, zoom: number) {
  return (frame / Math.min(size.width, size.height)) * zoom;
}

/** Limita el desplazamiento para que nunca quede un hueco dentro del marco. */
export function clampView(size: Size, frame: number, view: CropView): CropView {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom));
  const scale = scaleFor(size, frame, zoom);
  const maxX = Math.max(0, (size.width * scale - frame) / 2);
  const maxY = Math.max(0, (size.height * scale - frame) / 2);
  return {
    zoom,
    x: Math.min(maxX, Math.max(-maxX, view.x)) || 0,
    y: Math.min(maxY, Math.max(-maxY, view.y)) || 0,
  };
}

/** Cuadrado de la foto original que se ve dentro del marco. */
export function cropSquare(size: Size, frame: number, view: CropView) {
  const safe = clampView(size, frame, view);
  const scale = scaleFor(size, frame, safe.zoom);
  const side = frame / scale;
  return {
    x: (size.width - side) / 2 - safe.x / scale,
    y: (size.height - side) / 2 - safe.y / scale,
    side,
  };
}
