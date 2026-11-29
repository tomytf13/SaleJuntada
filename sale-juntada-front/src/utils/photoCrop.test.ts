import { describe, expect, it } from "vitest";
import { clampView, cropSquare } from "./photoCrop";

const landscape = { width: 4000, height: 3000 };

describe("recorte de la foto de perfil", () => {
  it("sin tocar nada recorta el centro", () => {
    expect(cropSquare(landscape, 240, { zoom: 1, x: 0, y: 0 })).toEqual({ x: 500, y: 0, side: 3000 });
  });

  it("al acercar toma un cuadrado más chico", () => {
    const crop = cropSquare(landscape, 240, { zoom: 2, x: 0, y: 0 });
    expect(crop.side).toBeCloseTo(1500);
    expect(crop.x).toBeCloseTo(1250);
    expect(crop.y).toBeCloseTo(750);
  });

  it("arrastrar hacia la derecha muestra la parte izquierda, sin salirse de la foto", () => {
    expect(cropSquare(landscape, 240, { zoom: 1, x: 9999, y: 9999 })).toEqual({ x: 0, y: 0, side: 3000 });
    const other = cropSquare(landscape, 240, { zoom: 1, x: -9999, y: -9999 });
    expect(other.x + other.side).toBeCloseTo(4000);
  });

  it("limita el zoom", () => {
    expect(clampView(landscape, 240, { zoom: 10, x: 0, y: 0 }).zoom).toBe(3);
    expect(clampView(landscape, 240, { zoom: 0.2, x: 50, y: 0 }).zoom).toBe(1);
  });
});
