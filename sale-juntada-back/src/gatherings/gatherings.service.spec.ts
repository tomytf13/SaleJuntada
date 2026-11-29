import { Prisma } from "@prisma/client";
import { ParticipantAuthService } from "../participants/participant-auth.service";
import { RsvpService } from "../rsvp/rsvp.service";
import { PrismaService } from "../prisma/prisma.service";
import { GatheringsService, MAX_PARTICIPANTS } from "./gatherings.service";

/**
 * Arma el servicio con un `ParticipantAuthService` real sobre el mismo
 * mock de Prisma. Usar el servicio de verdad —y no un doble permisivo—
 * hace que estos tests sigan ejercitando la autorización: si alguien
 * aflojara la comparación de tokens, fallarían acá.
 */
function buildService(prisma: PrismaService) {
  // Los dobles de escritura participan del mismo límite transaccional que producción.
  const addServiceLock = (tx: Prisma.TransactionClient) => {
    tx.$queryRaw ??= jest
      .fn()
      .mockResolvedValue([{ status: "CONFIRMED", disabledServices: [] }]);
    return tx;
  };
  const previousTransaction = (
    prisma.$transaction as jest.Mock | undefined
  )?.getMockImplementation();
  prisma.$transaction = jest.fn(
    (callback: (tx: Prisma.TransactionClient) => unknown) =>
      previousTransaction
        ? previousTransaction((tx: Prisma.TransactionClient) =>
            callback(addServiceLock(tx)),
          )
        : callback(addServiceLock(prisma)),
  ) as unknown as PrismaService["$transaction"];

  return new GatheringsService(
    prisma,
    new ParticipantAuthService(prisma),
    new RsvpService(prisma, new ParticipantAuthService(prisma)),
  );
}

