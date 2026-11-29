import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { ContactTargetType } from "./schema";

export interface ContactTargetRecord {
  targetType: ContactTargetType;
  targetId: string;
  condominiumId: string;
  title: string;
  authorId: string;
  authorFirstName: string;
  authorWhatsappEncrypted: string;
  authorWhatsappMasked: string;
}

export interface ContactsRepository {
  findContactTargetInCondominium(params: {
    targetType: ContactTargetType;
    targetId: string;
    condominiumId: string;
  }): Promise<ContactTargetRecord | null>;
}

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Vizinho";
}

export function createContactsRepository(
  db?: PrismaClient,
): ContactsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async findContactTargetInCondominium({
      targetType,
      targetId,
      condominiumId,
    }) {
      let target: { id: string; title: string; authorId: string } | null = null;

      if (targetType === "GARAGE") {
        target = await prisma.garageListing.findFirst({
          where: { id: targetId, condominiumId },
          select: { id: true, title: true, authorId: true },
        });
      } else if (targetType === "CLASSIFIED") {
        target = await prisma.classifiedItem.findFirst({
          where: { id: targetId, condominiumId },
          select: { id: true, title: true, authorId: true },
        });
      } else {
        target = await prisma.servicePost.findFirst({
          where: { id: targetId, condominiumId },
          select: { id: true, title: true, authorId: true },
        });
      }

      if (!target) {
        return null;
      }

      const membership = await prisma.membership.findFirst({
        where: {
          condominiumId,
          userId: target.authorId,
        },
        select: {
          user: {
            select: {
              fullName: true,
              whatsappEncrypted: true,
              whatsappMasked: true,
            },
          },
        },
      });

      if (!membership) {
        return null;
      }

      return {
        targetType,
        targetId: target.id,
        condominiumId,
        title: target.title,
        authorId: target.authorId,
        authorFirstName: extractFirstName(membership.user.fullName),
        authorWhatsappEncrypted: membership.user.whatsappEncrypted,
        authorWhatsappMasked: membership.user.whatsappMasked,
      };
    },
  };
}
