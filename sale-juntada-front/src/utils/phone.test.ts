import { describe, expect, it } from "vitest";
import { normalizeContactPhone, normalizeWhatsappPhone, phoneCountries, readInternationalPhone } from "./phone";

describe("teléfono por país", () => {
  it("combina el número argentino con su prefijo", () => {
    expect(normalizeContactPhone("9 381 123 4567", "AR")).toBe("+5493811234567");
  });
  it("normaliza un celular escrito en formato local argentino", () => {
    expect(normalizeContactPhone("0381 15 123 4567", "AR")).toBe("+5493811234567");
  });
  it("usa el prefijo del país seleccionado", () => {
    expect(normalizeContactPhone("612 345 678", "ES")).toBe("+34612345678");
  });
  it("admite pegar el número internacional sin duplicar el prefijo", () => {
    expect(normalizeContactPhone("+54 (9) 381-123-4567", "AR")).toBe("+5493811234567");
  });
  it("rechaza un prefijo distinto y números incompletos", () => {
    expect(() => normalizeContactPhone("+34612345678", "AR")).toThrow(/país elegido/);
    expect(() => normalizeContactPhone("123", "AR")).toThrow(/código de área/);
  });
  it("no guarda un prefijo solo cuando el teléfono es opcional", () => {
    expect(normalizeContactPhone("", "AR")).toBeUndefined();
  });
  it("distingue países que comparten prefijo", () => {
    expect(phoneCountries.find((item) => item.country === "US")).toMatchObject({ flag: "🇺🇸", prefix: "+1" });
    expect(phoneCountries.find((item) => item.country === "CA")).toMatchObject({ flag: "🇨🇦", prefix: "+1" });
  });
});

describe("WhatsApp de cualquier país", () => {
  it.each([
    ["612 345 678", "ES", "+34612345678"],
    ["(415) 555-2671", "US", "+14155552671"],
    ["11 91234-5678", "BR", "+5511912345678"],
    ["094 123 456", "UY", "+59894123456"],
    ["0381 15 123 4567", "AR", "+5493811234567"],
  ])("completa %s con el prefijo de %s", (input, country, expected) => {
    expect(normalizeWhatsappPhone(input, country)).toBe(expected);
  });
  it.each(["+819012345678", "+525512345678", "+6834002"])("acepta %s sin elegir país", (value) => {
    expect(normalizeWhatsappPhone(value, "")).toBe(value);
  });
  it("respeta el número con + aunque haya otro país elegido", () => {
    expect(normalizeWhatsappPhone("+34 612 345 678", "AR")).toBe("+34612345678");
  });
  it("no supone ningún país para un número local", () => {
    expect(() => normalizeWhatsappPhone("612 345 678", "")).toThrow(/Elegí el país/);
    expect(() => normalizeWhatsappPhone("123", "ES")).toThrow(/código de área/);
  });
  it("reconoce el país de un número guardado", () => {
    expect(readInternationalPhone("+34612345678")).toEqual({ country: "ES", nationalNumber: "612345678" });
    expect(readInternationalPhone("612345678")).toBeUndefined();
  });
});
