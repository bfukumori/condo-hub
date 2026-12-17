import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type { GarageLoanStatus } from "@/generated/prisma/client";
import { AppError } from "@/shared/http/errors";
import type {
  ApprovedMembershipContext,
  CondominiumAdminContext,
} from "@/shared/security/guards";
import type { GarageRepository } from "../repository";
import {
  acceptGarageLoanInputSchema,
  type GarageListingDto,
  type GarageMapDto,
  type GarageParticipantDto,
} from "../schema";
import { createGarageService } from "../service";

interface StoredListing {
  id: string;
  condominiumId: string;
  requesterId: string;
  lenderId: string | null;
  mapId: string | null;
  title: string;
  availabilityText: string;
  notes: string | null;
  spotLabel: string | null;
  pinX: number | null;
  pinY: number | null;
  status: GarageLoanStatus;
  acceptedAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
}

function makeActor(params: {
  userId: string;
  condominiumId: string;
  role?: "RESIDENT" | "ADMIN";
}): ApprovedMembershipContext | CondominiumAdminContext {
  return {
    condominiumId: params.condominiumId,
    user: {
      id: params.userId,
      email: `${params.userId}@test.com`,
      fullName: `Morador ${params.userId}`,
      whatsappMasked: "(11) 9****-**89",
    },
    membership: {
      id: `mem-${params.userId}`,
      userId: params.userId,
      condominiumId: params.condominiumId,
      condominiumName: "Residencial Aurora",
      condominiumSlug: "residencial-aurora",
      block: "Torre A",
      unit: "101",
      role: params.role ?? "RESIDENT",
      status: "APPROVED",
    },
  };
}

function makeParticipant(id: string): GarageParticipantDto {
  return {
    id,
    firstName: id,
    block: "Torre A",
    unit: "101",
    whatsappMasked: "(11) 9****-**89",
  };
}

