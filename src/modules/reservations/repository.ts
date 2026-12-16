import type {
  ListingStatus,
  PrismaClient,
  ReservationStatus,
  ReservationTargetType,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import { AppError } from "@/shared/http/errors";
import type {
  ReservationDetailDto,
  ReservationParticipantDto,
  UserReservationsDto,
} from "./schema";

export interface ReservationsRepository {
  createAtomicReservation(params: {
    condominiumId: string;
    targetType: ReservationTargetType;
    targetId: string;
    requesterId: string;
    now: Date;
    mapId?: string | null;
    pinX?: number | null;
    pinY?: number | null;
  }): Promise<ReservationDetailDto>;
  updateAtomicReservationStatus(params: {
    reservationId: string;
    condominiumId: string;
    actorUserId: string;
    action: "CONFIRM" | "CANCEL";
    completeListing: boolean;
  }): Promise<ReservationDetailDto>;
  listForUserInCondominium(params: {
    condominiumId: string;
    userId: string;
  }): Promise<UserReservationsDto>;
}

interface TargetMeta {
  title: string;
  status: ListingStatus;
  mapId?: string | null;
  floorName?: string | null;
  pinX?: number | null;
  pinY?: number | null;
}

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Morador";
}

function fallbackParticipant(id: string): ReservationParticipantDto {
  return {
    id,
    firstName: "Morador",
    block: "-",
    unit: "-",
    whatsappMasked: "",
  };
}

