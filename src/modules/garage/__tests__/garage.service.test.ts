import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type {
  GarageListingType,
  ListingStatus,
} from "@/generated/prisma/client";
import type {
  ApprovedMembershipContext,
  CondominiumAdminContext,
} from "@/shared/security/guards";
import type { GarageRepository } from "../repository";
import {
  createGarageListingInputSchema,
  type GarageListingDto,
  type GarageMapDto,
} from "../schema";
import { createGarageService } from "../service";

interface StoredListing {
  id: string;
  condominiumId: string;
  authorId: string;
  mapId: string | null;
  type: GarageListingType;
  title: string;
  priceCents: number | null;
  availabilityText: string;
  notes: string | null;
  pinX: number | null;
  pinY: number | null;
  status: ListingStatus;
  createdAt: Date;
}

function makeActor(params: {
  userId: string;
  condominiumId: string;
  role?: "RESIDENT" | "ADMIN";
}): ApprovedMembershipContext | CondominiumAdminContext {
  return {
    condominiumId: params.condominiumId,
    user: {
      id: params.userId,
      email: `${params.userId}@test.com`,
      fullName: "Carlos Souza",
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
      role: params.role ?? "RESIDENT",
      status: "APPROVED",
    },
  };
}

function createFakeGarageRepo() {
  const maps: GarageMapDto[] = [];
  const listings: StoredListing[] = [];
  let seq = 1;

  function toListingDto(row: StoredListing): GarageListingDto {
    const map = row.mapId ? maps.find((m) => m.id === row.mapId) : null;
    return {
      ...row,
      floorName: map?.floorName ?? null,
      createdAt: row.createdAt.toISOString(),
      author: {
        id: row.authorId,
        firstName: "Carlos",
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**89",
      },
    };
  }

  const repository: GarageRepository = {
    async createMap(input) {
      seq += 1;
      const created: GarageMapDto = {
        id: `10000000-0000-4000-8000-00000000000${seq}`,
        condominiumId: input.condominiumId,
        floorName: input.floorName,
        imageUrl: input.imageUrl,
        createdAt: new Date().toISOString(),
      };
      maps.push(created);
      return created;
    },
    async listMapsByCondominium(condominiumId) {
      return maps.filter((m) => m.condominiumId === condominiumId);
    },
    async findMapByIdInCondominium({ mapId, condominiumId }) {
      return (
        maps.find((m) => m.id === mapId && m.condominiumId === condominiumId) ??
        null
      );
    },
    async deleteMapInCondominium({ mapId, condominiumId }) {
      const idx = maps.findIndex(
        (m) => m.id === mapId && m.condominiumId === condominiumId,
      );
      if (idx === -1) return false;
      maps.splice(idx, 1);
      for (const l of listings) {
        if (l.condominiumId === condominiumId && l.mapId === mapId) {
          l.mapId = null;
          l.pinX = null;
          l.pinY = null;
        }
      }
      return true;
    },
    async createListing(input) {
      seq += 1;
      const created: StoredListing = {
        id: `20000000-0000-4000-8000-00000000000${seq}`,
        ...input,
        status: "AVAILABLE",
        createdAt: new Date(),
      };
      listings.push(created);
      return toListingDto(created);
    },
    async listActiveListingsByCondominium({ condominiumId, type, mapId }) {
      return listings
        .filter((l) => {
          if (l.condominiumId !== condominiumId) return false;
          if (l.status === "CLOSED") return false;
          if (type && l.type !== type) return false;
          if (mapId && l.mapId !== mapId) return false;
          return true;
        })
        .map(toListingDto);
    },
    async listByAuthorInCondominium({ condominiumId, authorId }) {
      return listings
        .filter(
          (l) => l.condominiumId === condominiumId && l.authorId === authorId,
        )
        .map(toListingDto);
    },
    async findListingByIdInCondominium({ id, condominiumId }) {
      const found = listings.find(
        (l) => l.id === id && l.condominiumId === condominiumId,
      );
      return found ? toListingDto(found) : null;
    },
    async updateListingStatusByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      status,
    }) {
      const found = listings.find(
        (l) =>
          l.id === id &&
          l.condominiumId === condominiumId &&
          l.authorId === authorId,
      );
      if (!found) return null;
      found.status = status;
      return toListingDto(found);
    },
    async updateListingByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      data,
    }) {
      const found = listings.find(
        (l) =>
          l.id === id &&
          l.condominiumId === condominiumId &&
          l.authorId === authorId,
      );
      if (!found) return null;
      if (data.title !== undefined) found.title = data.title;
      if (data.priceCents !== undefined) found.priceCents = data.priceCents;
      if (data.availabilityText !== undefined)
        found.availabilityText = data.availabilityText;
      if (data.notes !== undefined) found.notes = data.notes;
      if (data.status !== undefined) found.status = data.status;
      return toListingDto(found);
    },
  };

  return { maps, listings, repository };
}

