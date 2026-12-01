import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  type AuthenticatedContext,
  requireSuperAdmin,
  type SecurityLoader,
} from "@/shared/security/guards";
import { DEFAULT_BRAND_CONFIG } from "@/shared/theme/brand-config";
import type { CondominiumsRepository } from "../repository";
import type { CondominiumAdminDto } from "../schema";
import { createCondominiumsService } from "../service";

function makeAuthActor(email: string, userId = "user-1"): AuthenticatedContext {
  return {
    user: {
      id: userId,
      email,
      fullName: "Super Admin",
      whatsappMasked: "(11) 9****-**99",
    },
    memberships: [],
    session: {
      sub: userId,
      iat: 1_700_000_000,
      exp: 1_900_000_000,
    },
  };
}

function createFakeCondominiumsRepo() {
  const condos: CondominiumAdminDto[] = [];
  const adminAssignments: Array<{ condominiumId: string; userId: string }> = [];
  let seq = 1;

  const repository: CondominiumsRepository = {
    async listAll() {
      return [...condos];
    },
    async findBySlug(slug) {
      return condos.find((c) => c.slug === slug) ?? null;
    },
    async findById(id) {
      return condos.find((c) => c.id === id) ?? null;
    },
    async create(input) {
      seq += 1;
      const created: CondominiumAdminDto = {
        id: `condo-${seq}`,
        name: input.name,
        slug: input.slug,
        cep: input.cep,
        address: input.address,
        isActive: true,
        brandConfig: input.brandConfig ?? DEFAULT_BRAND_CONFIG,
        createdAt: new Date().toISOString(),
        membersCount: input.initialAdminUserId ? 1 : 0,
        pendingCount: 0,
      };
      condos.push(created);
      if (input.initialAdminUserId) {
        adminAssignments.push({
          condominiumId: created.id,
          userId: input.initialAdminUserId,
        });
      }
      return created;
    },
    async update(input) {
      const target = condos.find((c) => c.id === input.id);
      if (!target) return null;
      if (input.name !== undefined) target.name = input.name;
      if (input.cep !== undefined) target.cep = input.cep;
      if (input.address !== undefined) target.address = input.address;
      if (input.isActive !== undefined) target.isActive = input.isActive;
      if (input.brandConfig !== undefined)
        target.brandConfig = input.brandConfig;
      return target;
    },
  };

  return { condos, adminAssignments, repository };
}