describe("GatheringsService expense settlement", () => {
  it("incluye acompañantes, acredita la seña de quien faltó y espera sólo a quienes dividen", async () => {
    const participants = ["a", "b", "c", "d"].map((id, index) => ({
      id,
      name: id,
      rsvpStatus: index === 3 ? "NOT_GOING" : "GOING",
      plusOnes: index === 0 ? 1 : 0,
      expensesReadyAt: index === 3 ? null : new Date(),
    }));
    const gathering = {
      status: "CONFIRMED",
      participants,
      expenseShares: null as Record<string, number> | null,
      expenses: [{ paidByParticipantId: "d", amountCents: 10001 }],
      transferConfirmations: [],
      expenseRound: 1,
    };
    const service = buildService({
      gathering: { findUnique: jest.fn().mockResolvedValue(gathering) },
    } as unknown as PrismaService);
    const preview = await service.getExpenseSettlement("g");
    expect(preview.shares).toEqual({ a: 2, b: 1, c: 1, d: 0 });
    expect(preview.allReady).toBe(false);
    gathering.expenseShares = preview.shares;
    participants[0].plusOnes = 0;
    const closed = await service.getExpenseSettlement("g");
    expect(closed.allReady).toBe(true);
    expect(closed.balances.map((p) => p.owedCents)).toEqual([
      5001, 2500, 2500, 0,
    ]);
    expect(closed.transfers.every((t) => t.toParticipantId === "d")).toBe(true);
    expect(closed.transfers.reduce((sum, t) => sum + t.amountCents, 0)).toBe(
      10001,
    );
  });

  it("divide en partes iguales y genera transferencias directas", async () => {
    const participants = [
      {
        id: "a",
        name: "Ana",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
      {
        id: "b",
        name: "Beto",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
      {
        id: "c",
        name: "Carla",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
    ];
    const expenses = [
      {
        id: "expense-a",
        paidByParticipantId: "a",
        amountCents: 12_000,
        paidBy: { id: "a", name: "Ana" },
      },
      {
        id: "expense-b",
        paidByParticipantId: "b",
        amountCents: 6_000,
        paidBy: { id: "b", name: "Beto" },
      },
    ];
    const prisma = {
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          participants,
          expenses,
          expenseRound: 1,
          transferConfirmations: [],
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.getExpenseSettlement("gathering");

    expect(result.totalCents).toBe(18_000);
    expect(result.averageCents).toBe(6_000);
    expect(result.transfers).toEqual([
      {
        id: "c:a:6000",
        fromParticipantId: "c",
        fromName: "Carla",
        toParticipantId: "a",
        toName: "Ana",
        amountCents: 6_000,
        settled: false,
      },
    ]);
  });

  it("reparte los centavos sin perder ni crear dinero", async () => {
    const participants = [
      {
        id: "a",
        name: "Ana",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
      {
        id: "b",
        name: "Beto",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
      {
        id: "c",
        name: "Carla",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
    ];
    const expenses = [
      {
        id: "expense-a",
        paidByParticipantId: "a",
        amountCents: 100,
        paidBy: { id: "a", name: "Ana" },
      },
    ];
    const prisma = {
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          participants,
          expenses,
          expenseRound: 1,
          transferConfirmations: [],
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.getExpenseSettlement("gathering");

    expect(result.balances.reduce((sum, item) => sum + item.owedCents, 0)).toBe(
      100,
    );
    expect(
      result.transfers.reduce((sum, item) => sum + item.amountCents, 0),
    ).toBe(66);
  });

  it("calcula solo el ajuste cuando ya hubo una transferencia", async () => {
    const participants = [
      {
        id: "a",
        name: "Ana",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
      {
        id: "b",
        name: "Beto",
        createdAt: new Date(),
        expensesReadyAt: null,
        availabilities: [],
      },
    ];
    const expenses = [
      {
        id: "expense-a",
        paidByParticipantId: "a",
        amountCents: 10_000,
        paidBy: { id: "a", name: "Ana" },
      },
      {
        id: "expense-b",
        paidByParticipantId: "b",
        amountCents: 2_000,
        paidBy: { id: "b", name: "Beto" },
      },
    ];
    const prisma = {
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          participants,
          expenses,
          expenseRound: 2,
          transferConfirmations: [
            {
              id: "paid-1",
              fromParticipantId: "b",
              toParticipantId: "a",
              amountCents: 5_000,
              confirmedAt: new Date(),
            },
          ],
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.getExpenseSettlement("gathering");

    expect(result.expenseRound).toBe(2);
    expect(result.completedTransfers).toHaveLength(1);
    expect(result.transfers).toEqual([
      {
        id: "a:b:1000",
        fromParticipantId: "a",
        fromName: "Ana",
        toParticipantId: "b",
        toName: "Beto",
        amountCents: 1_000,
        settled: false,
      },
    ]);
  });
});

describe("GatheringsService dietary profile", () => {
  it("guarda preferencias sólo para el participante dueño del token", async () => {
    const participant = {
      findFirst: jest.fn().mockResolvedValue({
        id: "guest",
        gatheringId: "gathering",
        responseToken: "token",
      }),
      update: jest.fn().mockResolvedValue({
        id: "guest",
        name: "Mica",
        dietaryPreferences: ["CELIAC"],
        mealArrangement: "GROUP_MENU",
      }),
    };
    const service = buildService({
      participant,
    } as unknown as PrismaService);

    const result = await service.updateDietaryProfile(
      "gathering",
      "guest",
      "token",
      { dietaryPreferences: ["CELIAC"], mealArrangement: "GROUP_MENU" },
    );

    expect(participant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "guest" },
        data: {
          dietaryPreferences: ["CELIAC"],
          mealArrangement: "GROUP_MENU",
        },
      }),
    );
    expect(result.mealArrangement).toBe("GROUP_MENU");
  });

  it("rechaza una necesidad sin indicar cómo se resolverá", async () => {
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          responseToken: "token",
        }),
      },
    } as unknown as PrismaService;

    await expect(
      buildService(prisma).updateDietaryProfile("gathering", "guest", "token", {
        dietaryPreferences: ["VEGAN"],
      }),
    ).rejects.toThrow("Elegí si vas a gestionar tu comida");
  });
});

describe("GatheringsService purchase plan", () => {
  it("calcula sugerencias según la cantidad actual de participantes", async () => {
    const prisma = {
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          _count: { participants: 10 },
          purchasePlan: null,
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.getPurchasePlan("gathering");

    expect(result.persisted).toBe(false);
    expect(result.participantCount).toBe(10);
    expect(result.items.find((item) => item.key === "meat")?.quantity).toBe(1);
    expect(result.items.find((item) => item.key === "snacks")?.label).toBe(
      "Snacks",
    );
  });

  it("impide que una persona invitada edite la compra", async () => {
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          responseToken: "token",
          isOrganizer: false,
          gathering: { _count: { participants: 6 } },
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    await expect(
      service.updatePurchasePlan("gathering", "guest", "token", {
        includeAlcohol: false,
        ageConfirmed: false,
        items: [],
      }),
    ).rejects.toThrow("Sólo quien organiza puede editar la compra");
  });

  it("guarda el catálogo validado y la confirmación de adulto", async () => {
    const savedAt = new Date();
    const purchaseItem = { upsert: jest.fn().mockResolvedValue({}) };
    const purchasePlan = {
      upsert: jest.fn().mockResolvedValue({ id: "plan" }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        id: "plan",
        includeAlcohol: true,
        ageConfirmed: true,
        participantBaseline: 6,
        updatedAt: savedAt,
        items: [
          {
            key: "meat",
            label: "Carne",
            unit: "kg",
            quantity: 4,
            category: "FOOD",
            position: 0,
          },
        ],
      }),
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "organizer",
          responseToken: "token",
          isOrganizer: true,
          gathering: { _count: { participants: 6 } },
        }),
      },
      $transaction: jest.fn((callback) =>
        callback({ purchasePlan, purchaseItem }),
      ),
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.updatePurchasePlan(
      "gathering",
      "organizer",
      "token",
      {
        includeAlcohol: true,
        ageConfirmed: true,
        items: [{ key: "meat", quantity: 4 }],
      },
    );

    expect(purchaseItem.upsert).toHaveBeenCalledTimes(9);
    expect(purchasePlan.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ ageConfirmed: true }),
      }),
    );
    expect(result.items.find((item) => item.key === "meat")?.quantity).toBe(4);
  });

  it("asigna un producto libre al participante autenticado", async () => {
    const assignedAt = new Date();
    const purchaseItem = {
      upsert: jest.fn().mockResolvedValue({
        id: "item",
        quantity: 3,
        assignedParticipantId: null,
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn(),
    };
    const purchasePlan = {
      upsert: jest.fn().mockResolvedValue({
        id: "plan",
        includeAlcohol: false,
        ageConfirmed: false,
      }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        id: "plan",
        includeAlcohol: false,
        ageConfirmed: false,
        participantBaseline: 6,
        updatedAt: assignedAt,
        items: [
          {
            key: "meat",
            label: "Carne",
            unit: "kg",
            quantity: 3,
            category: "FOOD",
            position: 0,
            assignedParticipantId: "guest",
            assignedAt,
            isReady: false,
            assignee: { id: "guest", name: "Mica", avatarUrl: null },
          },
        ],
      }),
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          name: "Mica",
          responseToken: "token",
          isOrganizer: false,
          gathering: { _count: { participants: 6 } },
        }),
      },
      $transaction: jest.fn((callback) =>
        callback({ purchasePlan, purchaseItem }),
      ),
    } as unknown as PrismaService;

    const result = await buildService(prisma).updatePurchaseResponsibility(
      "gathering",
      "guest",
      "token",
      "meat",
      {
        action: "claim",
      },
    );

    expect(purchaseItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "item", assignedParticipantId: null },
        data: expect.objectContaining({ assignedParticipantId: "guest" }),
      }),
    );
    expect(
      result.plan.items.find((item) => item.key === "meat")?.assignedTo,
    ).toEqual({ id: "guest", name: "Mica", avatarUrl: null });
  });

  it("resuelve la carrera cuando otra persona eligió el mismo producto", async () => {
    const purchaseItem = {
      upsert: jest.fn().mockResolvedValue({
        id: "item",
        quantity: 3,
        assignedParticipantId: null,
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        assignedParticipantId: "other",
      }),
    };
    const purchasePlan = {
      upsert: jest.fn().mockResolvedValue({
        id: "plan",
        includeAlcohol: false,
        ageConfirmed: false,
      }),
      findUniqueOrThrow: jest.fn(),
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          name: "Mica",
          responseToken: "token",
          isOrganizer: false,
          gathering: { _count: { participants: 6 } },
        }),
      },
      $transaction: jest.fn((callback) =>
        callback({ purchasePlan, purchaseItem }),
      ),
    } as unknown as PrismaService;

    await expect(
      buildService(prisma).updatePurchaseResponsibility(
        "gathering",
        "guest",
        "token",
        "meat",
        { action: "claim" },
      ),
    ).rejects.toThrow("Otra persona acaba de elegir este producto");
  });

  it("guarda un aporte específico sin bloquear la categoría", async () => {
    const transaction = {
      purchasePlan: {
        upsert: jest.fn().mockResolvedValue({
          id: "plan",
          includeAlcohol: false,
          ageConfirmed: false,
        }),
      },
      purchaseItem: {
        upsert: jest.fn().mockResolvedValue({ id: "item" }),
      },
      purchaseContribution: { upsert: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          name: "Mica",
          responseToken: "token",
          isOrganizer: false,
          gathering: { _count: { participants: 6 } },
        }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = buildService(prisma);
    jest.spyOn(service, "getPurchasePlan").mockResolvedValue({} as never);

    await service.upsertPurchaseContribution(
      "gathering",
      "guest",
      "token",
      "soda",
      {
        description: "  Coca-Cola sin azúcar  ",
        quantity: 2,
        unit: " botellas ",
        note: "  bien frías ",
      },
    );

    expect(transaction.purchaseContribution.upsert).toHaveBeenCalledWith({
      where: {
        purchaseItemId_participantId: {
          purchaseItemId: "item",
          participantId: "guest",
        },
      },
      create: expect.objectContaining({
        description: "Coca-Cola sin azúcar",
        quantity: 2,
        unit: "botellas",
        note: "bien frías",
      }),
      update: expect.objectContaining({
        description: "Coca-Cola sin azúcar",
        isReady: false,
      }),
    });
  });

  it("usa el nombre y la presentación canónicos del catálogo", async () => {
    const transaction = {
      purchasePlan: {
        upsert: jest.fn().mockResolvedValue({
          id: "plan",
          includeAlcohol: false,
          ageConfirmed: false,
        }),
      },
      purchaseItem: { upsert: jest.fn().mockResolvedValue({ id: "item" }) },
      purchaseContribution: { upsert: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          name: "Mica",
          responseToken: "token",
          isOrganizer: false,
          gathering: { _count: { participants: 6 } },
        }),
      },
      catalogProduct: {
        findFirst: jest.fn().mockResolvedValue({
          id: "catalog-soda-cola",
          name: "Gaseosa cola",
        }),
      },
      catalogPresentation: {
        findFirst: jest.fn().mockResolvedValue({
          id: "presentation-soda-cola-2250ml",
          productId: "catalog-soda-cola",
          unit: "botellas de 2,25 L",
        }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = buildService(prisma);
    jest.spyOn(service, "getPurchasePlan").mockResolvedValue({} as never);

    await service.upsertPurchaseContribution(
      "gathering",
      "guest",
      "token",
      "soda",
      {
        catalogProductId: "catalog-soda-cola",
        catalogPresentationId: "presentation-soda-cola-2250ml",
        description: "nombre manipulado",
        quantity: 2,
        unit: "unidad manipulada",
      },
    );

    expect(transaction.purchaseContribution.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          catalogProductId: "catalog-soda-cola",
          catalogPresentationId: "presentation-soda-cola-2250ml",
          description: "Gaseosa cola",
          unit: "botellas de 2,25 L",
        }),
      }),
    );
  });

  it("rechaza un producto de otra categoría", async () => {
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "guest",
          name: "Mica",
          responseToken: "token",
          isOrganizer: false,
          gathering: { _count: { participants: 6 } },
        }),
      },
      catalogProduct: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    await expect(
      buildService(prisma).upsertPurchaseContribution(
        "gathering",
        "guest",
        "token",
        "snacks",
        {
          catalogProductId: "catalog-alcohol-beer",
          catalogPresentationId: "presentation-alcohol-beer-can",
          quantity: 1,
        },
      ),
    ).rejects.toThrow("Ese producto no pertenece a esta categoría");
  });
});

