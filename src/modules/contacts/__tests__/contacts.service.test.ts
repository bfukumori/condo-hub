import { describe, expect, it } from "vitest";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import { createRateLimiter } from "@/shared/security/rate-limit";
import { encryptWhatsapp, maskWhatsapp } from "@/shared/security/whatsapp";
import type { ContactsRepository, ContactTargetRecord } from "../repository";
import type { ContactAuditLogEntry } from "../schema";
import { createContactsService } from "../service";

const TEST_HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function makeActor(params: {
  userId: string;
  condominiumId: string;
  status?: "APPROVED" | "PENDING" | "REJECTED";
}): ApprovedMembershipContext {
  return {
    condominiumId: params.condominiumId,
    user: {
      id: params.userId,
      email: `${params.userId}@test.com`,
      fullName: `Morador ${params.userId}`,
      whatsappMasked: "(11) 9****-**00",
    },
    membership: {
      id: `mem-${params.userId}`,
      userId: params.userId,
      condominiumId: params.condominiumId,
      condominiumName: "Residencial Aurora",
      condominiumSlug: "residencial-aurora",
      block: "Torre A",
      unit: "101",
      role: "RESIDENT",
      status: params.status ?? "APPROVED",
    },
  };
}

function createFakeContactsRepo() {
  const rawPhone = "11987654321";
  const targets: ContactTargetRecord[] = [
    {
      targetType: "CLASSIFIED",
      targetId: "11111111-1111-4111-8111-111111111111",
      condominiumId: "condo-a",
      title: "Bicicleta Aro 29",
      authorId: "author-1",
      authorFirstName: "Mariana",
      authorWhatsappEncrypted: encryptWhatsapp(rawPhone, TEST_HEX_KEY),
      authorWhatsappMasked: maskWhatsapp(rawPhone),
    },
    {
      targetType: "SERVICE",
      targetId: "22222222-2222-4222-8222-222222222222",
      condominiumId: "condo-b",
      title: "Aulas de Violão",
      authorId: "author-2",
      authorFirstName: "Pedro",
      authorWhatsappEncrypted: encryptWhatsapp("11911112222", TEST_HEX_KEY),
      authorWhatsappMasked: maskWhatsapp("11911112222"),
    },
  ];

  const repo: ContactsRepository = {
    async findContactTargetInCondominium({
      targetType,
      targetId,
      condominiumId,
    }) {
      return (
        targets.find(
          (t) =>
            t.targetType === targetType &&
            t.targetId === targetId &&
            t.condominiumId === condominiumId,
        ) ?? null
      );
    },
  };

  return { repo, rawPhone };
}

describe("contacts WhatsApp link service", () => {
  it("generates wa.me URL with encoded contextual message and writes safe audit log", async () => {
    const { repo, rawPhone } = createFakeContactsRepo();
    const auditLogs: ContactAuditLogEntry[] = [];
    const service = createContactsService({
      repo,
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 5 }),
      encryptionKey: TEST_HEX_KEY,
      auditLogger: (entry) => auditLogs.push(entry),
      nowFn: () => new Date("2026-06-01T10:00:00Z"),
    });

    const actor = makeActor({ userId: "req-1", condominiumId: "condo-a" });
    const result = await service.generateWhatsappLink({
      actor,
      input: {
        targetType: "CLASSIFIED",
        targetId: "11111111-1111-4111-8111-111111111111",
      },
    });

    expect(result.recipientFirstName).toBe("Mariana");
    expect(result.whatsappMasked).toBe("(11) 9****-**21");
    expect(result.whatsappUrl).toBe(
      `https://wa.me/55${rawPhone}?text=${encodeURIComponent(
        "Olá Mariana! Vi seu anúncio 'Bicicleta Aro 29' no app do condomínio.",
      )}`,
    );

    expect(auditLogs).toHaveLength(1);
    const serializedLog = JSON.stringify(auditLogs[0]);
    expect(serializedLog).not.toContain(rawPhone);
    expect(serializedLog).not.toContain("v1:");
    expect(auditLogs[0]?.recipientMasked).toBe("(11) 9****-**21");
  });

  it("blocks PENDING residents and cross-tenant contact attempts", async () => {
    const { repo } = createFakeContactsRepo();
    const service = createContactsService({
      repo,
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 5 }),
      encryptionKey: TEST_HEX_KEY,
      auditLogger: () => {},
    });

    const pendingResident = makeActor({
      userId: "req-pending",
      condominiumId: "condo-a",
      status: "PENDING",
    });

    await expect(
      service.generateWhatsappLink({
        actor: pendingResident,
        input: {
          targetType: "CLASSIFIED",
          targetId: "11111111-1111-4111-8111-111111111111",
        },
      }),
    ).rejects.toMatchObject({
      code: "MEMBERSHIP_NOT_APPROVED",
      statusCode: 403,
    });

    const condoAResident = makeActor({
      userId: "req-a",
      condominiumId: "condo-a",
    });

    // Attempting to contact a SERVICE from condo-b must fail with 404
    await expect(
      service.generateWhatsappLink({
        actor: condoAResident,
        input: {
          targetType: "SERVICE",
          targetId: "22222222-2222-4222-8222-222222222222",
        },
      }),
    ).rejects.toMatchObject({
      code: "CONTACT_TARGET_NOT_FOUND",
      statusCode: 404,
    });
  });

  it("enforces per-user rate limiting to prevent scraping", async () => {
    const { repo } = createFakeContactsRepo();
    const service = createContactsService({
      repo,
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 2 }),
      encryptionKey: TEST_HEX_KEY,
      auditLogger: () => {},
      nowFn: () => new Date("2026-06-01T10:00:00Z"),
    });

    const user1 = makeActor({ userId: "req-1", condominiumId: "condo-a" });
    const user2 = makeActor({ userId: "req-2", condominiumId: "condo-a" });
    const payload = {
      targetType: "CLASSIFIED",
      targetId: "11111111-1111-4111-8111-111111111111",
    };

    await service.generateWhatsappLink({ actor: user1, input: payload });
    await service.generateWhatsappLink({ actor: user1, input: payload });

    await expect(
      service.generateWhatsappLink({ actor: user1, input: payload }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", statusCode: 429 });

    // Another user has an independent bucket
    const okUser2 = await service.generateWhatsappLink({
      actor: user2,
      input: payload,
    });
    expect(okUser2.whatsappUrl).toContain("https://wa.me/55");
  });
});
