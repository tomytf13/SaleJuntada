import { UnauthorizedException } from "@nestjs/common";
import { validate } from "class-validator";
import { UpdateAvatarDto } from "./dto/update-avatar.dto";
import { GatheringsService } from "./gatherings.service";
import { PrismaService } from "../prisma/prisma.service";
import { ParticipantAuthService } from "../participants/participant-auth.service";
import { RsvpService } from "../rsvp/rsvp.service";

describe("Participant avatar", () => {
  it.each([
    "emoji:🥳",
    "data:image/jpeg;base64,YWJj",
    "https://lh3.googleusercontent.com/photo",
  ])("accepts supported avatars %s", async (avatarUrl) => {
    expect(
      await validate(Object.assign(new UpdateAvatarDto(), { avatarUrl })),
    ).toHaveLength(0);
  });
  it.each([
    "https://tracking.example/photo",
    "data:image/svg+xml;base64,YWJj",
    "data:image/jpeg;base64," + "A".repeat(60000),
    null,
    undefined,
  ])("rejects unsupported avatar", async (avatarUrl) => {
    expect(
      (await validate(Object.assign(new UpdateAvatarDto(), { avatarUrl })))
        .length,
    ).toBeGreaterThan(0);
  });
  it("refuses editing another participant before writing", async () => {
    const update = jest.fn();
    const requireParticipant = jest
      .fn()
      .mockRejectedValue(new UnauthorizedException());
    const service = new GatheringsService(
      { participant: { update } } as unknown as PrismaService,
      { requireParticipant } as unknown as ParticipantAuthService,
      {} as RsvpService,
    );
    await expect(
      service.updateAvatar("g", "other", "wrong-token", {
        avatarUrl: "emoji:🦆",
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(update).not.toHaveBeenCalled();
  });
  it("updates only the authorized avatar and excludes credentials", async () => {
    const update = jest
      .fn()
      .mockResolvedValue({ id: "p", name: "Sofi", avatarUrl: "emoji:🥳" });
    const requireParticipant = jest.fn().mockResolvedValue({ id: "p" });
    const service = new GatheringsService(
      { participant: { update } } as unknown as PrismaService,
      { requireParticipant } as unknown as ParticipantAuthService,
      {} as RsvpService,
    );
    await service.updateAvatar("g", "p", "my-token", { avatarUrl: "emoji:🥳" });
    expect(requireParticipant).toHaveBeenCalledWith("g", "p", "my-token");
    expect(update).toHaveBeenCalledWith({
      where: { id: "p" },
      data: { avatarUrl: "emoji:🥳" },
      select: { id: true, name: true, avatarUrl: true },
    });
  });
});

describe("foto de la cuenta para todas las juntadas", () => {
  const photo = "data:image/jpeg;base64,YWJj";
  function setup(authUserId: string | null = "account-1") {
    const tx = {
      userAvatar: { upsert: jest.fn() },
      participant: {
        updateMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([{ gatheringId: "g" }, { gatheringId: "otra" }]),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "p", name: "Sofi", avatarUrl: photo }),
      },
    };
    const prisma = {
      participant: { update: jest.fn() },
      $transaction: jest.fn((write) => write(tx)),
    };
    const service = new GatheringsService(
      prisma as unknown as PrismaService,
      { requireParticipant: jest.fn().mockResolvedValue({ id: "p", authUserId }) } as unknown as ParticipantAuthService,
      {} as RsvpService,
    );
    return { tx, prisma, service };
  }
  const identity = { id: "account-1" } as never;

  it("guarda en la cuenta, actualiza sus participaciones y avisa a cada juntada", async () => {
    const { tx, service } = setup();

    await expect(service.updateAvatar("g", "p", "my-token", { avatarUrl: photo, applyToAll: true }, identity))
      .resolves.toEqual({ id: "p", name: "Sofi", avatarUrl: photo, gatheringIds: ["g", "otra"] });
    expect(tx.userAvatar.upsert).toHaveBeenCalledWith({
      where: { authUserId: "account-1" },
      create: { authUserId: "account-1", avatarUrl: photo },
      update: { avatarUrl: photo },
    });
    expect(tx.participant.updateMany).toHaveBeenCalledWith({ where: { authUserId: "account-1" }, data: { avatarUrl: photo } });
  });

  it.each([
    ["otra cuenta", "account-1", { id: "intruso" }],
    ["sin identidad", "account-1", undefined],
    ["un acceso sin cuenta", null, { id: "account-1" }],
  ])("rechaza %s sin escribir nada", async (_, owner, who) => {
    const { tx, prisma, service } = setup(owner);

    await expect(service.updateAvatar("g", "p", "my-token", { avatarUrl: photo, applyToAll: true }, who as never))
      .rejects.toThrow("no pertenece a tu cuenta");
    expect(tx.userAvatar.upsert).not.toHaveBeenCalled();
    expect(tx.participant.updateMany).not.toHaveBeenCalled();
    expect(prisma.participant.update).not.toHaveBeenCalled();
  });

  it("sin applyToAll cambia sólo esta juntada y no toca la cuenta", async () => {
    const { tx, prisma, service } = setup();
    prisma.participant.update.mockResolvedValue({ id: "p", name: "Sofi", avatarUrl: photo });

    await expect(service.updateAvatar("g", "p", "my-token", { avatarUrl: photo, applyToAll: false }, identity))
      .resolves.toMatchObject({ gatheringIds: ["g"] });
    expect(tx.userAvatar.upsert).not.toHaveBeenCalled();
  });

  it("valida applyToAll como booleano", async () => {
    const dto = Object.assign(new UpdateAvatarDto(), { avatarUrl: photo, applyToAll: "si" });
    expect((await validate(dto)).length).toBeGreaterThan(0);
  });
});
