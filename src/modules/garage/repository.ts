import type { GarageLoanStatus, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import { AppError } from "@/shared/http/errors";
import type {
  CancelledGarageLoanResult,
  GarageListingDto,
  GarageMapDto,
  GarageParticipantDto,
} from "./schema";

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
    requesterId: string;
    title: string;
    availabilityText: string;
    notes: string | null;
  }): Promise<GarageListingDto>;
  listVisibleBoardLoans(params: {
    condominiumId: string;
    viewerUserId: string;
    mapId?: string;
  }): Promise<GarageListingDto[]>;
  listLoansByParticipant(params: {
    condominiumId: string;
    userId: string;
  }): Promise<GarageListingDto[]>;
  findListingByIdInCondominium(params: {
    id: string;
    condominiumId: string;
  }): Promise<GarageListingDto | null>;
  updateOpenListingByRequester(params: {
    id: string;
    condominiumId: string;
    requesterId: string;
    data: {
      title?: string;
      availabilityText?: string;
      notes?: string | null;
    };
  }): Promise<GarageListingDto | null>;
  acceptLoanAtomically(params: {
    id: string;
    condominiumId: string;
    lenderId: string;
    now: Date;
    mapId: string | null;
    pinX: number | null;
    pinY: number | null;
  }): Promise<GarageListingDto>;
  cancelAcceptedLoanAtomically(params: {
    id: string;
    condominiumId: string;
    actorUserId: string;
  }): Promise<CancelledGarageLoanResult>;
  completeLoanAtomically(params: {
    id: string;
    condominiumId: string;
    actorUserId: string;
  }): Promise<GarageListingDto>;
}

interface RawGarageListingRow {
  id: string;
  condominiumId: string;
  requesterId: string;
  lenderId: string | null;
  mapId: string | null;
  title: string;
  availabilityText: string;
  notes: string | null;
  pinX: number | null;
  pinY: number | null;
  status: GarageLoanStatus;
  acceptedAt: Date | null;
  createdAt: Date;
  map: { floorName: string } | null;
}

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Morador";
}

function fallbackParticipant(userId: string): GarageParticipantDto {
  return {
    id: userId,
    firstName: "Morador",
    block: "-",
    unit: "-",
    whatsappMasked: "",
  };
}

function mapListingDto(
  row: RawGarageListingRow,
  participants: Map<string, GarageParticipantDto>,
): GarageListingDto {
  return {
    id: row.id,
    condominiumId: row.condominiumId,
    requesterId: row.requesterId,
    lenderId: row.lenderId,
    mapId: row.mapId,
    floorName: row.map?.floorName ?? null,
    title: row.title,
    availabilityText: row.availabilityText,
    notes: row.notes,
    pinX: row.pinX,
    pinY: row.pinY,
    status: row.status,
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    requester:
      participants.get(row.requesterId) ?? fallbackParticipant(row.requesterId),
    lender: row.lenderId
      ? (participants.get(row.lenderId) ?? fallbackParticipant(row.lenderId))
      : null,
  };
}

