import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type {
  ClassifiedKind,
  ItemCondition,
  ListingStatus,
} from "@/generated/prisma/client";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import type { ClassifiedsRepository } from "../repository";
import type { ClassifiedItemDto } from "../schema";
import { createClassifiedsService } from "../service";

interface StoredItem {
  id: string;
  condominiumId: string;
  authorId: string;
  kind: ClassifiedKind;
  title: string;
  description: string;
  condition: ItemCondition;
  priceCents: number;
  photos: string[];
  status: ListingStatus;
  expiresAt: Date;
  createdAt: Date;
}

function makeActor(params: {
  userId: string;
  condominiumId: string;
  name?: string;
}): ApprovedMembershipContext {
  return {
    condominiumId: params.condominiumId,
    user: {
      id: params.userId,
      email: `${params.userId}@test.com`,
      fullName: params.name ?? "Maria Silva",
      whatsappMasked: "(11) 9****-**89",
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
      status: "APPROVED",
    },
  };
}

function createFakeClassifiedsRepo() {
  const items: StoredItem[] = [];
  let seq = 1;

  function toDto(item: StoredItem, now: Date): ClassifiedItemDto {
    return {
      ...item,
      expiresAt: item.expiresAt.toISOString(),
      createdAt: item.createdAt.toISOString(),
      isExpired: item.expiresAt.getTime() <= now.getTime(),
      author: {
        id: item.authorId,
        firstName: "Maria",
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**89",
      },
    };
  }

  const repository: ClassifiedsRepository = {
    async create(input) {
      seq += 1;
      const created: StoredItem = {
        id: `cls-0000-0000-0000-00000000000${seq}`,
        condominiumId: input.condominiumId,
        authorId: input.authorId,
        kind: input.kind,
        title: input.title,
        description: input.description,
        condition: input.condition,
        priceCents: input.priceCents,
        photos: input.photos,
        status: "AVAILABLE",
        expiresAt: input.expiresAt,
        createdAt: input.now,
      };
      items.push(created);
      return toDto(created, input.now);
    },
    async listActiveByCondominium({ condominiumId, now, kind, search }) {
      return items
        .filter((item) => {
          if (item.condominiumId !== condominiumId) return false;
          if (item.status === "CLOSED") return false;
          if (item.expiresAt.getTime() <= now.getTime()) return false;
          if (kind && item.kind !== kind) return false;
          if (
            search &&
            !item.title.toLowerCase().includes(search.toLowerCase())
          ) {
            return false;
          }
          return true;
        })
        .map((item) => toDto(item, now));
    },
    async listByAuthorInCondominium({ condominiumId, authorId, now }) {
      return items
        .filter(
          (item) =>
            item.condominiumId === condominiumId && item.authorId === authorId,
        )
        .map((item) => toDto(item, now));
    },
    async findByIdInCondominium({ id, condominiumId, now }) {
      const found = items.find(
        (item) => item.id === id && item.condominiumId === condominiumId,
      );
      return found ? toDto(found, now) : null;
    },
    async renewByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      newExpiresAt,
      now,
    }) {
      const found = items.find(
        (item) =>
          item.id === id &&
          item.condominiumId === condominiumId &&
          item.authorId === authorId &&
          item.status !== "CLOSED",
      );
      if (!found) return null;
      found.expiresAt = newExpiresAt;
      found.status = "AVAILABLE";
      return toDto(found, now);
    },
    async closeByAuthorInCondominium({ id, condominiumId, authorId, now }) {
      const found = items.find(
        (item) =>
          item.id === id &&
          item.condominiumId === condominiumId &&
          item.authorId === authorId,
      );
      if (!found) return null;
      found.status = "CLOSED";
      return toDto(found, now);
    },
    async updateByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      data,
      now,
    }) {
      const found = items.find(
        (item) =>
          item.id === id &&
          item.condominiumId === condominiumId &&
          item.authorId === authorId,
      );
      if (!found) return null;
      if (data.title !== undefined) found.title = data.title;
      if (data.description !== undefined) found.description = data.description;
      if (data.condition !== undefined) found.condition = data.condition;
      if (data.priceCents !== undefined) found.priceCents = data.priceCents;
      return toDto(found, now);
    },
  };

  return { items, repository };
}

