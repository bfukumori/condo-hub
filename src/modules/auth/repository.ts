import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { SafeMembership, SafeUser } from "@/shared/security/guards";

export interface AuthUserRecord extends SafeUser {
  passwordHash: string | null;
  googleId: string | null;
  memberships: SafeMembership[];
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserByGoogleId(googleId: string): Promise<AuthUserRecord | null>;
  findSafeUserWithMemberships(
    userId: string,
  ): Promise<{ user: SafeUser; memberships: SafeMembership[] } | null>;
  createEmailUser(input: {
    email: string;
    fullName: string;
    passwordHash: string;
    whatsappEncrypted: string;
    whatsappMasked: string;
  }): Promise<AuthUserRecord>;
  updateUserWhatsapp(input: {
    userId: string;
    whatsappEncrypted: string;
    whatsappMasked: string;
  }): Promise<AuthUserRecord>;
  upsertGoogleUser(input: {
    googleId: string;
    email: string;
    fullName: string;
  }): Promise<AuthUserRecord>;
}

const userWithMembershipsSelect = {
  id: true,
  email: true,
  fullName: true,
  whatsappMasked: true,
  passwordHash: true,
  googleId: true,
  memberships: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      userId: true,
      condominiumId: true,
      block: true,
      unit: true,
      role: true,
      status: true,
      condominium: {
        select: {
          name: true,
          slug: true,
        },
      },
    },
  },
} as const;

function mapAuthUserRecord(record: {
  id: string;
  email: string;
  fullName: string;
  whatsappMasked: string;
  passwordHash: string | null;
  googleId: string | null;
  memberships: Array<{
    id: string;
    userId: string;
    condominiumId: string;
    block: string;
    unit: string;
    role: SafeMembership["role"];
    status: SafeMembership["status"];
    condominium: { name: string; slug: string };
  }>;
}): AuthUserRecord {
  return {
    id: record.id,
    email: record.email,
    fullName: record.fullName,
    whatsappMasked: record.whatsappMasked,
    passwordHash: record.passwordHash,
    googleId: record.googleId,
    memberships: record.memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      condominiumId: m.condominiumId,
      condominiumName: m.condominium.name,
      condominiumSlug: m.condominium.slug,
      block: m.block,
      unit: m.unit,
      role: m.role,
      status: m.status,
    })),
  };
}

export function createAuthRepository(db?: PrismaClient): AuthRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async findUserByEmail(email) {
      const record = await prisma.user.findUnique({
        where: { email },
        select: userWithMembershipsSelect,
      });
      return record ? mapAuthUserRecord(record) : null;
    },

    async findUserByGoogleId(googleId) {
      const record = await prisma.user.findUnique({
        where: { googleId },
        select: userWithMembershipsSelect,
      });
      return record ? mapAuthUserRecord(record) : null;
    },

    async findSafeUserWithMemberships(userId) {
      const record = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          whatsappMasked: true,
          memberships: userWithMembershipsSelect.memberships,
        },
      });
      if (!record) {
        return null;
      }
      const mapped = mapAuthUserRecord({
        ...record,
        passwordHash: null,
        googleId: null,
      });
      return {
        user: {
          id: mapped.id,
          email: mapped.email,
          fullName: mapped.fullName,
          whatsappMasked: mapped.whatsappMasked,
        },
        memberships: mapped.memberships,
      };
    },

    async createEmailUser(input) {
      const record = await prisma.user.create({
        data: {
          email: input.email,
          fullName: input.fullName,
          passwordHash: input.passwordHash,
          whatsappEncrypted: input.whatsappEncrypted,
          whatsappMasked: input.whatsappMasked,
        },
        select: userWithMembershipsSelect,
      });
      return mapAuthUserRecord(record);
    },
    async updateUserWhatsapp(input) {
      const record = await prisma.user.update({
        where: { id: input.userId },
        data: {
          whatsappEncrypted: input.whatsappEncrypted,
          whatsappMasked: input.whatsappMasked,
        },
        select: userWithMembershipsSelect,
      });
      return mapAuthUserRecord(record);
    },

    async upsertGoogleUser(input) {
      const byGoogle = await prisma.user.findUnique({
        where: { googleId: input.googleId },
        select: userWithMembershipsSelect,
      });
      if (byGoogle) {
        return mapAuthUserRecord(byGoogle);
      }

      const byEmail = await prisma.user.findUnique({
        where: { email: input.email },
        select: userWithMembershipsSelect,
      });
      if (byEmail) {
        const linked = await prisma.user.update({
          where: { id: byEmail.id },
          data: {
            googleId: input.googleId,
            fullName: byEmail.fullName || input.fullName,
          },
          select: userWithMembershipsSelect,
        });
        return mapAuthUserRecord(linked);
      }

      const created = await prisma.user.create({
        data: {
          email: input.email,
          fullName: input.fullName,
          googleId: input.googleId,
        },
        select: userWithMembershipsSelect,
      });
      return mapAuthUserRecord(created);
    },
  };
}
