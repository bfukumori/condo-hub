import type {
  GarageListingType,
  ListingStatus,
  PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { GarageAuthorDto, GarageListingDto, GarageMapDto } from "./schema";

export interface GarageRepository {
  createMap(input: {
    condominiumId: string;
    floorName: string;
    imageUrl: string;
  }): Promise<GarageMapDto>;
  listMapsByCondominium(condominiumId: string): Promise<GarageMapDto[]>;
  findMapByIdInCondominium(params: {
    mapId: string;
    condominiumId: string;
  }): Promise<GarageMapDto | null>;
  deleteMapInCondominium(params: {
    mapId: string;
    condominiumId: string;
  }): Promise<boolean>;
  createListing(input: {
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
  }): Promise<GarageListingDto>;
  listActiveListingsByCondominium(params: {
    condominiumId: string;
    type?: GarageListingType;
    mapId?: string;
  }): Promise<GarageListingDto[]>;
  listByAuthorInCondominium(params: {
    condominiumId: string;
    authorId: string;
  }): Promise<GarageListingDto[]>;
  findListingByIdInCondominium(params: {
    id: string;
    condominiumId: string;
  }): Promise<GarageListingDto | null>;
  updateListingStatusByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    status: ListingStatus;
  }): Promise<GarageListingDto | null>;
  updateListingByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    data: {
      title?: string;
      priceCents?: number | null;
      availabilityText?: string;
      notes?: string | null;
      status?: ListingStatus;
    };
  }): Promise<GarageListingDto | null>;
}

interface RawGarageListingRow {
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
  map: { floorName: string } | null;
}

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Morador";
}

function fallbackAuthor(authorId: string): GarageAuthorDto {
  return {
    id: authorId,
    firstName: "Morador",
    block: "-",
    unit: "-",
    whatsappMasked: "",
  };
}

function mapListingDto(
  row: RawGarageListingRow,
  authors: Map<string, GarageAuthorDto>,
): GarageListingDto {
  return {
    id: row.id,
    condominiumId: row.condominiumId,
    authorId: row.authorId,
    mapId: row.mapId,
    floorName: row.map?.floorName ?? null,
    type: row.type,
    title: row.title,
    priceCents: row.priceCents,
    availabilityText: row.availabilityText,
    notes: row.notes,
    pinX: row.pinX,
    pinY: row.pinY,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    author: authors.get(row.authorId) ?? fallbackAuthor(row.authorId),
  };
}

async function loadAuthorsMap(
  prisma: PrismaClient,
  condominiumId: string,
  authorIds: string[],
): Promise<Map<string, GarageAuthorDto>> {
  const uniqueIds = Array.from(new Set(authorIds));
  const map = new Map<string, GarageAuthorDto>();
  if (uniqueIds.length === 0) {
    return map;
  }

  const memberships = await prisma.membership.findMany({
    where: {
      condominiumId,
      userId: { in: uniqueIds },
    },
    select: {
      userId: true,
      block: true,
      unit: true,
      user: {
        select: {
          fullName: true,
          whatsappMasked: true,
        },
      },
    },
  });

  for (const m of memberships) {
    map.set(m.userId, {
      id: m.userId,
      firstName: extractFirstName(m.user.fullName),
      block: m.block,
      unit: m.unit,
      whatsappMasked: m.user.whatsappMasked,
    });
  }

  return map;
}

const listingInclude = {
  map: {
    select: {
      floorName: true,
    },
  },
} as const;