describe("garage schemas and service", () => {
  it("validates normalized pinX and pinY coordinates between 0.0 and 1.0", () => {
    const valid = createGarageListingInputSchema.parse({
      type: "MONTHLY",
      title: "Vaga 12 Subsolo 1",
      priceCents: 25000,
      availabilityText: "Imediato",
      mapId: "10000000-0000-4000-8000-000000000001",
      pinX: 0,
      pinY: 1,
    });
    expect(valid.pinX).toBe(0);
    expect(valid.pinY).toBe(1);

    expect(() =>
      createGarageListingInputSchema.parse({
        type: "MONTHLY",
        title: "Vaga inválida X < 0",
        priceCents: 25000,
        availabilityText: "Imediato",
        mapId: "10000000-0000-4000-8000-000000000001",
        pinX: -0.01,
        pinY: 0.5,
      }),
    ).toThrow(ZodError);

    expect(() =>
      createGarageListingInputSchema.parse({
        type: "MONTHLY",
        title: "Vaga inválida Y > 1",
        priceCents: 25000,
        availabilityText: "Imediato",
        mapId: "10000000-0000-4000-8000-000000000001",
        pinX: 0.5,
        pinY: 1.05,
      }),
    ).toThrow(ZodError);

    expect(() =>
      createGarageListingInputSchema.parse({
        type: "MONTHLY",
        title: "Mapa sem pino",
        priceCents: 25000,
        availabilityText: "Imediato",
        mapId: "10000000-0000-4000-8000-000000000001",
      }),
    ).toThrow(ZodError);

    expect(() =>
      createGarageListingInputSchema.parse({
        type: "LOAN",
        title: "Empréstimo com valor",
        priceCents: 5000,
        availabilityText: "Finais de semana",
      }),
    ).toThrow(ZodError);
  });

  it("isolates garage maps and listings by condominiumId and manages status transitions", async () => {
    const { repository } = createFakeGarageRepo();
    const service = createGarageService(repository);

    const adminCondoA = makeActor({
      userId: "admin-a",
      condominiumId: "condo-a",
      role: "ADMIN",
    });
    const residentCondoA = makeActor({
      userId: "res-a",
      condominiumId: "condo-a",
    });
    const residentCondoB = makeActor({
      userId: "res-b",
      condominiumId: "condo-b",
    });

    const mapA = await service.createMap({
      actor: adminCondoA,
      input: {
        floorName: "Subsolo 1",
        imageUrl: "https://cdn.test/subsolo1.webp",
      },
    });

    // Condo B resident cannot see Condo A maps or pin a listing on Condo A's map
    expect(await service.listMaps({ actor: residentCondoB })).toHaveLength(0);
    await expect(
      service.createListing({
        actor: residentCondoB,
        input: {
          type: "DAILY",
          title: "Vaga cruzada",
          priceCents: 3000,
          availabilityText: "Hoje",
          mapId: mapA.id,
          pinX: 0.4,
          pinY: 0.6,
        },
      }),
    ).rejects.toMatchObject({ code: "GARAGE_MAP_NOT_FOUND", statusCode: 404 });

    // Condo A resident creates listing pinned on mapA
    const listingA = await service.createListing({
      actor: residentCondoA,
      input: {
        type: "MONTHLY",
        title: "Vaga 15 coberta",
        priceCents: 30000,
        availabilityText: "Disponível já",
        mapId: mapA.id,
        pinX: 0.45,
        pinY: 0.72,
      },
    });
    expect(listingA.floorName).toBe("Subsolo 1");
    expect(listingA.status).toBe("AVAILABLE");

    // Condo B cannot list or mutate Condo A's listing
    expect(
      await service.listActiveListings({ actor: residentCondoB }),
    ).toHaveLength(0);
    await expect(
      service.updateListingStatus({
        actor: residentCondoB,
        id: listingA.id,
        input: { status: "CLOSED" },
      }),
    ).rejects.toMatchObject({
      code: "GARAGE_LISTING_NOT_FOUND",
      statusCode: 404,
    });

    // Author transitions AVAILABLE -> RESERVED -> CLOSED
    const reserved = await service.updateListingStatus({
      actor: residentCondoA,
      id: listingA.id,
      input: { status: "RESERVED" },
    });
    expect(reserved.status).toBe("RESERVED");

    const closed = await service.updateListingStatus({
      actor: residentCondoA,
      id: listingA.id,
      input: { status: "CLOSED" },
    });
    expect(closed.status).toBe("CLOSED");
    expect(
      await service.listActiveListings({ actor: residentCondoA }),
    ).toHaveLength(0);
  });
});