async function loadParticipantsMap(
  prisma: PrismaClient,
  condominiumId: string,
  userIds: Array<string | null | undefined>,
): Promise<Map<string, GarageParticipantDto>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id))),
  );
  const map = new Map<string, GarageParticipantDto>();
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
          requesterId: input.requesterId,
          title: input.title,
          availabilityText: input.availabilityText,
          notes: input.notes,
          status: "OPEN",
        },
        include: listingInclude,
      });

      const participants = await loadParticipantsMap(
        prisma,
        input.condominiumId,
        [created.requesterId],
      );
      return mapListingDto(created, participants);
    },

    async listVisibleBoardLoans({ condominiumId, viewerUserId, mapId }) {
      const rows = await prisma.garageListing.findMany({
        where: {
          condominiumId,
          ...(mapId ? { mapId } : {}),
          OR: [
            { status: "OPEN" },
            {
              status: "ACCEPTED",
              OR: [{ requesterId: viewerUserId }, { lenderId: viewerUserId }],
            },
          ],
        },
        orderBy: { createdAt: "desc" },
        include: listingInclude,
      });

      const participants = await loadParticipantsMap(
        prisma,
        condominiumId,
        rows.flatMap((r) => [r.requesterId, r.lenderId]),
      );
      return rows.map((row) => mapListingDto(row, participants));
    },

    async listLoansByParticipant({ condominiumId, userId }) {
      const rows = await prisma.garageListing.findMany({
        where: {
          condominiumId,
          OR: [{ requesterId: userId }, { lenderId: userId }],
        },
        orderBy: { createdAt: "desc" },
        include: listingInclude,
      });

      const participants = await loadParticipantsMap(
        prisma,
        condominiumId,
        rows.flatMap((r) => [r.requesterId, r.lenderId]),
      );
      return rows.map((row) => mapListingDto(row, participants));
    },

    async findListingByIdInCondominium({ id, condominiumId }) {
      const row = await prisma.garageListing.findFirst({
        where: { id, condominiumId },
        include: listingInclude,
      });
      if (!row) {
        return null;
      }

      const participants = await loadParticipantsMap(prisma, condominiumId, [
        row.requesterId,
        row.lenderId,
      ]);
      return mapListingDto(row, participants);
    },

    async updateOpenListingByRequester({
      id,
      condominiumId,
      requesterId,
      data,
    }) {
      const updated = await prisma.garageListing.updateMany({
        where: {
          id,
          condominiumId,
          requesterId,
          status: "OPEN",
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

      const participants = await loadParticipantsMap(prisma, condominiumId, [
        refreshed.requesterId,
        refreshed.lenderId,
      ]);
      return mapListingDto(refreshed, participants);
    },

    async acceptLoanAtomically({
      id,
      condominiumId,
      lenderId,
      now,
      mapId,
      pinX,
      pinY,
    }) {
      const refreshed = await prisma.$transaction(async (tx) => {
        const listing = await tx.garageListing.findFirst({
          where: { id, condominiumId },
          select: {
            id: true,
            requesterId: true,
            status: true,
          },
        });

        if (!listing) {
          throw new AppError(
            "GARAGE_LISTING_NOT_FOUND",
            404,
            "Pedido de vaga não encontrado.",
          );
        }

        if (listing.requesterId === lenderId) {
          throw new AppError(
            "CANNOT_ACCEPT_OWN_REQUEST",
            400,
            "Você não pode aceitar a própria solicitação.",
          );
        }

        if (listing.status !== "OPEN") {
          throw new AppError(
            "ITEM_NOT_AVAILABLE",
            409,
            "Este pedido já foi atendido ou encerrado.",
          );
        }

        let targetMapId: string | null = null;
        let targetPinX: number | null = null;
        let targetPinY: number | null = null;

        if (
          mapId &&
          pinX !== undefined &&
          pinX !== null &&
          pinY !== undefined &&
          pinY !== null
        ) {
          const garageMap = await tx.garageMap.findFirst({
            where: { id: mapId, condominiumId },
            select: { id: true },
          });
          if (!garageMap) {
            throw new AppError(
              "GARAGE_MAP_NOT_FOUND",
              404,
              "Planta de pavimento não encontrada neste condomínio.",
            );
          }
          targetMapId = garageMap.id;
          targetPinX = pinX;
          targetPinY = pinY;
        }

        const updated = await tx.garageListing.updateMany({
          where: {
            id,
            condominiumId,
            status: "OPEN",
            lenderId: null,
          },
          data: {
            status: "ACCEPTED",
            lenderId,
            acceptedAt: now,
            mapId: targetMapId,
            pinX: targetPinX,
            pinY: targetPinY,
          },
        });

        if (updated.count === 0) {
          throw new AppError(
            "ITEM_NOT_AVAILABLE",
            409,
            "Este pedido acabou de ser atendido por outro morador.",
          );
        }

        return tx.garageListing.findFirst({
          where: { id, condominiumId },
          include: listingInclude,
        });
      });

      if (!refreshed) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Pedido de vaga não encontrado.",
        );
      }

      const participants = await loadParticipantsMap(prisma, condominiumId, [
        refreshed.requesterId,
        refreshed.lenderId,
      ]);
      return mapListingDto(refreshed, participants);
    },

    async cancelAcceptedLoanAtomically({ id, condominiumId, actorUserId }) {
      const { refreshed, previousLenderId } = await prisma.$transaction(
        async (tx) => {
          const listing = await tx.garageListing.findFirst({
            where: { id, condominiumId },
            select: {
              id: true,
              requesterId: true,
              lenderId: true,
              status: true,
            },
          });

          if (!listing) {
            throw new AppError(
              "GARAGE_LISTING_NOT_FOUND",
              404,
              "Pedido de vaga não encontrado.",
            );
          }

          const isRequester = listing.requesterId === actorUserId;
          const isLender = listing.lenderId === actorUserId;
          if (!isRequester && !isLender) {
            throw new AppError(
              "FORBIDDEN",
              403,
              "Você não tem permissão para cancelar este empréstimo.",
            );
          }

          if (listing.status !== "ACCEPTED" || !listing.lenderId) {
            throw new AppError(
              "LOAN_NOT_ACCEPTED",
              409,
              "Apenas empréstimos aceitos podem ser cancelados.",
            );
          }

          const prevLenderId = listing.lenderId;

          const updated = await tx.garageListing.updateMany({
            where: {
              id,
              condominiumId,
              status: "ACCEPTED",
              lenderId: prevLenderId,
            },
            data: {
              status: "OPEN",
              lenderId: null,
              acceptedAt: null,
              mapId: null,
              pinX: null,
              pinY: null,
            },
          });

          if (updated.count === 0) {
            throw new AppError(
              "LOAN_NOT_ACCEPTED",
              409,
              "Este empréstimo não está mais ativo para cancelamento.",
            );
          }

          const row = await tx.garageListing.findFirst({
            where: { id, condominiumId },
            include: listingInclude,
          });

          return { refreshed: row, previousLenderId: prevLenderId };
        },
      );

      if (!refreshed) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Pedido de vaga não encontrado.",
        );
      }

      const participants = await loadParticipantsMap(prisma, condominiumId, [
        refreshed.requesterId,
        previousLenderId,
      ]);

      return {
        listing: mapListingDto(refreshed, participants),
        previousLenderId,
        previousLender:
          participants.get(previousLenderId) ??
          fallbackParticipant(previousLenderId),
      };
    },

    async completeLoanAtomically({ id, condominiumId, actorUserId }) {
      const refreshed = await prisma.$transaction(async (tx) => {
        const listing = await tx.garageListing.findFirst({
          where: { id, condominiumId },
          select: {
            id: true,
            requesterId: true,
            lenderId: true,
            status: true,
          },
        });

        if (!listing) {
          throw new AppError(
            "GARAGE_LISTING_NOT_FOUND",
            404,
            "Pedido de vaga não encontrado.",
          );
        }

        if (listing.status === "COMPLETED") {
          throw new AppError(
            "LOAN_ALREADY_COMPLETED",
            409,
            "Este empréstimo já foi concluído.",
          );
        }

        if (listing.status === "OPEN" && listing.requesterId !== actorUserId) {
          throw new AppError(
            "FORBIDDEN",
            403,
            "Apenas o solicitante pode encerrar um pedido em aberto.",
          );
        }

        if (
          listing.status === "ACCEPTED" &&
          listing.requesterId !== actorUserId &&
          listing.lenderId !== actorUserId
        ) {
          throw new AppError(
            "FORBIDDEN",
            403,
            "Apenas os envolvidos podem concluir este empréstimo.",
          );
        }

        const updated = await tx.garageListing.updateMany({
          where: {
            id,
            condominiumId,
            status: listing.status,
          },
          data: {
            status: "COMPLETED",
          },
        });

        if (updated.count === 0) {
          throw new AppError(
            "LOAN_ALREADY_COMPLETED",
            409,
            "Este empréstimo já foi atualizado.",
          );
        }

        return tx.garageListing.findFirst({
          where: { id, condominiumId },
          include: listingInclude,
        });
      });

      if (!refreshed) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Pedido de vaga não encontrado.",
        );
      }

      const participants = await loadParticipantsMap(prisma, condominiumId, [
        refreshed.requesterId,
        refreshed.lenderId,
      ]);
      return mapListingDto(refreshed, participants);
    },
  };
}
