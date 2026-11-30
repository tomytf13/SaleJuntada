import { afterEach, describe, expect, it, vi } from "vitest";
import { COVER_DATA_LIMIT, renderCover, type LoadedPhoto } from "./gatheringHelpers";

const photo = (side: number) => ({ image: {} as HTMLImageElement, url: "", width: side, height: side, release: () => {} }) as LoadedPhoto;
const view = { zoom: 1, x: 0, y: 0 };

/** Un canvas falso cuyo peso crece con el tamaño y la calidad. */
function fakeCanvas(weight: number) {
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toDataURL: (_: string, quality: number) => "x".repeat(Math.round(canvas.width * canvas.height * quality * weight)) };
  vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLCanvasElement);
  return canvas;
}
afterEach(() => vi.restoreAllMocks());

describe("renderCover", () => {
  it("guarda la portada en 640 px cuando entra", () => {
    const canvas = fakeCanvas(0.2);
    expect(renderCover(photo(2000), 240, view).length).toBeLessThanOrEqual(COVER_DATA_LIMIT);
    expect(canvas.width).toBe(640);
  });
  it("reduce lo necesario una foto muy pesada", () => {
    const canvas = fakeCanvas(0.6);
    expect(renderCover(photo(2000), 240, view).length).toBeLessThanOrEqual(COVER_DATA_LIMIT);
    expect(canvas.width).toBeLessThan(640);
  });
  it("no agranda una foto chica", () => {
    const canvas = fakeCanvas(0.2);
    renderCover(photo(300), 240, view);
    expect(canvas.width).toBe(300);
  });
});
