import type {
  PrismaClient,
  ServiceCategory,
  ServiceDirection,
  ServicePostStatus,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { ServiceAuthorDto, ServicePostDto } from "./schema";

export interface ServicesRepository {
  create(input: {
    condominiumId: string;
    authorId: string;
    direction: ServiceDirection;
    category: ServiceCategory;
    title: string;
    description: string;
    availability: string | null;
    priceCents: number | null;
  }): Promise<ServicePostDto>;
  listActiveByCondominium(params: {
    condominiumId: string;
    direction?: ServiceDirection;
    category?: ServiceCategory;
    search?: string;
  }): Promise<ServicePostDto[]>;
  listByAuthorInCondominium(params: {
    condominiumId: string;
    authorId: string;
  }): Promise<ServicePostDto[]>;
  findByIdInCondominium(params: {
    id: string;
    condominiumId: string;
  }): Promise<ServicePostDto | null>;
  updateStatusByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    status: ServicePostStatus;
  }): Promise<ServicePostDto | null>;
  updatePostByAuthorInCondominium(params: {
    id: string;
    condominiumId: string;
    authorId: string;
    data: {
      category?: ServiceCategory;
      title?: string;
      description?: string;
      availability?: string | null;
      priceCents?: number | null;
      status?: ServicePostStatus;
    };
  }): Promise<ServicePostDto | null>;
}

interface RawServicePostRow {
  id: string;
  condominiumId: string;
  authorId: string;
  direction: ServiceDirection;
  category: ServiceCategory;
  title: string;
  description: string;
  availability: string | null;
  priceCents: number | null;
  status: ServicePostStatus;
  createdAt: Date;
}

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Morador";
}

function fallbackAuthor(authorId: string): ServiceAuthorDto {
  return {
    id: authorId,
    firstName: "Morador",
    block: "-",
    unit: "-",
    whatsappMasked: "",
  };
}

function mapServicePostDto(
  row: RawServicePostRow,
  authors: Map<string, ServiceAuthorDto>,
): ServicePostDto {
  return {
    id: row.id,
    condominiumId: row.condominiumId,
    authorId: row.authorId,
    direction: row.direction,
    category: row.category,
    title: row.title,
    description: row.description,
    availability: row.availability,
    priceCents: row.priceCents,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    author: authors.get(row.authorId) ?? fallbackAuthor(row.authorId),
  };
}

async function loadAuthorsMap(
  prisma: PrismaClient,
  condominiumId: string,
  authorIds: string[],
): Promise<Map<string, ServiceAuthorDto>> {
  const uniqueIds = Array.from(new Set(authorIds));
  const map = new Map<string, ServiceAuthorDto>();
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

export function createServicesRepository(
  db?: PrismaClient,
): ServicesRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async create(input) {
      const created = await prisma.servicePost.create({
        data: {
          condominiumId: input.condominiumId,
          authorId: input.authorId,
          direction: input.direction,
          category: input.category,
          title: input.title,
          description: input.description,
          availability: input.availability,
          priceCents: input.priceCents,
          status: "ACTIVE",
        },
      });

      const authors = await loadAuthorsMap(prisma, input.condominiumId, [
        created.authorId,
      ]);
      return mapServicePostDto(created, authors);
    },

    async listActiveByCondominium({
      condominiumId,
      direction,
      category,
      search,
    }) {
      const rows = await prisma.servicePost.findMany({
        where: {
          condominiumId,
          status: "ACTIVE",
          ...(direction ? { direction } : {}),
          ...(category ? { category } : {}),
          ...(search
            ? {
                OR: [
                  { title: { contains: search, mode: "insensitive" } },
                  { description: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
      });

      const authors = await loadAuthorsMap(
        prisma,
        condominiumId,
        rows.map((r) => r.authorId),
      );
      return rows.map((row) => mapServicePostDto(row, authors));
    },

    async listByAuthorInCondominium({ condominiumId, authorId }) {
      const rows = await prisma.servicePost.findMany({
        where: {
          condominiumId,
          authorId,
        },
        orderBy: { createdAt: "desc" },
      });

      const authors = await loadAuthorsMap(prisma, condominiumId, [authorId]);
      return rows.map((row) => mapServicePostDto(row, authors));
    },

    async findByIdInCondominium({ id, condominiumId }) {
      const row = await prisma.servicePost.findFirst({
        where: { id, condominiumId },
      });
      if (!row) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        row.authorId,
      ]);
      return mapServicePostDto(row, authors);
    },

    async updateStatusByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      status,
    }) {
      const updated = await prisma.servicePost.updateMany({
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

      const refreshed = await prisma.servicePost.findFirst({
        where: { id, condominiumId },
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapServicePostDto(refreshed, authors);
    },

    async updatePostByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      data,
    }) {
      const updated = await prisma.servicePost.updateMany({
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

      const refreshed = await prisma.servicePost.findFirst({
        where: { id, condominiumId },
      });
      if (!refreshed) {
        return null;
      }

      const authors = await loadAuthorsMap(prisma, condominiumId, [
        refreshed.authorId,
      ]);
      return mapServicePostDto(refreshed, authors);
    },
  };
}
