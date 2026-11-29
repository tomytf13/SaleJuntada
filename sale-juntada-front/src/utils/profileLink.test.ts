import { describe, expect, it } from "vitest";
import { readSocialInput, type LinkNetwork } from "./profileLink";

describe("readSocialInput", () => {
  it.each<[LinkNetwork, string, string | null]>([
    ["instagram", "@sofi.test", "sofi.test"],
    ["instagram", "sofi_test", "sofi_test"],
    ["instagram", " instagram.com/sofi ", "sofi"],
    ["tiktok", "https://m.tiktok.com/@sofi", "sofi"],
    ["facebook", "https://web.facebook.com/sofi.perez/?ref=x", "sofi.perez"],
    ["instagram", "", ""],
    ["instagram", "instagram.com", null],
    ["instagram", "https://evil.example/sofi", null],
    ["instagram", "https://instagram.com.evil.example/sofi", null],
    ["instagram", "https://instagram.com@evil.example/sofi", null],
    ["tiktok", "https://www.tiktok.com/@sofi/video/1", null],
    ["tiktok", "https://www.tiktok.com/sofi", null],
    ["facebook", "https://www.instagram.com/sofi", null],
    ["facebook", "https://www.facebook.com/share/1AbC/", null],
  ])("%s: %s → %s", (network, input, expected) => {
    expect(readSocialInput(network, input)).toBe(expected);
  });
});