function createFakeGarageRepo() {
  const maps: GarageMapDto[] = [];
  const listings: StoredListing[] = [];
  let seq = 1;

  function toListingDto(row: StoredListing): GarageListingDto {
    const map = row.mapId ? maps.find((m) => m.id === row.mapId) : null;
    return {
      id: row.id,
      condominiumId: row.condominiumId,
      requesterId: row.requesterId,
      lenderId: row.lenderId,
      mapId: row.mapId,
      floorName: map?.floorName ?? null,
      title: row.title,
      availabilityText: row.availabilityText,
      notes: row.notes,
      spotLabel: row.spotLabel,
      pinX: row.pinX,
      pinY: row.pinY,
      status: row.status,
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
      endsAt: row.endsAt ? row.endsAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      requester: makeParticipant(row.requesterId),
      lender: row.lenderId ? makeParticipant(row.lenderId) : null,
    };
  }

  const repository: GarageRepository = {
    async createMap(input) {
      seq += 1;
      const created: GarageMapDto = {
        id: `10000000-0000-4000-8000-00000000000${seq}`,
        condominiumId: input.condominiumId,
        floorName: input.floorName,
        imageUrl: input.imageUrl,
        createdAt: new Date().toISOString(),
      };
      maps.push(created);
      return created;
    },
    async listMapsByCondominium(condominiumId) {
      return maps.filter((m) => m.condominiumId === condominiumId);
    },
    async findMapByIdInCondominium({ mapId, condominiumId }) {
      return (
        maps.find((m) => m.id === mapId && m.condominiumId === condominiumId) ??
        null
      );
    },
    async deleteMapInCondominium({ mapId, condominiumId }) {
      const idx = maps.findIndex(
        (m) => m.id === mapId && m.condominiumId === condominiumId,
      );
      if (idx === -1) return false;
      maps.splice(idx, 1);
      for (const l of listings) {
        if (l.condominiumId === condominiumId && l.mapId === mapId) {
          l.mapId = null;
          l.pinX = null;
          l.pinY = null;
        }
      }
      return true;
    },
    async createListing(input) {
      seq += 1;
      const created: StoredListing = {
        id: `20000000-0000-4000-8000-00000000000${seq}`,
        condominiumId: input.condominiumId,
        requesterId: input.requesterId,
        lenderId: null,
        mapId: null,
        title: input.title,
        availabilityText: input.availabilityText,
        notes: input.notes,
        spotLabel: null,
        pinX: null,
        pinY: null,
        status: "OPEN",
        acceptedAt: null,
        endsAt: input.endsAt,
        createdAt: new Date(),
      };
      listings.push(created);
      return toListingDto(created);
    },
    async completeExpiredLoans({ condominiumId, now }) {
      let count = 0;
      for (const l of listings) {
        if (
          l.condominiumId === condominiumId &&
          (l.status === "OPEN" || l.status === "ACCEPTED") &&
          l.endsAt &&
          l.endsAt.getTime() <= now.getTime()
        ) {
          l.status = "COMPLETED";
          count += 1;
        }
      }
      return count;
    },
    async listVisibleBoardLoans({ condominiumId, viewerUserId, mapId }) {
      return listings
        .filter((l) => {
          if (l.condominiumId !== condominiumId) return false;
          if (mapId && l.mapId !== mapId) return false;
          if (l.status === "OPEN") return true;
          if (l.status === "ACCEPTED") {
            return (
              l.requesterId === viewerUserId || l.lenderId === viewerUserId
            );
          }
          return false;
        })
        .map(toListingDto);
    },
    async listLoansByParticipant({ condominiumId, userId }) {
      return listings
        .filter(
          (l) =>
            l.condominiumId === condominiumId &&
            (l.requesterId === userId || l.lenderId === userId),
        )
        .map(toListingDto);
    },
    async findListingByIdInCondominium({ id, condominiumId }) {
      const found = listings.find(
        (l) => l.id === id && l.condominiumId === condominiumId,
      );
      return found ? toListingDto(found) : null;
    },
    async updateOpenListingByRequester({
      id,
      condominiumId,
      requesterId,
      data,
    }) {
      const found = listings.find(
        (l) =>
          l.id === id &&
          l.condominiumId === condominiumId &&
          l.requesterId === requesterId &&
          l.status === "OPEN",
      );
      if (!found) return null;
      if (data.title !== undefined) found.title = data.title;
      if (data.availabilityText !== undefined)
        found.availabilityText = data.availabilityText;
      if (data.notes !== undefined) found.notes = data.notes;
      if (data.endsAt !== undefined) found.endsAt = data.endsAt;
      return toListingDto(found);
    },
    async acceptLoanAtomically({
      id,
      condominiumId,
      lenderId,
      now,
      spotLabel,
      mapId,
      pinX,
      pinY,
    }) {
      const found = listings.find(
        (l) => l.id === id && l.condominiumId === condominiumId,
      );
      if (!found) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Pedido não encontrado.",
        );
      }
      if (found.requesterId === lenderId) {
        throw new AppError(
          "CANNOT_ACCEPT_OWN_REQUEST",
          400,
          "Você não pode aceitar a própria solicitação.",
        );
      }
      if (
        found.status === "OPEN" &&
        found.endsAt &&
        found.endsAt.getTime() <= now.getTime()
      ) {
        found.status = "COMPLETED";
        throw new AppError(
          "ITEM_NOT_AVAILABLE",
          409,
          "Este pedido já terminou.",
        );
      }
      if (found.status !== "OPEN") {
        throw new AppError(
          "ITEM_NOT_AVAILABLE",
          409,
          "Este pedido já foi atendido.",
        );
      }
      if (mapId) {
        const map = maps.find(
          (m) => m.id === mapId && m.condominiumId === condominiumId,
        );
        if (!map) {
          throw new AppError(
            "GARAGE_MAP_NOT_FOUND",
            404,
            "Planta não encontrada.",
          );
        }
      }
      found.status = "ACCEPTED";
      found.lenderId = lenderId;
      found.acceptedAt = now;
      found.spotLabel = spotLabel;
      found.mapId = mapId;
      found.pinX = pinX;
      found.pinY = pinY;
      return toListingDto(found);
    },
    async cancelLoanAtomically({ id, condominiumId, actorUserId, now }) {
      const found = listings.find(
        (l) => l.id === id && l.condominiumId === condominiumId,
      );
      if (!found) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Pedido não encontrado.",
        );
      }
      const isRequester = found.requesterId === actorUserId;
      const isLender = found.lenderId === actorUserId;
      if (found.status === "OPEN" && !isRequester) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      if (found.status === "ACCEPTED" && !isRequester && !isLender) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      if (found.status === "COMPLETED") {
        throw new AppError("LOAN_ALREADY_COMPLETED", 409, "Já concluído.");
      }
      if (found.status === "CANCELLED") {
        throw new AppError("LOAN_ALREADY_CANCELLED", 409, "Já cancelado.");
      }
      if (found.endsAt && found.endsAt.getTime() <= now.getTime()) {
        found.status = "COMPLETED";
        throw new AppError("LOAN_ALREADY_COMPLETED", 409, "Já concluído.");
      }
      if (found.status === "OPEN") {
        found.status = "CANCELLED";
        return {
          listing: toListingDto(found),
          previousLenderId: null,
          previousLender: null,
          reopenedForNeighbors: false,
        };
      }
      if (isRequester) {
        const previousLenderId = found.lenderId;
        found.status = "CANCELLED";
        found.spotLabel = null;
        found.mapId = null;
        found.pinX = null;
        found.pinY = null;
        return {
          listing: toListingDto(found),
          previousLenderId,
          previousLender: previousLenderId
            ? makeParticipant(previousLenderId)
            : null,
          reopenedForNeighbors: false,
        };
      }
      const previousLenderId = found.lenderId;
      found.status = "OPEN";
      found.lenderId = null;
      found.acceptedAt = null;
      found.spotLabel = null;
      found.mapId = null;
      found.pinX = null;
      found.pinY = null;
      return {
        listing: toListingDto(found),
        previousLenderId,
        previousLender: previousLenderId
          ? makeParticipant(previousLenderId)
          : null,
        reopenedForNeighbors: true,
      };
    },
  };

  return { maps, listings, repository };
}

