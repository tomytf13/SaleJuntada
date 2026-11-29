import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ParticipantAuthService } from "../../participants/participant-auth.service";
import { PrismaService } from "../../prisma/prisma.service";
import { SocialLinksDto } from "./social-links.dto";
import { SocialProfileService } from "./social-profile.service";
import { withSocialLinks } from "./with-social-links";

const empty = {
  instagramUsername: "",
  tiktokUsername: "",
  facebookUsername: "",
  whatsappPhone: "",
  showWhatsapp: false,
};
const parse = (input: object) =>
  plainToInstance(SocialLinksDto, { ...empty, ...input });

describe("SocialLinksDto", () => {
  it("normaliza usuarios y permite vaciar todo", async () => {
    const dto = parse({
      instagramUsername: " @Sofi.Test ",
      tiktokUsername: "@Sofi_Baila",
      facebookUsername: "Sofi.Perez",
    });
    expect(dto).toMatchObject({
      instagramUsername: "sofi.test",
      tiktokUsername: "sofi_baila",
      facebookUsername: "sofi.perez",
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(await validate(parse({}))).toHaveLength(0);
  });

  it.each([
    ["+54 381 555-1234", "+5493815551234"],
    ["+54 9 381 555 1234", "+5493815551234"],
    ["+1 (415) 555-2671", "+14155552671"],
    ["+34 612 345 678", "+34612345678"],
    ["+55 11 91234-5678", "+5511912345678"],
    ["+52 55 1234 5678", "+525512345678"],
    ["+598 94 123 456", "+59894123456"],
    ["+81 90-1234-5678", "+819012345678"],
    ["+683 4002", "+6834002"],
  ])("deja %s listo para wa.me", async (input, expected) => {
    const dto = parse({ whatsappPhone: input });
    expect(dto.whatsappPhone).toBe(expected);
    expect(await validate(dto)).toHaveLength(0);
  });

  it.each([
    { instagramUsername: "https://instagram.com/sofi" },
    { tiktokUsername: "tiktok.com/@sofi" },
    { tiktokUsername: "sofi." },
    { facebookUsername: "https://evil.example" },
    { facebookUsername: "sharer.php" },
    { facebookUsername: "....." },
    { facebookUsername: "abc" },
    { whatsappPhone: "3815551234" },
    { whatsappPhone: "https://wa.me/5493815551234" },
    { showWhatsapp: "true" },
    { instagramUsername: null },
  ])("rechaza %o", async (input) => {
    expect((await validate(parse(input))).length).toBeGreaterThan(0);
  });
});

describe("SocialProfileService", () => {
  const prisma = {
    participant: { findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    userSocialProfile: { findUnique: jest.fn(), findMany: jest.fn(), upsert: jest.fn() },
    $transaction: jest.fn(),
  };
  const db = prisma as unknown as PrismaService;
  const service = new SocialProfileService(db, new ParticipantAuthService(db));
  const me = { id: "auth-me", email: "me@example.test" };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.participant.findFirst.mockResolvedValue({
      id: "p", responseToken: "token", authUserId: "auth-me", instagramUsername: "viejo.ig",
    });
    prisma.participant.findMany.mockResolvedValue([{ gatheringId: "g1" }, { gatheringId: "g2" }]);
  });

  it("sin perfil propone el Instagram de la juntada y WhatsApp apagado", async () => {
    prisma.userSocialProfile.findUnique.mockResolvedValue(null);
    await expect(service.get("g", "p", "token", me)).resolves.toEqual({
      instagramUsername: "viejo.ig", tiktokUsername: null, facebookUsername: null,
      whatsappPhone: null, showWhatsapp: false,
    });
  });

  it("guarda en la cuenta, limpia el Instagram anterior y avisa a todos sus grupos", async () => {
    const result = await service.save("g", "p", "token", me, { ...empty, tiktokUsername: "sofi" });
    const data = {
      instagramUsername: null, tiktokUsername: "sofi", facebookUsername: null,
      whatsappPhone: null, showWhatsapp: false,
    };
    expect(prisma.userSocialProfile.upsert).toHaveBeenCalledWith({
      where: { authUserId: "auth-me" }, create: { authUserId: "auth-me", ...data }, update: data,
    });
    expect(prisma.participant.updateMany).toHaveBeenCalledWith({
      where: { authUserId: "auth-me" }, data: { instagramUsername: null },
    });
    expect(result.gatheringIds).toEqual(["g1", "g2"]);
  });

  it("no activa WhatsApp sin número", async () => {
    await expect(service.save("g", "p", "token", me, { ...empty, showWhatsapp: true })).rejects.toThrow("Escribí tu número");
    expect(prisma.userSocialProfile.upsert).not.toHaveBeenCalled();
  });

  it("no deja leer ni escribir con el token o la cuenta de otra persona", async () => {
    await expect(service.get("g", "p", "otro-token", me)).rejects.toThrow(UnauthorizedException);
    await expect(service.get("g", "p", "token", { id: "intruso", email: null })).rejects.toThrow(ForbiddenException);
    await expect(service.save("g", "p", "token", { id: "intruso", email: null }, empty)).rejects.toThrow(ForbiddenException);
    expect(prisma.userSocialProfile.findUnique).not.toHaveBeenCalled();
    expect(prisma.userSocialProfile.upsert).not.toHaveBeenCalled();
  });

  it("muestra el WhatsApp sólo cuando está activado", async () => {
    prisma.participant.findMany.mockResolvedValue([{ id: "p", authUserId: "auth-me" }]);
    const profile = {
      authUserId: "auth-me", instagramUsername: null, tiktokUsername: null,
      facebookUsername: null, whatsappPhone: "+5493815551234",
    };
    prisma.userSocialProfile.findMany.mockResolvedValue([{ ...profile, showWhatsapp: false }]);
    const [hidden] = await withSocialLinks(db, "g", [{ id: "p", instagramUsername: "viejo.ig" }]);
    // El perfil manda: quitar Instagram no deja reaparecer el anterior.
    expect(hidden).toMatchObject({ whatsappPhone: null, instagramUsername: null });
    prisma.userSocialProfile.findMany.mockResolvedValue([{ ...profile, showWhatsapp: true }]);
    const [shown] = await withSocialLinks(db, "g", [{ id: "p" }]);
    expect(shown.whatsappPhone).toBe("+5493815551234");
  });
});
