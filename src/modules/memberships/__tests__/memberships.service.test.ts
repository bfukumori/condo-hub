import { describe, expect, it } from "vitest";
import type {
  MembershipRole,
  MembershipStatus,
} from "@/generated/prisma/client";
import { AppError } from "@/shared/http/errors";
import {
  requireApprovedMembership,
  requireCondominiumAdmin,
  type SecurityLoader,
} from "@/shared/security/guards";
import type { MembershipsRepository } from "../repository";
import type { CondominiumPublicDto, MembershipDetailDto } from "../schema";
import { createMembershipsService } from "../service";

const TEST_HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

interface FakeUser {
  id: string;
  email: string;
  fullName: string;
  whatsappEncrypted: string;
  whatsappMasked: string;
}

interface FakeMembership {
  id: string;
  userId: string;
  condominiumId: string;
  block: string;
  unit: string;
  role: MembershipRole;
  status: MembershipStatus;
  createdAt: Date;
}

function createInMemoryHarness() {
  const condominiums: CondominiumPublicDto[] = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Residencial Aurora",
      slug: "residencial-aurora",
      cep: "01310-100",
      address: "Av. Paulista, 1000",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Condomínio Horizonte",
      slug: "condominio-horizonte",
      cep: "04538-132",
      address: "Av. Faria Lima, 500",
    },
  ];

  const users: FakeUser[] = [
    {
      id: "aaaa1111-1111-4111-8111-111111111111",
      email: "admin-aurora@test.com",
      fullName: "Admin Aurora",
      whatsappEncrypted: "",
      whatsappMasked: "(11) 9****-**01",
    },
    {
      id: "bbbb2222-2222-4222-8222-222222222222",
      email: "resident-aurora@test.com",
      fullName: "Morador Aurora",
      whatsappEncrypted: "",
      whatsappMasked: "",
    },
    {
      id: "cccc3333-3333-4333-8333-333333333333",
      email: "resident-horizonte@test.com",
      fullName: "Morador Horizonte",
      whatsappEncrypted: "",
      whatsappMasked: "",
    },
  ];

  const memberships: FakeMembership[] = [
    {
      id: "90000000-0000-4000-8000-000000000001",
      userId: "aaaa1111-1111-4111-8111-111111111111",
      condominiumId: "11111111-1111-4111-8111-111111111111",
      block: "Admin",
      unit: "001",
      role: "ADMIN",
      status: "APPROVED",
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  ];

  let sequence = 10;

  function toDetail(m: FakeMembership): MembershipDetailDto {
    const condo = condominiums.find((c) => c.id === m.condominiumId);
    const user = users.find((u) => u.id === m.userId);
    if (!condo || !user) {
      throw new Error("Invalid test fixture state");
    }
    return {
      id: m.id,
      userId: m.userId,
      condominiumId: m.condominiumId,
      condominiumName: condo.name,
      condominiumSlug: condo.slug,
      block: m.block,
      unit: m.unit,
      role: m.role,
      status: m.status,
      createdAt: m.createdAt.toISOString(),
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        whatsappMasked: user.whatsappMasked,
      },
    };
  }

  const repository: MembershipsRepository = {
    async listActiveCondominiums() {
      return condominiums;
    },
    async findActiveCondominiumBySlug(slug) {
      return condominiums.find((c) => c.slug === slug) ?? null;
    },
    async findUserHasWhatsapp(userId) {
      const user = users.find((u) => u.id === userId);
      return Boolean(user && user.whatsappMasked.trim().length > 0);
    },
    async findMembershipByUserAndCondominium(userId, condominiumId) {
      const found = memberships.find(
        (m) => m.userId === userId && m.condominiumId === condominiumId,
      );
      return found ? toDetail(found) : null;
    },
    async listMembershipsByUser(userId) {
      return memberships.filter((m) => m.userId === userId).map(toDetail);
    },
    async createOrResubmitPendingMembership(input) {
      const user = users.find((u) => u.id === input.userId);
      if (!user) {
        throw new Error("User not found");
      }
      if (input.whatsappEncrypted && input.whatsappMasked) {
        user.whatsappEncrypted = input.whatsappEncrypted;
        user.whatsappMasked = input.whatsappMasked;
      }

      const existing = memberships.find(
        (m) =>
          m.userId === input.userId && m.condominiumId === input.condominiumId,
      );
      if (existing) {
        existing.block = input.block;
        existing.unit = input.unit;
        existing.status = "PENDING";
        return toDetail(existing);
      }

      sequence += 1;
      const created: FakeMembership = {
        id: `90000000-0000-4000-8000-0000000000${sequence}`,
        userId: input.userId,
        condominiumId: input.condominiumId,
        block: input.block,
        unit: input.unit,
        role: "RESIDENT",
        status: "PENDING",
        createdAt: new Date(),
      };
      memberships.push(created);
      return toDetail(created);
    },
    async listMembershipsByCondominium({ condominiumId, status }) {
      return memberships
        .filter(
          (m) =>
            m.condominiumId === condominiumId &&
            (status ? m.status === status : true),
        )
        .map(toDetail);
    },
    async findMembershipByIdInCondominium({ membershipId, condominiumId }) {
      const found = memberships.find(
        (m) => m.id === membershipId && m.condominiumId === condominiumId,
      );
      return found ? toDetail(found) : null;
    },
    async updateMembershipStatusInCondominium({
      membershipId,
      condominiumId,
      status,
    }) {
      const found = memberships.find(
        (m) => m.id === membershipId && m.condominiumId === condominiumId,
      );
      if (!found) {
        return null;
      }
      found.status = status;
      return toDetail(found);
    },
  };

  const securityLoader: SecurityLoader = {
    async findUserWithMemberships(userId) {
      const user = users.find((u) => u.id === userId);
      if (!user) {
        return null;
      }
      const userMemberships = memberships
        .filter((m) => m.userId === userId)
        .map((m) => {
          const condo = condominiums.find((c) => c.id === m.condominiumId);
          return {
            id: m.id,
            userId: m.userId,
            condominiumId: m.condominiumId,
            condominiumName: condo?.name ?? "",
            condominiumSlug: condo?.slug ?? "",
            block: m.block,
            unit: m.unit,
            role: m.role,
            status: m.status,
          };
        });

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          whatsappMasked: user.whatsappMasked,
        },
        memberships: userMemberships,
      };
    },
  };

  return {
    users,
    memberships,
    repository,
    securityLoader,
    service: createMembershipsService(repository, TEST_HEX_KEY),
    sessionFor(userId: string, activeCondominiumId?: string) {
      return async () => ({
        sub: userId,
        activeCondominiumId,
        iat: 1_700_000_000,
        exp: 1_900_000_000,
      });
    },
  };
}

