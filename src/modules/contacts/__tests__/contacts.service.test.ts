import { describe, expect, it } from "vitest";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import { createRateLimiter } from "@/shared/security/rate-limit";
import { encryptWhatsapp, maskWhatsapp } from "@/shared/security/whatsapp";
import type {
  ContactsRepository,
  ContactTargetRecord,
  GarageContactRecord,
  ReservationContactRecord,
} from "../repository";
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

  const ownerPhone = "11987654321";
  const requesterPhone = "11977776666";
  const reservations: ReservationContactRecord[] = [
    {
      reservationId: "33333333-3333-4333-8333-333333333333",
      condominiumId: "condo-a",
      status: "PENDING_OWNER",
      title: "Bicicleta Aro 29",
      ownerId: "author-1",
      ownerFirstName: "Mariana",
      ownerWhatsappEncrypted: encryptWhatsapp(ownerPhone, TEST_HEX_KEY),
      ownerWhatsappMasked: maskWhatsapp(ownerPhone),
      requesterId: "req-1",
      requesterFirstName: "Carlos",
      requesterWhatsappEncrypted: encryptWhatsapp(requesterPhone, TEST_HEX_KEY),
      requesterWhatsappMasked: maskWhatsapp(requesterPhone),
    },
    {
      reservationId: "44444444-4444-4444-8444-444444444444",
      condominiumId: "condo-a",
      status: "CANCELLED",
      title: "Vaga Subsolo 1",
      ownerId: "author-1",
      ownerFirstName: "Mariana",
      ownerWhatsappEncrypted: encryptWhatsapp(ownerPhone, TEST_HEX_KEY),
      ownerWhatsappMasked: maskWhatsapp(ownerPhone),
      requesterId: "req-1",
      requesterFirstName: "Carlos",
      requesterWhatsappEncrypted: encryptWhatsapp(requesterPhone, TEST_HEX_KEY),
      requesterWhatsappMasked: maskWhatsapp(requesterPhone),
    },
    {
      reservationId: "55555555-5555-4555-8555-555555555555",
      condominiumId: "condo-a",
      status: "CONFIRMED",
      title: "Mesa Dobrável",
      ownerId: "author-1",
      ownerFirstName: "Mariana",
      ownerWhatsappEncrypted: encryptWhatsapp(ownerPhone, TEST_HEX_KEY),
      ownerWhatsappMasked: maskWhatsapp(ownerPhone),
      requesterId: "req-no-wa",
      requesterFirstName: "SemZap",
      requesterWhatsappEncrypted: "",
      requesterWhatsappMasked: "",
    },
  ];

  const garageLoans: GarageContactRecord[] = [
    {
      id: "66666666-6666-4666-8666-666666666666",
      condominiumId: "condo-a",
      title: "Vaga para visita",
      status: "OPEN",
      requesterId: "req-1",
      requesterFirstName: "Carlos",
      requesterWhatsappEncrypted: encryptWhatsapp(requesterPhone, TEST_HEX_KEY),
      requesterWhatsappMasked: maskWhatsapp(requesterPhone),
      lenderId: null,
      lenderFirstName: "Vizinho",
      lenderWhatsappEncrypted: "",
      lenderWhatsappMasked: "",
    },
    {
      id: "77777777-7777-4777-8777-777777777777",
      condominiumId: "condo-a",
      title: "Vaga domingo",
      status: "ACCEPTED",
      requesterId: "req-1",
      requesterFirstName: "Carlos",
      requesterWhatsappEncrypted: encryptWhatsapp(requesterPhone, TEST_HEX_KEY),
      requesterWhatsappMasked: maskWhatsapp(requesterPhone),
      lenderId: "author-1",
      lenderFirstName: "Mariana",
      lenderWhatsappEncrypted: encryptWhatsapp(ownerPhone, TEST_HEX_KEY),
      lenderWhatsappMasked: maskWhatsapp(ownerPhone),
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
    async findGarageContactInCondominium({ listingId, condominiumId }) {
      return (
        garageLoans.find(
          (g) => g.id === listingId && g.condominiumId === condominiumId,
        ) ?? null
      );
    },
    async findReservationContactInCondominium({
      reservationId,
      condominiumId,
    }) {
      return (
        reservations.find(
          (r) =>
            r.reservationId === reservationId &&
            r.condominiumId === condominiumId,
        ) ?? null
      );
    },
  };

  return { repo, rawPhone, requesterPhone };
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

  it("allows advertiser and requester to generate bidirectional WhatsApp links for active reservations", async () => {
    const { repo, rawPhone, requesterPhone } = createFakeContactsRepo();
    const auditLogs: ContactAuditLogEntry[] = [];
    const service = createContactsService({
      repo,
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 10 }),
      encryptionKey: TEST_HEX_KEY,
      auditLogger: (entry) => auditLogs.push(entry),
      nowFn: () => new Date("2026-06-01T10:00:00Z"),
    });

    const owner = makeActor({ userId: "author-1", condominiumId: "condo-a" });
    const requester = makeActor({ userId: "req-1", condominiumId: "condo-a" });
    const reservationId = "33333333-3333-4333-8333-333333333333";

    const ownerToRequester = await service.generateWhatsappLink({
      actor: owner,
      input: { targetType: "RESERVATION", targetId: reservationId },
    });
    expect(ownerToRequester.recipientFirstName).toBe("Carlos");
    expect(ownerToRequester.whatsappMasked).toBe("(11) 9****-**66");
    expect(ownerToRequester.whatsappUrl).toBe(
      `https://wa.me/55${requesterPhone}?text=${encodeURIComponent(
        "Olá Carlos! Vi sua reserva no meu anúncio 'Bicicleta Aro 29' no app do condomínio.",
      )}`,
    );

    const requesterToOwner = await service.generateWhatsappLink({
      actor: requester,
      input: { targetType: "RESERVATION", targetId: reservationId },
    });
    expect(requesterToOwner.recipientFirstName).toBe("Mariana");
    expect(requesterToOwner.whatsappMasked).toBe("(11) 9****-**21");
    expect(requesterToOwner.whatsappUrl).toBe(
      `https://wa.me/55${rawPhone}?text=${encodeURIComponent(
        "Olá Mariana! Sobre minha reserva no seu anúncio 'Bicicleta Aro 29' no app do condomínio.",
      )}`,
    );

    expect(auditLogs).toHaveLength(2);
    const serialized = JSON.stringify(auditLogs);
    expect(serialized).not.toContain(requesterPhone);
    expect(serialized).not.toContain(rawPhone);
    expect(serialized).not.toContain("v1:");
  });

  it("blocks non-participants, cross-tenant, cancelled, and missing-WhatsApp reservation contacts", async () => {
    const { repo } = createFakeContactsRepo();
    const service = createContactsService({
      repo,
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 10 }),
      encryptionKey: TEST_HEX_KEY,
      auditLogger: () => {},
    });

    const owner = makeActor({ userId: "author-1", condominiumId: "condo-a" });
    const bystander = makeActor({
      userId: "other-user",
      condominiumId: "condo-a",
    });
    const otherCondoUser = makeActor({
      userId: "author-1",
      condominiumId: "condo-b",
    });

    await expect(
      service.generateWhatsappLink({
        actor: bystander,
        input: {
          targetType: "RESERVATION",
          targetId: "33333333-3333-4333-8333-333333333333",
        },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    await expect(
      service.generateWhatsappLink({
        actor: otherCondoUser,
        input: {
          targetType: "RESERVATION",
          targetId: "33333333-3333-4333-8333-333333333333",
        },
      }),
    ).rejects.toMatchObject({
      code: "CONTACT_TARGET_NOT_FOUND",
      statusCode: 404,
    });

    await expect(
      service.generateWhatsappLink({
        actor: owner,
        input: {
          targetType: "RESERVATION",
          targetId: "44444444-4444-4444-8444-444444444444",
        },
      }),
    ).rejects.toMatchObject({
      code: "RESERVATION_CANCELLED",
      statusCode: 409,
    });

    await expect(
      service.generateWhatsappLink({
        actor: owner,
        input: {
          targetType: "RESERVATION",
          targetId: "55555555-5555-4555-8555-555555555555",
        },
      }),
    ).rejects.toMatchObject({
      code: "WHATSAPP_UNAVAILABLE",
      statusCode: 404,
    });
  });

  it("allows garage loan WhatsApp contact between requester and lender and blocks bystanders once accepted", async () => {
    const { repo, rawPhone, requesterPhone } = createFakeContactsRepo();
    const service = createContactsService({
      repo,
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 10 }),
      encryptionKey: TEST_HEX_KEY,
      auditLogger: () => {},
    });

    const requester = makeActor({ userId: "req-1", condominiumId: "condo-a" });
    const lender = makeActor({ userId: "author-1", condominiumId: "condo-a" });
    const bystander = makeActor({
      userId: "other-user",
      condominiumId: "condo-a",
    });

    // Bystander can contact requester while OPEN
    const openLink = await service.generateWhatsappLink({
      actor: bystander,
      input: {
        targetType: "GARAGE",
        targetId: "66666666-6666-4666-8666-666666666666",
      },
    });
    expect(openLink.whatsappUrl).toContain(`https://wa.me/55${requesterPhone}`);

    // Once ACCEPTED: requester <-> lender works, bystander gets 403
    const reqToLender = await service.generateWhatsappLink({
      actor: requester,
      input: {
        targetType: "GARAGE",
        targetId: "77777777-7777-4777-8777-777777777777",
      },
    });
    expect(reqToLender.whatsappUrl).toContain(`https://wa.me/55${rawPhone}`);

    const lenderToReq = await service.generateWhatsappLink({
      actor: lender,
      input: {
        targetType: "GARAGE",
        targetId: "77777777-7777-4777-8777-777777777777",
      },
    });
    expect(lenderToReq.whatsappUrl).toContain(
      `https://wa.me/55${requesterPhone}`,
    );

    await expect(
      service.generateWhatsappLink({
        actor: bystander,
        input: {
          targetType: "GARAGE",
          targetId: "77777777-7777-4777-8777-777777777777",
        },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
  });
});