describe("classifieds service", () => {
  it("validates SALE vs DONATION rules and max 3 photos", async () => {
    const { repository } = createFakeClassifiedsRepo();
    const fixedNow = new Date("2026-05-01T12:00:00Z");
    const service = createClassifiedsService(repository, () => fixedNow);
    const actor = makeActor({
      userId: "user-1",
      condominiumId: "condo-1",
    });

    const sale = await service.createClassified({
      actor,
      input: {
        kind: "SALE",
        title: "Cadeira ergonômica",
        description: "Em ótimo estado de conservação.",
        condition: "USED",
        priceCents: 35000,
        photos: ["https://cdn.test/a.webp"],
      },
    });
    expect(sale.kind).toBe("SALE");
    expect(sale.priceCents).toBe(35000);
    expect(sale.expiresAt).toBe("2026-05-16T12:00:00.000Z");

    const donation = await service.createClassified({
      actor,
      input: {
        kind: "DONATION",
        title: "Livros infantis",
        description: "Coleção completa para retirada.",
        condition: "USED",
        priceCents: 0,
      },
    });
    expect(donation.kind).toBe("DONATION");
    expect(donation.priceCents).toBe(0);

    await expect(
      service.createClassified({
        actor,
        input: {
          kind: "SALE",
          title: "Item sem preço",
          description: "Descrição válida",
          condition: "NEW",
          priceCents: 0,
        },
      }),
    ).rejects.toThrow(ZodError);

    await expect(
      service.createClassified({
        actor,
        input: {
          kind: "DONATION",
          title: "Doação com preço",
          description: "Descrição válida",
          condition: "NEW",
          priceCents: 1000,
        },
      }),
    ).rejects.toThrow(ZodError);

    await expect(
      service.createClassified({
        actor,
        input: {
          kind: "SALE",
          title: "Item com 4 fotos",
          description: "Descrição válida",
          condition: "USED",
          priceCents: 5000,
          photos: [
            "https://cdn.test/1.webp",
            "https://cdn.test/2.webp",
            "https://cdn.test/3.webp",
            "https://cdn.test/4.webp",
          ],
        },
      }),
    ).rejects.toThrow(ZodError);
  });

  it("filters out expired items, closed items, and other condominiums, and supports +15 day renewal by author", async () => {
    const { items, repository } = createFakeClassifiedsRepo();
    let currentTime = new Date("2026-05-01T12:00:00Z");
    const service = createClassifiedsService(repository, () => currentTime);

    const author = makeActor({ userId: "user-1", condominiumId: "condo-1" });
    const otherResident = makeActor({
      userId: "user-2",
      condominiumId: "condo-1",
    });
    const otherCondoResident = makeActor({
      userId: "user-3",
      condominiumId: "condo-2",
    });

    const created = await service.createClassified({
      actor: author,
      input: {
        kind: "SALE",
        title: "Bicicleta infantil",
        description: "Aro 16 com rodinhas.",
        condition: "USED",
        priceCents: 20000,
      },
    });

    await service.createClassified({
      actor: otherCondoResident,
      input: {
        kind: "DONATION",
        title: "Mesa de centro",
        description: "Retirar na portaria.",
        condition: "USED",
        priceCents: 0,
      },
    });

    // Active listing in condo-1 excludes condo-2
    const activeBefore = await service.listActiveClassifieds({
      actor: otherResident,
    });
    expect(activeBefore).toHaveLength(1);
    expect(activeBefore[0]?.id).toBe(created.id);

    // Advance 16 days -> expired item disappears from active listing
    currentTime = new Date("2026-05-17T12:00:00Z");
    const activeAfterExpiry = await service.listActiveClassifieds({
      actor: otherResident,
    });
    expect(activeAfterExpiry).toHaveLength(0);

    // Another resident cannot renew someone else's item
    await expect(
      service.renewClassified({ actor: otherResident, id: created.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Simulate RESERVED state before expiration; renewal restores AVAILABLE + 15 days
    const stored = items.find((i) => i.id === created.id);
    if (stored) {
      stored.status = "RESERVED";
    }

    const renewed = await service.renewClassified({
      actor: author,
      id: created.id,
    });
    expect(renewed.status).toBe("AVAILABLE");
    expect(renewed.isExpired).toBe(false);
    expect(renewed.expiresAt).toBe("2026-06-01T12:00:00.000Z");

    const activeAfterRenew = await service.listActiveClassifieds({
      actor: otherResident,
    });
    expect(activeAfterRenew).toHaveLength(1);

    // Closed items cannot be renewed
    await service.closeClassified({ actor: author, id: created.id });
    await expect(
      service.renewClassified({ actor: author, id: created.id }),
    ).rejects.toMatchObject({ code: "CLASSIFIED_CLOSED", statusCode: 409 });
  });

  it("blocks publishing classifieds when actor has no WhatsApp", async () => {
    const { repository } = createFakeClassifiedsRepo();
    const service = createClassifiedsService(repository);
    const authorWithoutWhatsapp: ApprovedMembershipContext = {
      ...makeActor({ userId: "no-wpp", condominiumId: "condo-1" }),
      user: {
        id: "no-wpp",
        email: "no-wpp@test.com",
        fullName: "Sem WhatsApp",
        whatsappMasked: "",
      },
    };

    await expect(
      service.createClassified({
        actor: authorWithoutWhatsapp,
        input: {
          kind: "SALE",
          title: "Cadeira ergonômica",
          description: "Em ótimo estado",
          condition: "GOOD",
          priceCents: 25000,
          photos: [],
        },
      }),
    ).rejects.toMatchObject({
      code: "WHATSAPP_REQUIRED",
      statusCode: 400,
    });
  });
});
