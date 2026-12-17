import type {
  GarageLoanStatus,
  PrismaClient,
  ReservationStatus,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { ContactTargetType } from "./schema";

export interface ContactTargetRecord {
  targetType: Exclude<ContactTargetType, "RESERVATION" | "GARAGE">;
  targetId: string;
  condominiumId: string;
  title: string;
  authorId: string;
  authorFirstName: string;
  authorWhatsappEncrypted: string;
  authorWhatsappMasked: string;
}

export interface GarageContactRecord {
  id: string;
  condominiumId: string;
  title: string;
  status: GarageLoanStatus;
  requesterId: string;
  requesterFirstName: string;
  requesterWhatsappEncrypted: string;
  requesterWhatsappMasked: string;
  lenderId: string | null;
  lenderFirstName: string;
  lenderWhatsappEncrypted: string;
  lenderWhatsappMasked: string;
}

export interface ReservationContactRecord {
  reservationId: string;
  condominiumId: string;
  status: ReservationStatus;
  title: string;
  ownerId: string;
  ownerFirstName: string;
  ownerWhatsappEncrypted: string;
  ownerWhatsappMasked: string;
  requesterId: string;
  requesterFirstName: string;
  requesterWhatsappEncrypted: string;
  requesterWhatsappMasked: string;
}

export interface ContactsRepository {
  findContactTargetInCondominium(params: {
    targetType: Exclude<ContactTargetType, "RESERVATION" | "GARAGE">;
    targetId: string;
    condominiumId: string;
  }): Promise<ContactTargetRecord | null>;
  findGarageContactInCondominium(params: {
    listingId: string;
    condominiumId: string;
  }): Promise<GarageContactRecord | null>;
  findReservationContactInCondominium(params: {
    reservationId: string;
    condominiumId: string;
  }): Promise<ReservationContactRecord | null>;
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

      if (targetType === "CLASSIFIED") {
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

    async findGarageContactInCondominium({ listingId, condominiumId }) {
      const listing = await prisma.garageListing.findFirst({
        where: { id: listingId, condominiumId },
        select: {
          id: true,
          condominiumId: true,
          title: true,
          status: true,
          requesterId: true,
          lenderId: true,
        },
      });

      if (!listing) {
        return null;
      }

      const userIds = listing.lenderId
        ? [listing.requesterId, listing.lenderId]
        : [listing.requesterId];

      const memberships = await prisma.membership.findMany({
        where: {
          condominiumId,
          userId: { in: userIds },
        },
        select: {
          userId: true,
          user: {
            select: {
              fullName: true,
              whatsappEncrypted: true,
              whatsappMasked: true,
            },
          },
        },
      });

      const requesterMembership = memberships.find(
        (m) => m.userId === listing.requesterId,
      );
      const lenderMembership = listing.lenderId
        ? memberships.find((m) => m.userId === listing.lenderId)
        : undefined;

      return {
        id: listing.id,
        condominiumId: listing.condominiumId,
        title: listing.title,
        status: listing.status,
        requesterId: listing.requesterId,
        requesterFirstName: requesterMembership
          ? extractFirstName(requesterMembership.user.fullName)
          : "Vizinho",
        requesterWhatsappEncrypted:
          requesterMembership?.user.whatsappEncrypted ?? "",
        requesterWhatsappMasked: requesterMembership?.user.whatsappMasked ?? "",
        lenderId: listing.lenderId,
        lenderFirstName: lenderMembership
          ? extractFirstName(lenderMembership.user.fullName)
          : "Vizinho",
        lenderWhatsappEncrypted: lenderMembership?.user.whatsappEncrypted ?? "",
        lenderWhatsappMasked: lenderMembership?.user.whatsappMasked ?? "",
      };
    },

    async findReservationContactInCondominium({
      reservationId,
      condominiumId,
    }) {
      const reservation = await prisma.reservation.findFirst({
        where: { id: reservationId, condominiumId },
        select: {
          id: true,
          condominiumId: true,
          targetType: true,
          targetId: true,
          ownerId: true,
          requesterId: true,
          status: true,
        },
      });

      if (!reservation) {
        return null;
      }

      const [target, memberships] = await Promise.all([
        prisma.classifiedItem.findFirst({
          where: { id: reservation.targetId, condominiumId },
          select: { title: true },
        }),
        prisma.membership.findMany({
          where: {
            condominiumId,
            userId: { in: [reservation.ownerId, reservation.requesterId] },
          },
          select: {
            userId: true,
            user: {
              select: {
                fullName: true,
                whatsappEncrypted: true,
                whatsappMasked: true,
              },
            },
          },
        }),
      ]);

      const ownerMembership = memberships.find(
        (m) => m.userId === reservation.ownerId,
      );
      const requesterMembership = memberships.find(
        (m) => m.userId === reservation.requesterId,
      );

      return {
        reservationId: reservation.id,
        condominiumId: reservation.condominiumId,
        status: reservation.status,
        title: target?.title ?? "Anúncio",
        ownerId: reservation.ownerId,
        ownerFirstName: ownerMembership
          ? extractFirstName(ownerMembership.user.fullName)
          : "Vizinho",
        ownerWhatsappEncrypted: ownerMembership?.user.whatsappEncrypted ?? "",
        ownerWhatsappMasked: ownerMembership?.user.whatsappMasked ?? "",
        requesterId: reservation.requesterId,
        requesterFirstName: requesterMembership
          ? extractFirstName(requesterMembership.user.fullName)
          : "Vizinho",
        requesterWhatsappEncrypted:
          requesterMembership?.user.whatsappEncrypted ?? "",
        requesterWhatsappMasked: requesterMembership?.user.whatsappMasked ?? "",
      };
    },
  };
}
