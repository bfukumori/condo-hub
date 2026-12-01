import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import {
  type BrandConfig,
  parseBrandConfig,
} from "@/shared/theme/brand-config";
import type { CondominiumAdminDto } from "./schema";

export interface CondominiumsRepository {
  listAll(): Promise<CondominiumAdminDto[]>;
  findBySlug(slug: string): Promise<CondominiumAdminDto | null>;
  findById(id: string): Promise<CondominiumAdminDto | null>;
  create(input: {
    name: string;
    slug: string;
    cep: string;
    address: string;
    brandConfig: BrandConfig;
    initialAdminUserId?: string;
    initialAdminBlock?: string;
    initialAdminUnit?: string;
    initialAdminWhatsappEncrypted?: string;
    initialAdminWhatsappMasked?: string;
  }): Promise<CondominiumAdminDto>;
  update(input: {
    id: string;
    name?: string;
    cep?: string;
    address?: string;
    isActive?: boolean;
    brandConfig?: BrandConfig;
  }): Promise<CondominiumAdminDto | null>;
}

function toJsonBrandConfig(config: BrandConfig): Prisma.InputJsonValue {
  return {
    primaryColor: config.primaryColor,
    accentColor: config.accentColor,
    ...(config.displayName ? { displayName: config.displayName } : {}),
    ...(config.logoUrl ? { logoUrl: config.logoUrl } : {}),
  };
}

function mapCondominiumDto(row: {
  id: string;
  name: string;
  slug: string;
  cep: string;
  address: string;
  isActive: boolean;
  brandConfig: unknown;
  createdAt: Date;
  memberships: Array<{ status: string }>;
}): CondominiumAdminDto {
  const pendingCount = row.memberships.filter(
    (m) => m.status === "PENDING",
  ).length;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    cep: row.cep,
    address: row.address,
    isActive: row.isActive,
    brandConfig: parseBrandConfig(row.brandConfig),
    createdAt: row.createdAt.toISOString(),
    membersCount: row.memberships.length,
    pendingCount,
  };
}

const condominiumSelect = {
  id: true,
  name: true,
  slug: true,
  cep: true,
  address: true,
  isActive: true,
  brandConfig: true,
  createdAt: true,
  memberships: {
    select: { status: true },
  },
} as const;

export function createCondominiumsRepository(
  db?: PrismaClient,
): CondominiumsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async listAll() {
      const rows = await prisma.condominium.findMany({
        orderBy: { createdAt: "desc" },
        select: condominiumSelect,
      });
      return rows.map(mapCondominiumDto);
    },

    async findBySlug(slug) {
      const row = await prisma.condominium.findUnique({
        where: { slug },
        select: condominiumSelect,
      });
      return row ? mapCondominiumDto(row) : null;
    },

    async findById(id) {
      const row = await prisma.condominium.findUnique({
        where: { id },
        select: condominiumSelect,
      });
      return row ? mapCondominiumDto(row) : null;
    },

    async create(input) {
      const created = await prisma.$transaction(async (tx) => {
        const condo = await tx.condominium.create({
          data: {
            name: input.name,
            slug: input.slug,
            cep: input.cep,
            address: input.address,
            brandConfig: toJsonBrandConfig(input.brandConfig),
            isActive: true,
          },
          select: { id: true },
        });

        if (input.initialAdminUserId) {
          if (
            input.initialAdminWhatsappEncrypted &&
            input.initialAdminWhatsappMasked
          ) {
            await tx.user.update({
              where: { id: input.initialAdminUserId },
              data: {
                whatsappEncrypted: input.initialAdminWhatsappEncrypted,
                whatsappMasked: input.initialAdminWhatsappMasked,
              },
            });
          }

          await tx.membership.create({
            data: {
              userId: input.initialAdminUserId,
              condominiumId: condo.id,
              block: input.initialAdminBlock ?? "Administração",
              unit: input.initialAdminUnit ?? "001",
              role: "ADMIN",
              status: "APPROVED",
            },
          });
        }

        return tx.condominium.findUniqueOrThrow({
          where: { id: condo.id },
          select: condominiumSelect,
        });
      });

      return mapCondominiumDto(created);
    },

    async update(input) {
      const updated = await prisma.condominium.update({
        where: { id: input.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.cep !== undefined ? { cep: input.cep } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.brandConfig !== undefined
            ? { brandConfig: toJsonBrandConfig(input.brandConfig) }
            : {}),
        },
        select: condominiumSelect,
      });
      return mapCondominiumDto(updated);
    },
  };
}