describe("GatheringsService authenticated history", () => {
  const input = {
    title: "Asado del sábado",
    organizerName: "Tomy",
    windowStart: "2026-09-05T19:00:00.000Z",
    windowEnd: "2026-09-07T02:00:00.000Z",
    durationMinutes: 180,
    dailyStartMinutes: 1140,
    dailyEndMinutes: 1560,
    slotStepMinutes: 60,
  };

  it("vincula al organizador cuando crea con una sesión válida", async () => {
    const created = { id: "new", participants: [] };
    const transaction = {
      gathering: { create: jest.fn().mockResolvedValue(created) },
      purchasePlan: { create: jest.fn() },
      userPaymentProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      userAvatar: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;

    const result = await buildService(prisma).create(input, {
      id: "auth-user",
      email: "tomy@example.com",
    });

    expect(result).toBe(created);
    expect(transaction.gathering.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          participants: {
            create: expect.objectContaining({
              authUserId: "auth-user",
              contact: "tomy@example.com",
              isOrganizer: true,
            }),
          },
        }),
      }),
    );
  });

  it("duplica cantidades pero reinicia personas, responsables y alcohol", async () => {
    const created = { id: "copy", participants: [] };
    const transaction = {
      gathering: {
        findFirst: jest.fn().mockResolvedValue({
          description: "Una descripción",
          purchasePlan: {
            participantBaseline: 8,
            items: [
              {
                key: "soda",
                label: "Gaseosas",
                unit: "botellas",
                quantity: 4,
                category: "DRINKS",
                position: 0,
              },
            ],
          },
        }),
        create: jest.fn().mockResolvedValue(created),
      },
      purchasePlan: { create: jest.fn().mockResolvedValue({}) },
      userPaymentProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      userAvatar: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;

    await buildService(prisma).create(
      { ...input, templateGatheringId: "old" },
      { id: "auth-user", email: "tomy@example.com" },
    );

    expect(transaction.gathering.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "old",
          participants: {
            some: { authUserId: "auth-user", isOrganizer: true },
          },
        }),
      }),
    );
    expect(transaction.purchasePlan.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        gatheringId: "copy",
        includeAlcohol: false,
        ageConfirmed: false,
        items: {
          create: [expect.objectContaining({ key: "soda", quantity: 4 })],
        },
      }),
    });
  });
});

