import { AdminPushService } from "./admin-push.service";
import { ForbiddenException } from "@nestjs/common";
import { SupabaseAuthService } from "../auth/supabase-auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { AdminController } from "./admin.controller";

it("el permiso de reportes no concede acceso a las cuentas ni a las métricas", async () => {
  const db = { $queryRaw: jest.fn() };
  const auth = {
    requireIdentity: jest.fn().mockResolvedValue({ isAppAdmin: true }),
  };
  const controller = new AdminController(
    db as unknown as PrismaService,
    auth as unknown as SupabaseAuthService,
    {} as AdminPushService,
  );
  await expect(controller.growth("Bearer test", 7)).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  await expect(
    controller.activity("Bearer test", "accounts", 1),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(db.$queryRaw).not.toHaveBeenCalled();
});
