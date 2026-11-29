import type {
  ClassifiedKind,
  ItemCondition,
  ListingStatus,
  PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { ClassifiedAuthorDto, ClassifiedItemDto } from "./schema";

export interface ClassifiedsRepository {
  create(input: {
    condominiumId: string;
    authorId: string;
    kind: ClassifiedKind;
    title: string;
    description: string;
    condition: ItemCondition;
    priceCents: number;
    photos: string[];
    expiresAt: Date;
    now: Date;
  }): Promise<ClassifiedItemDto>;
  listActiveByCondominium(params: {
    condominiumId: string;
    now: Date;
    kind?: ClassifiedKind;
    search?: string;
  }): Promise<ClassifiedItemDto[]>;
  listByAuthorInCondominium(params: {
    condominiumId: string;
    authorId: string;
    now: Date;
  }): Promise<ClassifiedItemDto[]>;
  findByIdInCondominium(params: {
    id: string;
    condominiumId: string;
    now: Date;
  }): Promise<ClassifiedItemDto | null>;
  renewByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    newExpiresAt: Date;
    now: Date;
  }): Promise<ClassifiedItemDto | null>;
  closeByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    now: Date;
  }): Promise<ClassifiedItemDto | null>;
  updateByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    data: {
      title?: string;
      description?: string;
      condition?: ItemCondition;
      priceCents?: number;
    };
    now: Date;
  }): Promise<ClassifiedItemDto | null>;
}

interface RawClassifiedRow {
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

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Morador";
}

function fallbackAuthor(authorId: string): ClassifiedAuthorDto {
  return {
    id: authorId,
    firstName: "Morador",
    block: "-",
    unit: "-",
    whatsappMasked: "",
  };
}

function mapClassifiedDto(
  row: RawClassifiedRow,
  authorMap: Map<string, ClassifiedAuthorDto>,
  now: Date,
): ClassifiedItemDto {
  return {
    id: row.id,
    condominiumId: row.condominiumId,
    authorId: row.authorId,
    kind: row.kind,
    title: row.title,
    description: row.description,
    condition: row.condition,
    priceCents: row.priceCents,
    photos: row.photos,
    status: row.status,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    isExpired: row.expiresAt.getTime() <= now.getTime(),
    author: authorMap.get(row.authorId) ?? fallbackAuthor(row.authorId),
  };
}

async function loadAuthorsMap(
  prisma: PrismaClient,
  condominiumId: string,
  authorIds: string[],
): Promise<Map<string, ClassifiedAuthorDto>> {
  const uniqueIds = Array.from(new Set(authorIds));
  const map = new Map<string, ClassifiedAuthorDto>();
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

export function createClassifiedsRepository(
  db?: PrismaClient,
): ClassifiedsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async create(input) {
      const created = await prisma.classifiedItem.create({
        data: {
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
        },
      });

      const authors = await loadAuthorsMap(prisma, input.condominiumId, [
        created.authorId,
      ]);
      return mapClassifiedDto(created, authors, input.now);
    },

    async listActiveByCondominium({ condominiumId, now, kind, search }) {
      const rows = await prisma.classifiedItem.findMany({
        where: {
          condominiumId,
          status: { not: "CLOSED" },
          expiresAt: { gt: now },
          ...(kind ? { kind } : {}),
          ...(search
            ? {
                title: {
                  contains: search,
                  mode: "insensitive",
                },
              }
            : {}),
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      });

      const authors = await loadAuthorsMap(
        prisma,
        condominiumId,
        rows.map((r) => r.authorId),
      );
      return rows.map((row) => mapClassifiedDto(row, authors, now));
    },

    async listByAuthorInCondominium({ condominiumId, authorId, now }) {
      const rows = await prisma.classifiedItem.findMany({
        where: {
          condominiumId,
          authorId,
        },
        orderBy: { createdAt: "desc" },
      });

      const authors = await loadAuthorsMap(prisma, condominiumId, [authorId]);
      return rows.map((row) => mapClassifiedDto(row, authors, now));
    },

    async findByIdInCondominium({ id, condominiumId, now }) {
      const row = await prisma.classifiedItem.findFirst({
        where: {
          id,
          condominiumId,
        },
      });
      if (!row) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        row.authorId,
      ]);
      return mapClassifiedDto(row, authors, now);
    },

    async renewByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      newExpiresAt,
      now,
    }) {
      const updated = await prisma.classifiedItem.updateMany({
        where: {
          id,
          condominiumId,
          authorId,
          status: { not: "CLOSED" },
        },
        data: {
          expiresAt: newExpiresAt,
          status: "AVAILABLE",
        },
      });

      if (updated.count === 0) {
        return null;
      }

      const refreshed = await prisma.classifiedItem.findFirst({
        where: { id, condominiumId },
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapClassifiedDto(refreshed, authors, now);
    },

    async closeByAuthorInCondominium({ id, condominiumId, authorId, now }) {
      const updated = await prisma.classifiedItem.updateMany({
        where: {
          id,
          condominiumId,
          authorId,
        },
        data: {
          status: "CLOSED",
        },
      });

      if (updated.count === 0) {
        return null;
      }

      const refreshed = await prisma.classifiedItem.findFirst({
        where: { id, condominiumId },
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapClassifiedDto(refreshed, authors, now);
    },

    async updateByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      data,
      now,
    }) {
      const updated = await prisma.classifiedItem.updateMany({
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

      const refreshed = await prisma.classifiedItem.findFirst({
        where: { id, condominiumId },
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapClassifiedDto(refreshed, authors, now);
    },
  };
}