export function createGarageRepository(db?: PrismaClient): GarageRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async createMap(input) {
      const created = await prisma.garageMap.create({
        data: {
          condominiumId: input.condominiumId,
          floorName: input.floorName,
          imageUrl: input.imageUrl,
        },
      });
      return {
        id: created.id,
        condominiumId: created.condominiumId,
        floorName: created.floorName,
        imageUrl: created.imageUrl,
        createdAt: created.createdAt.toISOString(),
      };
    },

    async listMapsByCondominium(condominiumId) {
      const rows = await prisma.garageMap.findMany({
        where: { condominiumId },
        orderBy: { createdAt: "asc" },
      });
      return rows.map((row) => ({
        id: row.id,
        condominiumId: row.condominiumId,
        floorName: row.floorName,
        imageUrl: row.imageUrl,
        createdAt: row.createdAt.toISOString(),
      }));
    },

    async findMapByIdInCondominium({ mapId, condominiumId }) {
      const row = await prisma.garageMap.findFirst({
        where: { id: mapId, condominiumId },
      });
      if (!row) {
        return null;
      }
      return {
        id: row.id,
        condominiumId: row.condominiumId,
        floorName: row.floorName,
        imageUrl: row.imageUrl,
        createdAt: row.createdAt.toISOString(),
      };
    },

    async deleteMapInCondominium({ mapId, condominiumId }) {
      return prisma.$transaction(async (tx) => {
        await tx.garageListing.updateMany({
          where: { condominiumId, mapId },
          data: {
            mapId: null,
            pinX: null,
            pinY: null,
          },
        });

        const deleted = await tx.garageMap.deleteMany({
          where: { id: mapId, condominiumId },
        });
        return deleted.count > 0;
      });
    },

    async createListing(input) {
      const created = await prisma.garageListing.create({
        data: {
          condominiumId: input.condominiumId,
          authorId: input.authorId,
          mapId: input.mapId,
          type: input.type,
          title: input.title,
          priceCents: input.priceCents,
          availabilityText: input.availabilityText,
          notes: input.notes,
          pinX: input.pinX,
          pinY: input.pinY,
          status: "AVAILABLE",
        },
        include: listingInclude,
      });

      const authors = await loadAuthorsMap(prisma, input.condominiumId, [
        created.authorId,
      ]);
      return mapListingDto(created, authors);
    },

    async listActiveListingsByCondominium({ condominiumId, type, mapId }) {
      const rows = await prisma.garageListing.findMany({
        where: {
          condominiumId,
          status: { not: "CLOSED" },
          ...(type ? { type } : {}),
          ...(mapId ? { mapId } : {}),
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        include: listingInclude,
      });

      const authors = await loadAuthorsMap(
        prisma,
        condominiumId,
        rows.map((r) => r.authorId),
      );
      return rows.map((row) => mapListingDto(row, authors));
    },

    async listByAuthorInCondominium({ condominiumId, authorId }) {
      const rows = await prisma.garageListing.findMany({
        where: {
          condominiumId,
          authorId,
        },
        orderBy: { createdAt: "desc" },
        include: listingInclude,
      });

      const authors = await loadAuthorsMap(prisma, condominiumId, [authorId]);
      return rows.map((row) => mapListingDto(row, authors));
    },

    async findListingByIdInCondominium({ id, condominiumId }) {
      const row = await prisma.garageListing.findFirst({
        where: { id, condominiumId },
        include: listingInclude,
      });
      if (!row) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        row.authorId,
      ]);
      return mapListingDto(row, authors);
    },

    async updateListingStatusByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      status,
    }) {
      const updated = await prisma.garageListing.updateMany({
        where: {
          id,
          condominiumId,
          authorId,
        },
        data: { status },
      });

      if (updated.count === 0) {
        return null;
      }

      const refreshed = await prisma.garageListing.findFirst({
        where: { id, condominiumId },
        include: listingInclude,
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapListingDto(refreshed, authors);
    },

    async updateListingByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      data,
    }) {
      const updated = await prisma.garageListing.updateMany({
        where: {
          id,
          condominiumId,
          authorId,
        },
        data,
      });

      if (updated.count === 0) {
        return null;
      }

      const refreshed = await prisma.garageListing.findFirst({
        where: { id, condominiumId },
        include: listingInclude,
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapListingDto(refreshed, authors);
    },
  };
}