describe("garage loans schema and service", () => {
  it("validates normalized pinX and pinY coordinates when accepting a loan", () => {
    const valid = acceptGarageLoanInputSchema.parse({
      mapId: "10000000-0000-4000-8000-000000000001",
      pinX: 0,
      pinY: 1,
    });
    expect(valid.pinX).toBe(0);
    expect(valid.pinY).toBe(1);

    expect(() =>
      acceptGarageLoanInputSchema.parse({
        mapId: "10000000-0000-4000-8000-000000000001",
        pinX: -0.01,
        pinY: 0.5,
      }),
    ).toThrow(ZodError);

    expect(() =>
      acceptGarageLoanInputSchema.parse({
        mapId: "10000000-0000-4000-8000-000000000001",
        pinX: 0.5,
        pinY: 1.05,
      }),
    ).toThrow(ZodError);

    expect(() =>
      acceptGarageLoanInputSchema.parse({
        mapId: "10000000-0000-4000-8000-000000000001",
      }),
    ).toThrow(ZodError);
  });

  it("enforces board visibility, spotLabel persistence, role-based cancel, and automatic completion after endsAt", async () => {
    const { repository } = createFakeGarageRepo();
    let currentTime = new Date("2026-12-16T20:00:00Z");
    const service = createGarageService(repository, () => currentTime);

    const adminCondoA = makeActor({
      userId: "admin-a",
      condominiumId: "condo-a",
      role: "ADMIN",
    });
    const requester = makeActor({
      userId: "requester-a",
      condominiumId: "condo-a",
    });
    const lender = makeActor({
      userId: "lender-a",
      condominiumId: "condo-a",
    });
    const bystander = makeActor({
      userId: "bystander-a",
      condominiumId: "condo-a",
    });
    const otherCondoResident = makeActor({
      userId: "res-b",
      condominiumId: "condo-b",
    });

    const mapA = await service.createMap({
      actor: adminCondoA,
      input: {
        floorName: "Subsolo 1",
        imageUrl: "https://cdn.test/subsolo1.webp",
      },
    });

    const created = await service.createListing({
      actor: requester,
      input: {
        title: "Vaga para visita hoje",
        availabilityText: "Hoje, das 18:00 às 23:00",
        notes: "Carro hatch",
        endsAt: "2026-12-16T23:00:00.000Z",
      },
    });
    expect(created.status).toBe("OPEN");
    expect(created.lenderId).toBeNull();
    expect(created.spotLabel).toBeNull();

    // Open request is visible to neighbors in Condo A, not Condo B
    expect(await service.listBoardLoans({ actor: bystander })).toHaveLength(1);
    expect(
      await service.listBoardLoans({ actor: otherCondoResident }),
    ).toHaveLength(0);

    // Self-accept is blocked
    await expect(
      service.acceptLoan({ actor: requester, id: created.id }),
    ).rejects.toMatchObject({
      code: "CANNOT_ACCEPT_OWN_REQUEST",
      statusCode: 400,
    });

    // Cross-tenant map is blocked
    await expect(
      service.acceptLoan({
        actor: otherCondoResident,
        id: created.id,
        input: { spotLabel: "Vaga 10", mapId: mapA.id, pinX: 0.4, pinY: 0.6 },
      }),
    ).rejects.toMatchObject({
      code: "GARAGE_LISTING_NOT_FOUND",
      statusCode: 404,
    });

    // Concurrent accept: only 1 lender wins, saving spotLabel
    const acceptResults = await Promise.allSettled([
      service.acceptLoan({
        actor: lender,
        id: created.id,
        input: {
          spotLabel: "Vaga 42 • Subsolo 1",
          mapId: mapA.id,
          pinX: 0.45,
          pinY: 0.72,
        },
      }),
      service.acceptLoan({
        actor: bystander,
        id: created.id,
        input: { spotLabel: "Vaga 99" },
      }),
    ]);
    expect(acceptResults.filter((r) => r.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(acceptResults.filter((r) => r.status === "rejected")).toHaveLength(
      1,
    );

    // Once ACCEPTED: visible to requester and lender, hidden from bystander
    const requesterBoard = await service.listBoardLoans({ actor: requester });
    const lenderBoard = await service.listBoardLoans({ actor: lender });
    const bystanderBoard = await service.listBoardLoans({ actor: bystander });
    expect(requesterBoard).toHaveLength(1);
    expect(requesterBoard[0]?.status).toBe("ACCEPTED");
    expect(requesterBoard[0]?.floorName).toBe("Subsolo 1");
    expect(requesterBoard[0]?.spotLabel).toBe("Vaga 42 • Subsolo 1");
    expect(lenderBoard).toHaveLength(1);
    expect(bystanderBoard).toHaveLength(0);

    // Editing an ACCEPTED loan is blocked
    await expect(
      service.updateListing({
        actor: requester,
        id: created.id,
        input: { title: "Novo título" },
      }),
    ).rejects.toMatchObject({ code: "LOAN_NOT_OPEN", statusCode: 409 });

    // Bystander cannot cancel
    await expect(
      service.cancelLoan({ actor: bystander, id: created.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Lender cancels -> reverts to OPEN and clears pin/lender/spotLabel; bystander sees it again
    const lenderCancelled = await service.cancelLoan({
      actor: lender,
      id: created.id,
    });
    expect(lenderCancelled.reopenedForNeighbors).toBe(true);
    expect(lenderCancelled.previousLenderId).toBe("lender-a");
    expect(lenderCancelled.listing.status).toBe("OPEN");
    expect(lenderCancelled.listing.lenderId).toBeNull();
    expect(lenderCancelled.listing.spotLabel).toBeNull();
    expect(lenderCancelled.listing.mapId).toBeNull();
    expect(await service.listBoardLoans({ actor: bystander })).toHaveLength(1);

    // Bystander accepts with spotLabel, then time advances past endsAt -> auto-completes!
    await service.acceptLoan({
      actor: bystander,
      id: created.id,
      input: { spotLabel: "Vaga 15B" },
    });

    currentTime = new Date("2026-12-16T23:05:00Z");

    // Attempting to cancel an expired loan auto-completes it and throws 409
    await expect(
      service.cancelLoan({ actor: requester, id: created.id }),
    ).rejects.toMatchObject({
      code: "LOAN_ALREADY_COMPLETED",
      statusCode: 409,
    });

    // Hidden from active board, visible in listMyLoans as COMPLETED with spotLabel preserved
    expect(await service.listBoardLoans({ actor: requester })).toHaveLength(0);
    const myLoans = await service.listMyLoans({ actor: requester });
    expect(myLoans).toHaveLength(1);
    expect(myLoans[0]?.status).toBe("COMPLETED");
    expect(myLoans[0]?.spotLabel).toBe("Vaga 15B");

    // Requester cancels an OPEN request -> CANCELLED (no previousLender)
    const openReq = await service.createListing({
      actor: requester,
      input: {
        title: "Outro pedido",
        availabilityText: "Amanhã, 08:00 às 12:00",
        endsAt: "2026-12-17T12:00:00.000Z",
      },
    });
    const openCancelled = await service.cancelLoan({
      actor: requester,
      id: openReq.id,
    });
    expect(openCancelled.listing.status).toBe("CANCELLED");
    expect(openCancelled.previousLenderId).toBeNull();
    expect(openCancelled.reopenedForNeighbors).toBe(false);

    // Requester cancels an ACCEPTED loan -> CANCELLED (not reopened) and previousLenderId returned
    const reqForCancel = await service.createListing({
      actor: requester,
      input: {
        title: "Pedido para cancelar depois de aceito",
        availabilityText: "Amanhã, 13:00 às 18:00",
        endsAt: "2026-12-17T18:00:00.000Z",
      },
    });
    await service.acceptLoan({
      actor: lender,
      id: reqForCancel.id,
      input: { spotLabel: "Vaga 08" },
    });
    const reqCancelled = await service.cancelLoan({
      actor: requester,
      id: reqForCancel.id,
    });
    expect(reqCancelled.listing.status).toBe("CANCELLED");
    expect(reqCancelled.reopenedForNeighbors).toBe(false);
    expect(reqCancelled.previousLenderId).toBe("lender-a");
    expect(await service.listBoardLoans({ actor: bystander })).toHaveLength(0);
  });
});