describe("GatheringsService payment aliases", () => {
  it("normaliza y sincroniza el alias de un usuario autenticado", async () => {
    const transaction = {
      userPaymentProfile: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      participant: {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        update: jest.fn(),
      },
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "participant",
          name: "Tomy",
          authUserId: "auth-user",
          responseToken: "token",
        }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;

    const result = await buildService(prisma).updatePaymentAlias(
      "gathering",
      "participant",
      "token",
      { paymentAlias: "  MATE.Asado-26  " },
      { id: "auth-user", email: "tomy@example.com" },
    );

    expect(result.paymentAlias).toBe("mate.asado-26");
    expect(transaction.userPaymentProfile.upsert).toHaveBeenCalledWith({
      where: { authUserId: "auth-user" },
      create: { authUserId: "auth-user", paymentAlias: "mate.asado-26" },
      update: { paymentAlias: "mate.asado-26" },
    });
    expect(transaction.participant.updateMany).toHaveBeenCalledWith({
      where: { authUserId: "auth-user" },
      data: { paymentAlias: "mate.asado-26" },
    });
  });

  it.each([
    ["a quien debe pagar", "payer"],
    ["a quien cobra", "recipient"],
    ["a quien no tiene ninguna transferencia", "bystander"],
  ])("entrega %s el alias de quienes cobran y de nadie más", async (_, viewer) => {
    const participants = [
      {
        id: "payer",
        name: "Ana",
        createdAt: new Date("2026-08-01"),
        expensesReadyAt: new Date(),
      },
      {
        id: "recipient",
        name: "Beto",
        createdAt: new Date("2026-08-02"),
        expensesReadyAt: new Date(),
      },
      {
        id: "bystander",
        name: "Caro",
        createdAt: new Date("2026-08-03"),
        expensesReadyAt: new Date(),
      },
    ];
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: viewer,
          paymentAlias: null,
          responseToken: "token",
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "recipient",
            name: "Beto",
            paymentAlias: "beto.asado",
          },
        ]),
      },
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          participants,
          expenseShares: { payer: 1, recipient: 1, bystander: 0 },
          expenses: [
            {
              id: "expense",
              paidByParticipantId: "recipient",
              amountCents: 10_000,
              paidBy: { id: "recipient", name: "Beto" },
            },
          ],
          expenseRound: 1,
          transferConfirmations: [],
        }),
      },
    } as unknown as PrismaService;

    const result = await buildService(prisma).getPaymentDetails(
      "gathering",
      viewer,
      "token",
    );

    expect(result.recipients).toEqual([
      {
        participantId: "recipient",
        name: "Beto",
        paymentAlias: "beto.asado",
      },
    ]);
    expect(prisma.participant.findMany).toHaveBeenCalledWith({
      where: { gatheringId: "gathering", id: { in: ["recipient"] } },
      select: { id: true, name: true, paymentAlias: true },
    });
  });
});

