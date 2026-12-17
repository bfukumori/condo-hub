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
  pinX: number | null;
  pinY: number | null;
  status: GarageLoanStatus;
  acceptedAt: Date | null;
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
      pinX: row.pinX,
      pinY: row.pinY,
      status: row.status,
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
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
        pinX: null,
        pinY: null,
        status: "OPEN",
        acceptedAt: null,
        createdAt: new Date(),
      };
      listings.push(created);
      return toListingDto(created);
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
      return toListingDto(found);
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
      found.mapId = mapId;
      found.pinX = pinX;
      found.pinY = pinY;
      return toListingDto(found);
    },
    async cancelAcceptedLoanAtomically({ id, condominiumId, actorUserId }) {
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
      if (found.requesterId !== actorUserId && found.lenderId !== actorUserId) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      if (found.status !== "ACCEPTED" || !found.lenderId) {
        throw new AppError(
          "LOAN_NOT_ACCEPTED",
          409,
          "Empréstimo não está aceito.",
        );
      }
      const previousLenderId = found.lenderId;
      found.status = "OPEN";
      found.lenderId = null;
      found.acceptedAt = null;
      found.mapId = null;
      found.pinX = null;
      found.pinY = null;
      return {
        listing: toListingDto(found),
        previousLenderId,
        previousLender: makeParticipant(previousLenderId),
      };
    },
    async completeLoanAtomically({ id, condominiumId, actorUserId }) {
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
      if (found.status === "COMPLETED") {
        throw new AppError("LOAN_ALREADY_COMPLETED", 409, "Já concluído.");
      }
      if (found.status === "OPEN" && found.requesterId !== actorUserId) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      if (
        found.status === "ACCEPTED" &&
        found.requesterId !== actorUserId &&
        found.lenderId !== actorUserId
      ) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      found.status = "COMPLETED";
      return toListingDto(found);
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

  it("enforces board visibility (OPEN for all, ACCEPTED only for involved) and atomic accept/cancel/complete", async () => {
    const { repository } = createFakeGarageRepo();
    const fixedNow = new Date("2026-12-16T20:00:00Z");
    const service = createGarageService(repository, () => fixedNow);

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
      },
    });
    expect(created.status).toBe("OPEN");
    expect(created.lenderId).toBeNull();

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
        input: { mapId: mapA.id, pinX: 0.4, pinY: 0.6 },
      }),
    ).rejects.toMatchObject({
      code: "GARAGE_LISTING_NOT_FOUND",
      statusCode: 404,
    });

    // Concurrent accept: only 1 lender wins
    const acceptResults = await Promise.allSettled([
      service.acceptLoan({
        actor: lender,
        id: created.id,
        input: { mapId: mapA.id, pinX: 0.45, pinY: 0.72 },
      }),
      service.acceptLoan({
        actor: bystander,
        id: created.id,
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

    // Bystander cannot cancel or complete
    await expect(
      service.cancelLoan({ actor: bystander, id: created.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    await expect(
      service.completeLoan({ actor: bystander, id: created.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Lender cancels -> reverts to OPEN and clears pin/lender; bystander sees it again
    const cancelled = await service.cancelLoan({
      actor: lender,
      id: created.id,
    });
    expect(cancelled.previousLenderId).toBe("lender-a");
    expect(cancelled.listing.status).toBe("OPEN");
    expect(cancelled.listing.lenderId).toBeNull();
    expect(cancelled.listing.mapId).toBeNull();
    expect(await service.listBoardLoans({ actor: bystander })).toHaveLength(1);

    // Bystander accepts, then lender completes -> hidden from board, visible in listMyLoans
    await service.acceptLoan({ actor: bystander, id: created.id });
    const completed = await service.completeLoan({
      actor: bystander,
      id: created.id,
    });
    expect(completed.status).toBe("COMPLETED");
    expect(await service.listBoardLoans({ actor: requester })).toHaveLength(0);
    expect(await service.listMyLoans({ actor: bystander })).toHaveLength(1);
  });
});