describe("super-admin guard and condominiums service", () => {
  it("enforces fail-closed SUPER_ADMIN_EMAILS guard", async () => {
    const loader: SecurityLoader = {
      async findUserWithMemberships(userId) {
        return {
          user: {
            id: userId,
            email:
              userId === "super-1"
                ? "BrunoFukumori@gmail.com"
                : "resident@test.com",
            fullName: "Test User",
            whatsappMasked: "",
          },
          memberships: [],
        };
      },
    };

    const allowed = await requireSuperAdmin({
      getSession: async () => ({
        sub: "super-1",
        iat: 1_700_000_000,
        exp: 1_900_000_000,
      }),
      loader,
      superAdminEmails: ["brunofukumori@gmail.com"],
    });
    expect(allowed.user.id).toBe("super-1");

    await expect(
      requireSuperAdmin({
        getSession: async () => ({
          sub: "res-1",
          iat: 1_700_000_000,
          exp: 1_900_000_000,
        }),
        loader,
        superAdminEmails: ["brunofukumori@gmail.com"],
      }),
    ).rejects.toMatchObject({ code: "SUPER_ADMIN_REQUIRED", statusCode: 403 });

    // Empty allow-list fails closed
    await expect(
      requireSuperAdmin({
        getSession: async () => ({
          sub: "super-1",
          iat: 1_700_000_000,
          exp: 1_900_000_000,
        }),
        loader,
        superAdminEmails: [],
      }),
    ).rejects.toMatchObject({ code: "SUPER_ADMIN_REQUIRED", statusCode: 403 });
  });

  it("creates condominiums with brandConfig, validates slug/CEP, and rejects duplicate slugs", async () => {
    const { adminAssignments, repository } = createFakeCondominiumsRepo();
    const service = createCondominiumsService(repository);
    const actor = makeAuthActor("brunofukumori@gmail.com", "user-super");

    const created = await service.createCondominium({
      actor,
      input: {
        name: "Condomínio Horizonte",
        slug: "horizonte",
        cep: "04538-132",
        address: "Av. Faria Lima, 500 - São Paulo - SP",
        primaryColor: "#1d4ed8",
        accentColor: "#2563eb",
        displayName: "Horizonte",
        assignSelfAsAdmin: true,
      },
    });

    expect(created.slug).toBe("horizonte");
    expect(created.brandConfig.primaryColor).toBe("#1d4ed8");
    expect(created.brandConfig.displayName).toBe("Horizonte");
    expect(adminAssignments).toEqual([
      { condominiumId: created.id, userId: "user-super" },
    ]);

    await expect(
      service.createCondominium({
        actor,
        input: {
          name: "Outro",
          slug: "horizonte",
          cep: "01310-100",
          address: "Rua Teste, 100",
        },
      }),
    ).rejects.toMatchObject({
      code: "CONDOMINIUM_SLUG_EXISTS",
      statusCode: 409,
    });

    await expect(
      service.createCondominium({
        actor,
        input: {
          name: "Inválido",
          slug: "Slug Com Espaco",
          cep: "123",
          address: "Rua Teste, 100",
        },
      }),
    ).rejects.toThrow(ZodError);
  });

  it("updates condominium active state and white-label config", async () => {
    const { repository } = createFakeCondominiumsRepo();
    const service = createCondominiumsService(repository);
    const actor = makeAuthActor("brunofukumori@gmail.com");

    const created = await service.createCondominium({
      actor,
      input: {
        name: "Parque Sul",
        slug: "parque-sul",
        cep: "01310-100",
        address: "Rua das Flores, 200",
      },
    });

    const updated = await service.updateCondominium({
      id: created.id,
      input: {
        isActive: false,
        primaryColor: "#7c3aed",
        displayName: "Parque Sul Club",
      },
    });

    expect(updated.isActive).toBe(false);
    expect(updated.brandConfig.primaryColor).toBe("#7c3aed");
    expect(updated.brandConfig.displayName).toBe("Parque Sul Club");

    await expect(
      service.updateCondominium({
        id: "non-existent",
        input: { isActive: true },
      }),
    ).rejects.toMatchObject({
      code: "CONDOMINIUM_NOT_FOUND",
      statusCode: 404,
    });
  });

  it("requires WhatsApp when assignSelfAsAdmin is true and user has no WhatsApp", async () => {
    process.env.SESSION_SECRET ??= "test-session-secret-with-at-least-32-chars";
    process.env.WHATSAPP_ENCRYPTION_KEY ??= "0123456789abcdef".repeat(4);
    const { repository } = createFakeCondominiumsRepo();
    const service = createCondominiumsService(repository);
    const actorWithoutWhatsapp: AuthenticatedContext = {
      ...makeAuthActor("brunofukumori@gmail.com"),
      user: {
        id: "user-no-wpp",
        email: "brunofukumori@gmail.com",
        fullName: "Bruno",
        whatsappMasked: "",
      },
    };

    await expect(
      service.createCondominium({
        actor: actorWithoutWhatsapp,
        input: {
          name: "Condo Sem WhatsApp",
          slug: "condo-sem-wpp",
          cep: "01310-100",
          address: "Rua A, 10",
          assignSelfAsAdmin: true,
        },
      }),
    ).rejects.toMatchObject({
      code: "WHATSAPP_REQUIRED",
      statusCode: 400,
    });

    const created = await service.createCondominium({
      actor: actorWithoutWhatsapp,
      input: {
        name: "Condo Com WhatsApp",
        slug: "condo-com-wpp",
        cep: "01310-100",
        address: "Rua A, 10",
        assignSelfAsAdmin: true,
        adminBlock: "Torre A",
        adminUnit: "101",
        adminWhatsapp: "(11) 98765-4321",
      },
    });

    expect(created.membersCount).toBe(1);
  });
});