describe("GatheringsService lifecycle", () => {
  const gathering = {
    id: "gathering",
    slug: "asado-demo",
    title: "Asado demo",
    status: "OPEN",
    locationHint: "Yerba Buena",
    locationLatitude: null,
    locationLongitude: null,
    windowStart: new Date("2026-08-20T22:00:00.000Z"),
    windowEnd: new Date("2026-08-23T05:00:00.000Z"),
    durationMinutes: 180,
    dailyStartMinutes: 1140,
    dailyEndMinutes: 1560,
    slotStepMinutes: 60,
  };

  it("persiste la fecha elegida sólo para el organizador", async () => {
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "organizer",
          isOrganizer: true,
          responseToken: "secret",
          gathering,
        }),
        // Confirmar la fecha también resetea el RSVP del grupo.
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      gathering: {
        update: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn().mockResolvedValue({
          ...gathering,
          status: "CONFIRMED",
          finalizedStart: new Date("2026-08-21T00:00:00.000Z"),
          finalizedEnd: new Date("2026-08-21T03:00:00.000Z"),
          participants: [],
        }),
      },
      $transaction: jest.fn((callback: (tx: unknown) => Promise<unknown>) =>
        callback(prisma),
      ),
    } as unknown as PrismaService;

    const result = await buildService(prisma).finalizeGathering(
      "gathering",
      "organizer",
      "secret",
      {
        startsAt: "2026-08-21T00:00:00.000Z",
        endsAt: "2026-08-21T03:00:00.000Z",
        location: "Yerba Buena",
      },
    );

    expect(result.status).toBe("CONFIRMED");
    expect(prisma.gathering.update).toHaveBeenCalledWith({
      where: { id: "gathering", status: { not: "CLOSED" } },
      data: expect.objectContaining({
        status: "CONFIRMED",
        finalizedLocation: "Yerba Buena",
      }),
    });
  });

  it("borra disponibilidades cuando cambia el rango", async () => {
    const transaction = {
      availability: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
      gathering: { update: jest.fn().mockResolvedValue({}) },
      // Cambiar el rango reabre la búsqueda de fecha, y sin fecha el RSVP
      // deja de aplicar para todos.
      participant: { updateMany: jest.fn().mockResolvedValue({ count: 3 }) },
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "organizer",
          isOrganizer: true,
          responseToken: "secret",
          gathering,
        }),
      },
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          ...gathering,
          participants: [],
          proposals: [],
        }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;

    await buildService(prisma).updateGathering(
      "gathering",
      "organizer",
      "secret",
      {
        windowStart: "2026-08-24T22:00:00.000Z",
        windowEnd: "2026-08-27T05:00:00.000Z",
      },
    );

    expect(transaction.availability.deleteMany).toHaveBeenCalledWith({
      where: { participant: { gatheringId: "gathering" } },
    });
    expect(transaction.gathering.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "OPEN",
          finalizedStart: null,
        }),
      }),
    );
  });
});