describe("memberships multi-tenant onboarding and admin approval", () => {
  it("creates PENDING membership with encrypted & masked WhatsApp and blocks resident until approved", async () => {
    const harness = createInMemoryHarness();
    const residentId = "bbbb2222-2222-4222-8222-222222222222";
    const adminId = "aaaa1111-1111-4111-8111-111111111111";

    // Before requesting membership, resident is blocked with MEMBERSHIP_REQUIRED
    await expect(
      requireApprovedMembership(undefined, {
        getSession: harness.sessionFor(residentId),
        loader: harness.securityLoader,
      }),
    ).rejects.toMatchObject({ code: "MEMBERSHIP_REQUIRED", statusCode: 403 });

    const created = await harness.service.requestMembership({
      userId: residentId,
      input: {
        condominiumSlug: "residencial-aurora",
        block: "Torre A",
        unit: "402",
        whatsapp: "(11) 98765-4389",
      },
    });

    expect(created.status).toBe("PENDING");
    expect(created.user.whatsappMasked).toBe("(11) 9****-**89");
    expect(JSON.stringify(created)).not.toContain("987654389");
    expect(JSON.stringify(created)).not.toContain("whatsappEncrypted");

    const storedUser = harness.users.find((u) => u.id === residentId);
    expect(storedUser?.whatsappEncrypted.startsWith("v1:")).toBe(true);

    // While PENDING, resident cannot access approved routes
    await expect(
      requireApprovedMembership(undefined, {
        getSession: harness.sessionFor(residentId),
        loader: harness.securityLoader,
      }),
    ).rejects.toMatchObject({ code: "MEMBERSHIP_PENDING", statusCode: 403 });

    // Admin from the same condominium approves the resident
    const adminCtx = await requireCondominiumAdmin(undefined, {
      getSession: harness.sessionFor(adminId),
      loader: harness.securityLoader,
    });

    const approved = await harness.service.reviewCondominiumMembership({
      actor: adminCtx,
      membershipId: created.id,
      input: { action: "APPROVE" },
    });

    expect(approved.status).toBe("APPROVED");

    // Resident is now allowed
    const residentCtx = await requireApprovedMembership(undefined, {
      getSession: harness.sessionFor(residentId),
      loader: harness.securityLoader,
    });
    expect(residentCtx.condominiumId).toBe(
      "11111111-1111-4111-8111-111111111111",
    );

    // Approved resident still cannot access admin routes
    await expect(
      requireCondominiumAdmin(undefined, {
        getSession: harness.sessionFor(residentId),
        loader: harness.securityLoader,
      }),
    ).rejects.toMatchObject({ code: "ADMIN_REQUIRED", statusCode: 403 });
  });

  it("prevents an ADMIN of Condominium A from listing, approving, or rejecting residents of Condominium B", async () => {
    const harness = createInMemoryHarness();
    const auroraAdminId = "aaaa1111-1111-4111-8111-111111111111";
    const horizonteResidentId = "cccc3333-3333-4333-8333-333333333333";

    const horizonteMembership = await harness.service.requestMembership({
      userId: horizonteResidentId,
      input: {
        condominiumSlug: "condominio-horizonte",
        block: "Bloco B",
        unit: "12",
        whatsapp: "11912345678",
      },
    });

    const auroraAdminCtx = await requireCondominiumAdmin(undefined, {
      getSession: harness.sessionFor(auroraAdminId),
      loader: harness.securityLoader,
    });

    // Listing as Aurora admin must NOT include Horizonte residents
    const auroraList = await harness.service.listCondominiumMemberships({
      actor: auroraAdminCtx,
      query: {},
    });
    expect(auroraList.some((m) => m.id === horizonteMembership.id)).toBe(false);

    // Attempting to approve Horizonte resident as Aurora admin must fail
    await expect(
      harness.service.reviewCondominiumMembership({
        actor: auroraAdminCtx,
        membershipId: horizonteMembership.id,
        input: { action: "APPROVE" },
      }),
    ).rejects.toMatchObject({ code: "MEMBERSHIP_NOT_FOUND", statusCode: 404 });

    // Horizonte guard for Aurora admin must fail with CROSS_TENANT_FORBIDDEN
    await expect(
      requireCondominiumAdmin(
        { condominiumId: "22222222-2222-4222-8222-222222222222" },
        {
          getSession: harness.sessionFor(auroraAdminId),
          loader: harness.securityLoader,
        },
      ),
    ).rejects.toMatchObject({
      code: "CROSS_TENANT_FORBIDDEN",
      statusCode: 403,
    });

    // Horizonte membership remains PENDING
    const unchanged = harness.memberships.find(
      (m) => m.id === horizonteMembership.id,
    );
    expect(unchanged?.status).toBe("PENDING");
  });

  it("allows rejection and resubmission, and blocks admin self-review", async () => {
    const harness = createInMemoryHarness();
    const adminId = "aaaa1111-1111-4111-8111-111111111111";
    const residentId = "bbbb2222-2222-4222-8222-222222222222";

    const adminCtx = await requireCondominiumAdmin(undefined, {
      getSession: harness.sessionFor(adminId),
      loader: harness.securityLoader,
    });

    await expect(
      harness.service.reviewCondominiumMembership({
        actor: adminCtx,
        membershipId: adminCtx.membership.id,
        input: { action: "REJECT" },
      }),
    ).rejects.toThrow(AppError);

    const pending = await harness.service.requestMembership({
      userId: residentId,
      input: {
        condominiumSlug: "residencial-aurora",
        block: "Torre B",
        unit: "101",
        whatsapp: "11999991122",
      },
    });

    const rejected = await harness.service.reviewCondominiumMembership({
      actor: adminCtx,
      membershipId: pending.id,
      input: { action: "REJECT" },
    });
    expect(rejected.status).toBe("REJECTED");

    await expect(
      requireApprovedMembership(undefined, {
        getSession: harness.sessionFor(residentId),
        loader: harness.securityLoader,
      }),
    ).rejects.toMatchObject({ code: "MEMBERSHIP_REJECTED", statusCode: 403 });

    // Resubmitting after REJECTED sets status back to PENDING
    const resubmitted = await harness.service.requestMembership({
      userId: residentId,
      input: {
        condominiumSlug: "residencial-aurora",
        block: "Torre B",
        unit: "102",
        whatsapp: "11999991122",
      },
    });
    expect(resubmitted.status).toBe("PENDING");
    expect(resubmitted.unit).toBe("102");
  });

  it("allows requesting membership without re-entering WhatsApp when user already has one saved, and rejects when missing", async () => {
    const harness = createInMemoryHarness();
    const residentWithWhatsapp = "bbbb2222-2222-4222-8222-222222222222";
    const residentWithoutWhatsapp = "cccc3333-3333-4333-8333-333333333333";

    await expect(
      harness.service.requestMembership({
        userId: residentWithoutWhatsapp,
        input: {
          condominiumSlug: "residencial-aurora",
          block: "Torre C",
          unit: "301",
        },
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });

    const userWithSavedWa = harness.users.find(
      (u) => u.id === residentWithWhatsapp,
    );
    if (userWithSavedWa) {
      userWithSavedWa.whatsappMasked = "(11) 9****-**55";
    }

    const membership = await harness.service.requestMembership({
      userId: residentWithWhatsapp,
      input: {
        condominiumSlug: "residencial-aurora",
        block: "Torre A",
        unit: "205",
      },
    });
    expect(membership.status).toBe("PENDING");
    expect(membership.user.whatsappMasked).toBe("(11) 9****-**55");
  });
});
