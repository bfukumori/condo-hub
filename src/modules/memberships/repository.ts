import type {
  MembershipRole,
  MembershipStatus,
  PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { CondominiumPublicDto, MembershipDetailDto } from "./schema";

export interface MembershipsRepository {
  listActiveCondominiums(): Promise<CondominiumPublicDto[]>;
  findActiveCondominiumBySlug(
    slug: string,
  ): Promise<CondominiumPublicDto | null>;
  findUserHasWhatsapp(userId: string): Promise<boolean>;
  findMembershipByUserAndCondominium(
    userId: string,
    condominiumId: string,
  ): Promise<MembershipDetailDto | null>;
  listMembershipsByUser(userId: string): Promise<MembershipDetailDto[]>;
  createOrResubmitPendingMembership(input: {
    userId: string;
    condominiumId: string;
    block: string;
    unit: string;
    whatsappEncrypted?: string;
    whatsappMasked?: string;
  }): Promise<MembershipDetailDto>;
  listMembershipsByCondominium(params: {
    condominiumId: string;
    status?: MembershipStatus;
  }): Promise<MembershipDetailDto[]>;
  findMembershipByIdInCondominium(params: {
    membershipId: string;
    condominiumId: string;
  }): Promise<MembershipDetailDto | null>;
  updateMembershipStatusInCondominium(params: {
    membershipId: string;
    condominiumId: string;
    status: MembershipStatus;
  }): Promise<MembershipDetailDto | null>;
}

const membershipDetailSelect = {
  id: true,
  userId: true,
  condominiumId: true,
  block: true,
  unit: true,
  role: true,
  status: true,
  createdAt: true,
  condominium: {
    select: {
      name: true,
      slug: true,
    },
  },
  user: {
    select: {
      id: true,
      fullName: true,
      email: true,
      whatsappMasked: true,
    },
  },
} as const;

function mapMembershipDetail(record: {
  id: string;
  userId: string;
  condominiumId: string;
  block: string;
  unit: string;
  role: MembershipRole;
  status: MembershipStatus;
  createdAt: Date;
  condominium: { name: string; slug: string };
  user: { id: string; fullName: string; email: string; whatsappMasked: string };
}): MembershipDetailDto {
  return {
    id: record.id,
    userId: record.userId,
    condominiumId: record.condominiumId,
    condominiumName: record.condominium.name,
    condominiumSlug: record.condominium.slug,
    block: record.block,
    unit: record.unit,
    role: record.role,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    user: {
      id: record.user.id,
      fullName: record.user.fullName,
      email: record.user.email,
      whatsappMasked: record.user.whatsappMasked,
    },
  };
}

export function createMembershipsRepository(
  db?: PrismaClient,
): MembershipsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async listActiveCondominiums() {
      return prisma.condominium.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          slug: true,
          cep: true,
          address: true,
        },
      });
    },

    async findActiveCondominiumBySlug(slug) {
      return prisma.condominium.findFirst({
        where: { slug, isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          cep: true,
          address: true,
        },
      });
    },

    async findUserHasWhatsapp(userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { whatsappEncrypted: true },
      });
      return Boolean(user && user.whatsappEncrypted.trim().length > 0);
    },

    async findMembershipByUserAndCondominium(userId, condominiumId) {
      const record = await prisma.membership.findUnique({
        where: {
          userId_condominiumId: {
            userId,
            condominiumId,
          },
        },
        select: membershipDetailSelect,
      });
      return record ? mapMembershipDetail(record) : null;
    },

    async listMembershipsByUser(userId) {
      const records = await prisma.membership.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: membershipDetailSelect,
      });
      return records.map(mapMembershipDetail);
    },

    async createOrResubmitPendingMembership(input) {
      const record = await prisma.$transaction(async (tx) => {
        if (input.whatsappEncrypted && input.whatsappMasked) {
          await tx.user.update({
            where: { id: input.userId },
            data: {
              whatsappEncrypted: input.whatsappEncrypted,
              whatsappMasked: input.whatsappMasked,
            },
          });
        }

        return tx.membership.upsert({
          where: {
            userId_condominiumId: {
              userId: input.userId,
              condominiumId: input.condominiumId,
            },
          },
          update: {
            block: input.block,
            unit: input.unit,
            status: "PENDING",
          },
          create: {
            userId: input.userId,
            condominiumId: input.condominiumId,
            block: input.block,
            unit: input.unit,
            role: "RESIDENT",
            status: "PENDING",
          },
          select: membershipDetailSelect,
        });
      });

      return mapMembershipDetail(record);
    },

    async listMembershipsByCondominium({ condominiumId, status }) {
      const records = await prisma.membership.findMany({
        where: {
          condominiumId,
          ...(status ? { status } : {}),
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        select: membershipDetailSelect,
      });
      return records.map(mapMembershipDetail);
    },

    async findMembershipByIdInCondominium({ membershipId, condominiumId }) {
      const record = await prisma.membership.findFirst({
        where: {
          id: membershipId,
          condominiumId,
        },
        select: membershipDetailSelect,
      });
      return record ? mapMembershipDetail(record) : null;
    },

    async updateMembershipStatusInCondominium({
      membershipId,
      condominiumId,
      status,
    }) {
      const updatedCount = await prisma.membership.updateMany({
        where: {
          id: membershipId,
          condominiumId,
        },
        data: {
          status,
        },
      });

      if (updatedCount.count === 0) {
        return null;
      }

      const refreshed = await prisma.membership.findFirst({
        where: {
          id: membershipId,
          condominiumId,
        },
        select: membershipDetailSelect,
      });
      return refreshed ? mapMembershipDetail(refreshed) : null;
    },
  };
}