describe("GatheringsService expense corrections", () => {
  it("permite al pagador corregir un gasto y reabre las confirmaciones", async () => {
    const transaction = {
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          participants: [{ expensesReadyAt: new Date() }],
          _count: { expenses: 1 },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      participant: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      expense: {
        update: jest.fn().mockResolvedValue({
          id: "expense",
          description: "Bebidas",
          amountCents: 12_000,
          paidBy: { id: "participant", name: "Sofi" },
        }),
      },
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({
          id: "participant",
          name: "Sofi",
          isOrganizer: false,
          responseToken: "secret",
          gathering: { status: "OPEN" },
        }),
      },
      expense: {
        findFirst: jest.fn().mockResolvedValue({
          id: "expense",
          paidByParticipantId: "participant",
        }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;

    const result = await buildService(prisma).updateExpense(
      "gathering",
      "participant",
      "secret",
      "expense",
      { description: "Bebidas", amountCents: 12_000 },
    );

    expect(result.expense.amountCents).toBe(12_000);
    expect(transaction.participant.updateMany).toHaveBeenCalledWith({
      where: { gatheringId: "gathering", accountDeletedAt: null },
      data: { expensesReadyAt: null },
    });
  });
});

describe("GatheringsService transfer confirmations", () => {
  it("guarda cada confirmación contra su ronda de gastos", async () => {
    const participants = [
      {
        id: "a",
        name: "Ana",
        createdAt: new Date(),
        expensesReadyAt: new Date(),
        availabilities: [],
      },
      {
        id: "b",
        name: "Beto",
        createdAt: new Date(),
        expensesReadyAt: new Date(),
        availabilities: [],
      },
    ];
    const upsert = jest.fn().mockResolvedValue({
      fromParticipant: { id: "a", name: "Ana" },
      toParticipant: { id: "b", name: "Beto" },
    });
    const prisma = {
      participant: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: "a", responseToken: "token-ana" }),
      },
      gathering: {
        findUnique: jest.fn().mockResolvedValue({
          participants,
          expenseShares: Object.fromEntries(participants.map(p => [p.id, 1])),
          expenses: [
            {
              id: "expense-b",
              paidByParticipantId: "b",
              amountCents: 12_000,
              paidBy: { id: "b", name: "Beto" },
            },
          ],
          // Segunda ronda: ya hubo un pago de 6.000 de Ana a Beto antes.
          expenseRound: 2,
          transferConfirmations: [],
        }),
      },
      transferConfirmation: { upsert },
    } as unknown as PrismaService;

    await buildService(prisma).confirmTransfer("gathering", "a", "token-ana", {
      toParticipantId: "b",
      amountCents: 6_000,
    });

    // La clave incluye la ronda: un segundo pago del mismo monto entre las
    // mismas dos personas ya no pisa al de la ronda anterior.
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0].where).toEqual({
      roundPair: {
        gatheringId: "gathering",
        expenseRound: 2,
        fromParticipantId: "a",
        toParticipantId: "b",
      },
    });
  });
});

