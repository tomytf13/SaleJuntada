import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ParticipantAuthService } from "../../participants/participant-auth.service";
import { PrismaService } from "../../prisma/prisma.service";
import { declinedGuests } from "./declined-guests";
import { COVER_MAX_LENGTH, PersonalizationDto } from "./invitation.dto";
import { InvitationService, MAX_DECLINES } from "./invitation.service";
import { youTubeVideoId } from "./youtube";

describe("youTubeVideoId", () => {
  it.each([
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x",
    "youtube.com/shorts/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
  ])("reconoce %s", (url) => expect(youTubeVideoId(url)).toBe("dQw4w9WgXcQ"));
  it.each([
    "https://evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtu.be@evil.example/dQw4w9WgXcQ",
    "javascript:alert(1)",
    "https://www.youtube.com/@canal",
    "https://www.youtube.com/watch?v=corto",
    "https://youtu.be/dQw4w9WgXcQ%22onload",
  ])("rechaza %s", (url) => expect(youTubeVideoId(url)).toBeNull());
});

describe("PersonalizationDto", () => {
  it("acepta una imagen comprimida o vacío, nunca una URL", async () => {
    const check = (coverImage: string) => validate(plainToInstance(PersonalizationDto, { coverImage }));
    expect(await check("data:image/jpeg;base64,QUJD")).toHaveLength(0);
    const prefix = "data:image/jpeg;base64,";
    expect(await check(prefix + "A".repeat(COVER_MAX_LENGTH - prefix.length))).toHaveLength(0);
    expect((await check(prefix + "A".repeat(COVER_MAX_LENGTH))).length).toBeGreaterThan(0);
    expect(await check("")).toHaveLength(0);
    expect((await check("https://evil.example/pixel.png")).length).toBeGreaterThan(0);
    expect((await check("data:image/svg+xml;base64,QUJD")).length).toBeGreaterThan(0);
  });
});

describe("InvitationService", () => {
  const prisma = {
    participant: { findFirst: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
    gathering: { findUnique: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
    invitationDecline: { findUnique: jest.fn(), count: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  };
  const db = prisma as unknown as PrismaService;
  const service = new InvitationService(db, new ParticipantAuthService(db));
  const me = { id: "auth-me", email: "nico@example.test" };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.participant.findFirst.mockResolvedValue({ id: "p", responseToken: "token", isOrganizer: true });
    prisma.gathering.findUnique.mockResolvedValue({ id: "g", status: "OPEN" });
    prisma.gathering.updateMany.mockResolvedValue({ count: 1 });
  });

  it("guarda sólo el identificador del video y permite quitarlo", async () => {
    await service.personalize("g", "p", "token", { musicUrl: "https://youtu.be/dQw4w9WgXcQ" });
    expect(prisma.gathering.updateMany.mock.calls[0][0].data).toEqual({ musicVideoId: "dQw4w9WgXcQ" });
    await service.personalize("g", "p", "token", { musicUrl: "", coverImage: "" });
    expect(prisma.gathering.updateMany.mock.calls[1][0].data).toEqual({ musicVideoId: null, coverImage: null });
  });

  it("rechaza enlaces ajenos, a quien no organiza y juntadas terminadas", async () => {
    await expect(service.personalize("g", "p", "token", { musicUrl: "https://evil.example/x" })).rejects.toThrow(BadRequestException);
    await expect(service.personalize("g", "p", "otro", { musicUrl: "" })).rejects.toThrow(UnauthorizedException);
    prisma.participant.findFirst.mockResolvedValue({ responseToken: "token", isOrganizer: false });
    await expect(service.personalize("g", "p", "token", { musicUrl: "" })).rejects.toThrow(ForbiddenException);
    expect(prisma.gathering.updateMany).not.toHaveBeenCalled();
    prisma.participant.findFirst.mockResolvedValue({ responseToken: "token", isOrganizer: true });
    prisma.gathering.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.personalize("g", "p", "token", { musicUrl: "" })).rejects.toThrow(ConflictException);
  });

  it("anota que no puede ir sin sumar a la persona al grupo", async () => {
    await expect(service.decline("asado", me, "  Nico  ")).resolves.toEqual({ declined: true, gatheringId: "g" });
    expect(prisma.invitationDecline.upsert.mock.calls[0][0].create).toEqual({ gatheringId: "g", authUserId: "auth-me", name: "Nico" });
  });

  it.each(["CANCELLED", "CLOSED"])("no recibe avisos si está %s", async (status) => {
    prisma.gathering.findUnique.mockResolvedValue({ id: "g", status });
    await expect(service.decline("asado", me, "Nico")).rejects.toThrow(ConflictException);
    expect(prisma.invitationDecline.upsert).not.toHaveBeenCalled();
  });

  it("no acepta el aviso de quien ya se sumó ni más que el tope", async () => {
    prisma.participant.findUnique.mockResolvedValue({ id: "p" });
    await expect(service.decline("asado", me, "Nico")).rejects.toThrow("Ya te sumaste");
    prisma.participant.findUnique.mockResolvedValue(null);
    prisma.invitationDecline.count.mockResolvedValue(MAX_DECLINES);
    await expect(service.decline("asado", me, "Nico")).rejects.toThrow(ConflictException);
    expect(prisma.invitationDecline.upsert).not.toHaveBeenCalled();
  });

  it("deja de mostrar el aviso de quien después se sumó", async () => {
    prisma.participant.findMany.mockResolvedValue([{ authUserId: "a" }]);
    await expect(declinedGuests(db, "g", [{ authUserId: "a", name: "Ana" }, { authUserId: "b", name: "Beto" }])).resolves.toEqual([{ name: "Beto" }]);
  });
});