async function loadParticipantsMap(
  prisma: PrismaClient,
  condominiumId: string,
  userIds: string[],
): Promise<Map<string, ReservationParticipantDto>> {
  const uniqueIds = Array.from(new Set(userIds));
  const map = new Map<string, ReservationParticipantDto>();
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

async function loadTargetMetaMap(
  prisma: PrismaClient,
  condominiumId: string,
  rows: Array<{ targetType: ReservationTargetType; targetId: string }>,
): Promise<Map<string, TargetMeta>> {
  const classifiedIds = rows
    .filter((r) => r.targetType === "CLASSIFIED")
    .map((r) => r.targetId);
  const garageIds = rows
    .filter((r) => r.targetType === "GARAGE")
    .map((r) => r.targetId);

  const [classifieds, garages] = await Promise.all([
    classifiedIds.length > 0
      ? prisma.classifiedItem.findMany({
          where: { condominiumId, id: { in: classifiedIds } },
          select: { id: true, title: true, status: true },
        })
      : Promise.resolve([]),
    garageIds.length > 0
      ? prisma.garageListing.findMany({
          where: { condominiumId, id: { in: garageIds } },
          select: {
            id: true,
            title: true,
            status: true,
            mapId: true,
            pinX: true,
            pinY: true,
            map: {
              select: {
                floorName: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const map = new Map<string, TargetMeta>();
  for (const item of classifieds) {
    map.set(`CLASSIFIED:${item.id}`, {
      title: item.title,
      status: item.status,
    });
  }
  for (const item of garages) {
    map.set(`GARAGE:${item.id}`, {
      title: item.title,
      status: item.status,
      mapId: item.mapId,
      floorName: item.map?.floorName ?? null,
      pinX: item.pinX,
      pinY: item.pinY,
    });
  }
  return map;
}

function toDetailDto(
  row: {
    id: string;
    condominiumId: string;
    targetType: ReservationTargetType;
    targetId: string;
    requesterId: string;
    ownerId: string;
    status: ReservationStatus;
    createdAt: Date;
  },
  participants: Map<string, ReservationParticipantDto>,
  targets: Map<string, TargetMeta>,
): ReservationDetailDto {
  const meta = targets.get(`${row.targetType}:${row.targetId}`);
  return {
    id: row.id,
    condominiumId: row.condominiumId,
    targetType: row.targetType,
    targetId: row.targetId,
    targetTitle: meta?.title ?? "Anúncio",
    targetStatus: meta?.status ?? "AVAILABLE",
    ...(meta?.mapId !== undefined ? { targetMapId: meta.mapId } : {}),
    ...(meta?.floorName !== undefined
      ? { targetFloorName: meta.floorName }
      : {}),
    ...(meta?.pinX !== undefined ? { targetPinX: meta.pinX } : {}),
    ...(meta?.pinY !== undefined ? { targetPinY: meta.pinY } : {}),
    requesterId: row.requesterId,
    ownerId: row.ownerId,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    requester:
      participants.get(row.requesterId) ?? fallbackParticipant(row.requesterId),
    owner: participants.get(row.ownerId) ?? fallbackParticipant(row.ownerId),
  };
}

export function createReservationsRepository(
  db?: PrismaClient,
): ReservationsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async createAtomicReservation({
      condominiumId,
      targetType,
      targetId,
      requesterId,
      now,
      mapId,
      pinX,
      pinY,
    }) {
      const created = await prisma.$transaction(async (tx) => {
        let ownerId: string;
        let targetTitle: string;
        let targetMapId: string | null = null;
        let targetFloorName: string | null = null;
        let targetPinX: number | null = null;
        let targetPinY: number | null = null;

        if (targetType === "CLASSIFIED") {
          const item = await tx.classifiedItem.findFirst({
            where: { id: targetId, condominiumId },
            select: {
              id: true,
              authorId: true,
              title: true,
              status: true,
              expiresAt: true,
            },
          });

          if (!item) {
            throw new AppError(
              "TARGET_NOT_FOUND",
              404,
              "Anúncio não encontrado.",
            );
          }
          if (item.authorId === requesterId) {
            throw new AppError(
              "CANNOT_RESERVE_OWN_ITEM",
              400,
              "Você não pode reservar o próprio anúncio.",
            );
          }
          if (item.expiresAt.getTime() <= now.getTime()) {
            throw new AppError("ITEM_EXPIRED", 409, "Este anúncio já expirou.");
          }
          if (item.status !== "AVAILABLE") {
            throw new AppError(
              "ITEM_NOT_AVAILABLE",
              409,
              "Este item não está mais disponível para reserva.",
            );
          }

          const updated = await tx.classifiedItem.updateMany({
            where: {
              id: targetId,
              condominiumId,
              status: "AVAILABLE",
              expiresAt: { gt: now },
            },
            data: { status: "RESERVED" },
          });

          if (updated.count === 0) {
            throw new AppError(
              "ITEM_NOT_AVAILABLE",
              409,
              "Este item acabou de ser reservado por outro morador.",
            );
          }

          ownerId = item.authorId;
          targetTitle = item.title;
        } else {
          const listing = await tx.garageListing.findFirst({
            where: { id: targetId, condominiumId },
            select: {
              id: true,
              authorId: true,
              title: true,
              type: true,
              status: true,
            },
          });

          if (!listing) {
            throw new AppError(
              "TARGET_NOT_FOUND",
              404,
              "Pedido não encontrado.",
            );
          }
          if (listing.authorId === requesterId) {
            throw new AppError(
              "CANNOT_RESERVE_OWN_ITEM",
              400,
              "Você não pode aceitar a própria solicitação.",
            );
          }
          if (listing.status !== "AVAILABLE") {
            throw new AppError(
              "ITEM_NOT_AVAILABLE",
              409,
              "Este pedido já recebeu uma oferta de vaga.",
            );
          }

          if (
            mapId &&
            pinX !== undefined &&
            pinX !== null &&
            pinY !== undefined &&
            pinY !== null
          ) {
            const garageMap = await tx.garageMap.findFirst({
              where: { id: mapId, condominiumId },
              select: { id: true, floorName: true },
            });
            if (!garageMap) {
              throw new AppError(
                "GARAGE_MAP_NOT_FOUND",
                404,
                "Planta de pavimento não encontrada neste condomínio.",
              );
            }
            targetMapId = garageMap.id;
            targetFloorName = garageMap.floorName;
            targetPinX = pinX;
            targetPinY = pinY;
          }

          const updated = await tx.garageListing.updateMany({
            where: {
              id: targetId,
              condominiumId,
              status: "AVAILABLE",
            },
            data: {
              status: "RESERVED",
              ...(targetMapId && targetPinX !== null && targetPinY !== null
                ? {
                    mapId: targetMapId,
                    pinX: targetPinX,
                    pinY: targetPinY,
                  }
                : {}),
            },
          });

          if (updated.count === 0) {
            throw new AppError(
              "ITEM_NOT_AVAILABLE",
              409,
              "Esta vaga acabou de ser reservada por outro morador.",
            );
          }

          ownerId = listing.authorId;
          targetTitle = listing.title;
        }

        const reservation = await tx.reservation.create({
          data: {
            condominiumId,
            targetType,
            targetId,
            requesterId,
            ownerId,
            status: "PENDING_OWNER",
          },
        });

        return {
          reservation,
          targetTitle,
          targetMapId,
          targetFloorName,
          targetPinX,
          targetPinY,
        };
      });

      const participants = await loadParticipantsMap(prisma, condominiumId, [
        created.reservation.requesterId,
        created.reservation.ownerId,
      ]);

      const targets = new Map<string, TargetMeta>([
        [
          `${created.reservation.targetType}:${created.reservation.targetId}`,
          {
            title: created.targetTitle,
            status: "RESERVED",
            mapId: created.targetMapId,
            floorName: created.targetFloorName,
            pinX: created.targetPinX,
            pinY: created.targetPinY,
          },
        ],
      ]);

      return toDetailDto(created.reservation, participants, targets);
    },

    async updateAtomicReservationStatus({
      reservationId,
      condominiumId,
      actorUserId,
      action,
      completeListing,
    }) {
      const updatedReservation = await prisma.$transaction(async (tx) => {
        const reservation = await tx.reservation.findFirst({
          where: { id: reservationId, condominiumId },
        });

        if (!reservation) {
          throw new AppError(
            "RESERVATION_NOT_FOUND",
            404,
            "Reserva não encontrada neste condomínio.",
          );
        }

        const isOwner = reservation.ownerId === actorUserId;
        const isRequester = reservation.requesterId === actorUserId;

        if (action === "CONFIRM" && !isOwner) {
          throw new AppError(
            "FORBIDDEN",
            403,
            "Apenas o anunciante pode confirmar esta reserva.",
          );
        }

        if (action === "CANCEL" && !isOwner && !isRequester) {
          throw new AppError(
            "FORBIDDEN",
            403,
            "Você não tem permissão para cancelar esta reserva.",
          );
        }

        if (reservation.status === "CANCELLED") {
          throw new AppError(
            "RESERVATION_ALREADY_CANCELLED",
            409,
            "Esta reserva já foi cancelada.",
          );
        }

        if (action === "CANCEL") {
          if (!isOwner) {
            const target =
              reservation.targetType === "CLASSIFIED"
                ? await tx.classifiedItem.findFirst({
                    where: { id: reservation.targetId, condominiumId },
                    select: { status: true },
                  })
                : await tx.garageListing.findFirst({
                    where: { id: reservation.targetId, condominiumId },
                    select: { status: true },
                  });

            if (target?.status === "CLOSED") {
              throw new AppError(
                "RESERVATION_ALREADY_CLOSED",
                409,
                "Esta reserva já foi concluída e não pode ser cancelada.",
              );
            }
          }

          const cancelled = await tx.reservation.update({
            where: { id: reservation.id },
            data: { status: "CANCELLED" },
          });

          if (reservation.targetType === "CLASSIFIED") {
            await tx.classifiedItem.updateMany({
              where: {
                id: reservation.targetId,
                condominiumId,
                status: "RESERVED",
              },
              data: { status: "AVAILABLE" },
            });
          } else {
            await tx.garageListing.updateMany({
              where: {
                id: reservation.targetId,
                condominiumId,
                status: "RESERVED",
              },
              data: {
                status: "AVAILABLE",
                mapId: null,
                pinX: null,
                pinY: null,
              },
            });
          }

          return cancelled;
        }

        const confirmed = await tx.reservation.update({
          where: { id: reservation.id },
          data: { status: "CONFIRMED" },
        });

        if (completeListing) {
          if (reservation.targetType === "CLASSIFIED") {
            await tx.classifiedItem.updateMany({
              where: { id: reservation.targetId, condominiumId },
              data: { status: "CLOSED" },
            });
          } else {
            await tx.garageListing.updateMany({
              where: { id: reservation.targetId, condominiumId },
              data: { status: "CLOSED" },
            });
          }
        }

        return confirmed;
      });

      const [participants, targets] = await Promise.all([
        loadParticipantsMap(prisma, condominiumId, [
          updatedReservation.requesterId,
          updatedReservation.ownerId,
        ]),
        loadTargetMetaMap(prisma, condominiumId, [updatedReservation]),
      ]);

      return toDetailDto(updatedReservation, participants, targets);
    },

    async listForUserInCondominium({ condominiumId, userId }) {
      const rows = await prisma.reservation.findMany({
        where: {
          condominiumId,
          OR: [{ ownerId: userId }, { requesterId: userId }],
        },
        orderBy: { createdAt: "desc" },
      });

      const participantIds = rows.flatMap((r) => [r.requesterId, r.ownerId]);
      const [participants, targets] = await Promise.all([
        loadParticipantsMap(prisma, condominiumId, participantIds),
        loadTargetMetaMap(prisma, condominiumId, rows),
      ]);

      const incoming: ReservationDetailDto[] = [];
      const outgoing: ReservationDetailDto[] = [];

      for (const row of rows) {
        const dto = toDetailDto(row, participants, targets);
        if (row.ownerId === userId) {
          incoming.push(dto);
        }
        if (row.requesterId === userId) {
          outgoing.push(dto);
        }
      }

      return { incoming, outgoing };
    },
  };
}