describe("GatheringsService addParticipant", () => {
  const gathering = {
    id: "gathering",
    status: "OPEN",
  };

  it("frena un nombre repetido para no alterar la división de gastos", async () => {
    const create = jest.fn();
    const prisma = {
      gathering: { findUnique: jest.fn().mockResolvedValue(gathering) },
      participant: {
        findFirst: jest.fn().mockResolvedValue({ id: "existing" }),
        create,
      },
    } as unknown as PrismaService;

    await expect(
      buildService(prisma).addParticipant("gathering", {
        name: "Sofi",
      }),
    ).rejects.toThrow(/Ya hay alguien anotado/);
    expect(create).not.toHaveBeenCalled();
  });

  it("compara nombres sin distinguir mayúsculas ni espacios de borde", async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      gathering: { findUnique: jest.fn().mockResolvedValue(gathering) },
      participant: {
        findFirst,
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: "new", name: "sofi" }),
      },
    } as unknown as PrismaService;

    await buildService(prisma).addParticipant("gathering", {
      name: "  sofi  ",
    });

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        gatheringId: "gathering",
        name: { equals: "sofi", mode: "insensitive" },
      },
      select: { id: true },
    });
  });

  it("deja entrar al duplicado si la persona ya confirmó que es otra", async () => {
    const create = jest.fn().mockResolvedValue({ id: "new", name: "Sofi" });
    const prisma = {
      gathering: { findUnique: jest.fn().mockResolvedValue(gathering) },
      participant: {
        findFirst: jest.fn().mockResolvedValue({ id: "existing" }),
        count: jest.fn().mockResolvedValue(0),
        create,
      },
    } as unknown as PrismaService;

    await buildService(prisma).addParticipant("gathering", {
      name: "Sofi",
      allowDuplicateName: true,
    });

    expect(create).toHaveBeenCalledTimes(1);
  });

  it("no deja sumar más gente cuando la juntada llegó al tope", async () => {
    const create = jest.fn();
    const prisma = {
      gathering: { findUnique: jest.fn().mockResolvedValue(gathering) },
      participant: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(MAX_PARTICIPANTS),
        create,
      },
    } as unknown as PrismaService;

    await expect(
      buildService(prisma).addParticipant("gathering", {
        name: "Alguien más",
      }),
    ).rejects.toThrow(/llegó al máximo/);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("contacto de una participación autenticada", () => {
  it.each([undefined, "+5493811234567"])(
    "recupera la misma participación sin borrar el contacto omitido",
    async (contact) => {
      const upsert = jest
        .fn()
        .mockResolvedValue({ id: "existing", responseToken: "same-token" });
      const prisma = {
        gathering: {
          findUnique: jest.fn().mockResolvedValue({ id: "g", status: "OPEN" }),
        },
        participant: {
          findUnique: jest.fn().mockResolvedValue({ id: "existing" }),
          upsert,
        },
        userPaymentProfile: { findUnique: jest.fn().mockResolvedValue(null) },
        userAvatar: { findUnique: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService;
      const result = await buildService(prisma).addAuthenticatedParticipant(
        "g",
        { id: "google-user", email: "sofi@example.com" },
        { name: "Sofi", contact },
      );
      expect(result.id).toBe("existing");
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            gatheringId_authUserId: {
              gatheringId: "g",
              authUserId: "google-user",
            },
          },
          create: expect.objectContaining({
            contact: contact ?? "sofi@example.com",
            authUserId: "google-user",
          }),
          update: contact ? { contact } : {},
        }),
      );
    },
  );
});

describe("vincular accesos antiguos a una cuenta", () => {
  function fixture(owner: string | null) {
    const participant = {
      id: "legacy",
      gatheringId: "g",
      responseToken: "legacy-token",
      authUserId: owner,
      contact: "+5493811234567",
      paymentAlias: null,
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue(participant),
        findUnique: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ ...participant, authUserId: "me" }),
      },
      userPaymentProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      userAvatar: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    return { prisma, service: buildService(prisma) };
  }
  it("conserva la participación y el contacto al vincular una credencial antigua", async () => {
    const { service, prisma } = fixture(null);
    const result = await service.linkAuthenticatedParticipant(
      "g",
      "legacy",
      "legacy-token",
      { id: "me", email: "me@example.com" },
    );
    expect(result.id).toBe("legacy");
    expect(result.contact).toBe("+5493811234567");
    expect(prisma.participant.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "legacy", authUserId: null } }),
    );
  });
  it("no cambia la cuenta de una participación ya vinculada", async () => {
    const { service, prisma } = fixture("someone-else");
    await expect(
      service.linkAuthenticatedParticipant("g", "legacy", "legacy-token", {
        id: "me",
        email: "me@example.com",
      }),
    ).rejects.toThrow(/otra cuenta/);
    expect(prisma.participant.updateMany).not.toHaveBeenCalled();
  });
});

describe("GatheringsService: habilitar transferencias sin todas las confirmaciones", () => {
  function setup({
    isOrganizer = true,
    shares = { host: 1, pending: 2, ready: 1, outside: 0 } as Record<string, number> | null,
    expenses = 1,
    status = "CONFIRMED",
  } = {}) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ status, disabledServices: [] }]),
      gathering: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          expenseShares: shares,
          participants: [
            { id: "host", expensesReadyAt: new Date() },
            { id: "pending", expensesReadyAt: null },
            { id: "ready", expensesReadyAt: new Date() },
            { id: "outside", expensesReadyAt: null },
          ],
          _count: { expenses },
        }),
      },
      participant: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const prisma = {
      participant: {
        findFirst: jest.fn().mockResolvedValue({ id: "host", name: "Ana", isOrganizer, responseToken: "token" }),
      },
      $transaction: jest.fn((write) => write(tx)),
    } as unknown as PrismaService;
    const run = () => buildService(prisma).enableTransfers("gathering", "host", "token");
    return { tx, run };
  }

  it("marca únicamente a quienes tienen partes y no habían confirmado", async () => {
    const { tx, run } = setup();

    await expect(run()).resolves.toEqual({ organizerName: "Ana", confirmedFor: 1 });
    expect(tx.participant.updateMany).toHaveBeenCalledWith({
      where: { gatheringId: "gathering", id: { in: ["pending"] } },
      data: { expensesReadyAt: expect.any(Date) },
    });
  });

  it("funciona con la juntada cerrada, porque las cuentas siguen abiertas", async () => {
    await expect(setup({ status: "CLOSED" }).run()).resolves.toMatchObject({ confirmedFor: 1 });
  });

  it.each([
    ["quien no organiza", { isOrganizer: false }, /Sólo quien organiza/],
    ["sin partes guardadas", { shares: null }, /Primero confirmá las partes/],
    ["sin gastos", { expenses: 0 }, /no hay gastos/],
    ["con la juntada cancelada", { status: "CANCELLED" }, /cancelada/],
  ])("rechaza %s y no modifica nada", async (_, options, message) => {
    const { tx, run } = setup(options);

    await expect(run()).rejects.toThrow(message);
    expect(tx.participant.updateMany).not.toHaveBeenCalled();
  });
});

describe("foto guardada en la cuenta al sumarse", () => {
  it.each([
    ["usa la foto guardada en lugar de la que manda el navegador", { avatarUrl: "emoji:🎸" }, "emoji:🎸"],
    ["sin foto guardada respeta la del navegador", null, "emoji:🦆"],
  ])("%s", async (_, saved, expected) => {
    const upsert = jest.fn().mockResolvedValue({ id: "new", responseToken: "token" });
    const prisma = {
      gathering: { findUnique: jest.fn().mockResolvedValue({ id: "g", status: "OPEN" }) },
      participant: { findUnique: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(1), upsert },
      userPaymentProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      userAvatar: { findUnique: jest.fn().mockResolvedValue(saved) },
    } as unknown as PrismaService;

    await buildService(prisma).addAuthenticatedParticipant(
      "g",
      { id: "google-user", email: "sofi@example.com" },
      { name: "Sofi", avatarUrl: "emoji:🦆" },
    );

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ avatarUrl: expected }) }),
    );
  });
});
