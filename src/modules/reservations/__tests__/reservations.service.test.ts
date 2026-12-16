import { describe, expect, it } from "vitest";
import type {
  ListingStatus,
  ReservationStatus,
  ReservationTargetType,
} from "@/generated/prisma/client";
import { AppError } from "@/shared/http/errors";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import type { ReservationsRepository } from "../repository";
import type { ReservationDetailDto } from "../schema";
import { createReservationsService } from "../service";

interface FakeListing {
  id: string;
  condominiumId: string;
  authorId: string;
  targetType: ReservationTargetType;
  garageType?: "MONTHLY" | "DAILY" | "LOAN" | "REQUEST";
  title: string;
  status: ListingStatus;
  mapId?: string | null;
  floorName?: string | null;
  pinX?: number | null;
  pinY?: number | null;
  expiresAt: Date;
}

interface FakeReservation {
  id: string;
  condominiumId: string;
  targetType: ReservationTargetType;
  targetId: string;
  requesterId: string;
  ownerId: string;
  status: ReservationStatus;
  createdAt: Date;
}

function makeActor(
  userId: string,
  condominiumId = "condo-1",
): ApprovedMembershipContext {
  return {
    condominiumId,
    user: {
      id: userId,
      email: `${userId}@test.com`,
      fullName: `Morador ${userId}`,
      whatsappMasked: "(11) 9****-**89",
    },
    membership: {
      id: `mem-${userId}`,
      userId,
      condominiumId,
      condominiumName: "Residencial Aurora",
      condominiumSlug: "residencial-aurora",
      block: "Torre B",
      unit: "202",
      role: "RESIDENT",
      status: "APPROVED",
    },
  };
}

function createFakeReservationsRepo() {
  const listings: FakeListing[] = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      condominiumId: "condo-1",
      authorId: "owner-1",
      targetType: "CLASSIFIED",
      title: "Patinete elétrico",
      status: "AVAILABLE",
      expiresAt: new Date("2026-06-15T12:00:00Z"),
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      condominiumId: "condo-1",
      authorId: "owner-1",
      targetType: "CLASSIFIED",
      title: "Item expirado",
      status: "AVAILABLE",
      expiresAt: new Date("2026-04-01T12:00:00Z"),
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      condominiumId: "condo-1",
      authorId: "owner-1",
      targetType: "GARAGE",
      garageType: "MONTHLY",
      title: "Vaga 18 Subsolo 1",
      status: "AVAILABLE",
      expiresAt: new Date("2099-01-01T00:00:00Z"),
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      condominiumId: "condo-1",
      authorId: "owner-1",
      targetType: "GARAGE",
      garageType: "REQUEST",
      title: "Procuro vaga coberta",
      status: "AVAILABLE",
      expiresAt: new Date("2099-01-01T00:00:00Z"),
    },
  ];

  const reservations: FakeReservation[] = [];
  let seq = 1;

  function toDto(row: FakeReservation): ReservationDetailDto {
    const listing = listings.find((l) => l.id === row.targetId);
    return {
      ...row,
      targetTitle: listing?.title ?? "Item",
      targetStatus: listing?.status ?? "AVAILABLE",
      ...(listing?.mapId !== undefined ? { targetMapId: listing.mapId } : {}),
      ...(listing?.floorName !== undefined
        ? { targetFloorName: listing.floorName }
        : {}),
      ...(listing?.pinX !== undefined ? { targetPinX: listing.pinX } : {}),
      ...(listing?.pinY !== undefined ? { targetPinY: listing.pinY } : {}),
      createdAt: row.createdAt.toISOString(),
      requester: {
        id: row.requesterId,
        firstName: row.requesterId,
        block: "Torre B",
        unit: "202",
        whatsappMasked: "(11) 9****-**89",
      },
      owner: {
        id: row.ownerId,
        firstName: row.ownerId,
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**01",
      },
    };
  }

  const repository: ReservationsRepository = {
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
      const listing = listings.find(
        (l) =>
          l.id === targetId &&
          l.condominiumId === condominiumId &&
          l.targetType === targetType,
      );
      if (!listing) {
        throw new AppError("TARGET_NOT_FOUND", 404, "Anúncio não encontrado.");
      }
      if (listing.authorId === requesterId) {
        throw new AppError(
          "CANNOT_RESERVE_OWN_ITEM",
          400,
          "Você não pode aceitar a própria solicitação.",
        );
      }
      if (listing.expiresAt.getTime() <= now.getTime()) {
        throw new AppError("ITEM_EXPIRED", 409, "Este anúncio já expirou.");
      }
      if (listing.status !== "AVAILABLE") {
        throw new AppError(
          "ITEM_NOT_AVAILABLE",
          409,
          "Este item não está mais disponível para reserva.",
        );
      }

      // Atomic flip to RESERVED before async yield
      listing.status = "RESERVED";
      if (targetType === "GARAGE" && mapId && pinX != null && pinY != null) {
        listing.mapId = mapId;
        listing.floorName = "Subsolo 1";
        listing.pinX = pinX;
        listing.pinY = pinY;
      }
      seq += 1;
      const created: FakeReservation = {
        id: `res-${seq}`,
        condominiumId,
        targetType,
        targetId,
        requesterId,
        ownerId: listing.authorId,
        status: "PENDING_OWNER",
        createdAt: now,
      };
      reservations.push(created);
      return toDto(created);
    },

    async updateAtomicReservationStatus({
      reservationId,
      condominiumId,
      actorUserId,
      action,
      completeListing,
    }) {
      const reservation = reservations.find(
        (r) => r.id === reservationId && r.condominiumId === condominiumId,
      );
      if (!reservation) {
        throw new AppError("RESERVATION_NOT_FOUND", 404, "Não encontrada.");
      }

      const isOwner = reservation.ownerId === actorUserId;
      const isRequester = reservation.requesterId === actorUserId;

      if (action === "CONFIRM" && !isOwner) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      if (action === "CANCEL" && !isOwner && !isRequester) {
        throw new AppError("FORBIDDEN", 403, "Sem permissão.");
      }
      if (reservation.status === "CANCELLED") {
        throw new AppError(
          "RESERVATION_ALREADY_CANCELLED",
          409,
          "Já cancelada.",
        );
      }

      const listing = listings.find(
        (l) =>
          l.id === reservation.targetId && l.condominiumId === condominiumId,
      );

      if (action === "CANCEL") {
        if (!isOwner && listing?.status === "CLOSED") {
          throw new AppError(
            "RESERVATION_ALREADY_CLOSED",
            409,
            "Já concluída.",
          );
        }
        reservation.status = "CANCELLED";
        if (listing && listing.status === "RESERVED") {
          listing.status = "AVAILABLE";
          if (listing.targetType === "GARAGE") {
            listing.mapId = null;
            listing.floorName = null;
            listing.pinX = null;
            listing.pinY = null;
          }
        }
        return toDto(reservation);
      }

      reservation.status = "CONFIRMED";
      if (completeListing && listing) {
        listing.status = "CLOSED";
      }
      return toDto(reservation);
    },

    async listForUserInCondominium({ condominiumId, userId }) {
      const scoped = reservations.filter(
        (r) =>
          r.condominiumId === condominiumId &&
          (r.ownerId === userId || r.requesterId === userId),
      );
      return {
        incoming: scoped.filter((r) => r.ownerId === userId).map(toDto),
        outgoing: scoped.filter((r) => r.requesterId === userId).map(toDto),
      };
    },
  };

  return { listings, reservations, repository };
}

describe("reservations service", () => {
  const validNow = new Date("2026-05-10T12:00:00Z");

  it("blocks simultaneous duplicate reservations atomically (only 1 succeeds)", async () => {
    const { listings, repository } = createFakeReservationsRepo();
    const service = createReservationsService(repository, () => validNow);

    const residentA = makeActor("resident-a");
    const residentB = makeActor("resident-b");
    const targetId = "11111111-1111-4111-8111-111111111111";

    const results = await Promise.allSettled([
      service.createReservation({
        actor: residentA,
        input: { targetType: "CLASSIFIED", targetId },
      }),
      service.createReservation({
        actor: residentB,
        input: { targetType: "CLASSIFIED", targetId },
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(listings[0]?.status).toBe("RESERVED");
  });

  it("cancelling returns listing atomically to AVAILABLE and allows subsequent reservation + confirmation", async () => {
    const { listings, repository } = createFakeReservationsRepo();
    const service = createReservationsService(repository, () => validNow);

    const owner = makeActor("owner-1");
    const residentA = makeActor("resident-a");
    const residentB = makeActor("resident-b");
    const targetId = "11111111-1111-4111-8111-111111111111";

    const first = await service.createReservation({
      actor: residentA,
      input: { targetType: "CLASSIFIED", targetId },
    });
    expect(first.status).toBe("PENDING_OWNER");
    expect(listings[0]?.status).toBe("RESERVED");

    // Unrelated third-party resident cannot cancel, and requester cannot confirm
    await expect(
      service.reviewReservation({
        actor: residentB,
        reservationId: first.id,
        input: { action: "CANCEL" },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    await expect(
      service.reviewReservation({
        actor: residentA,
        reservationId: first.id,
        input: { action: "CONFIRM" },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Owner cancels -> listing returns to AVAILABLE
    const cancelled = await service.reviewReservation({
      actor: owner,
      reservationId: first.id,
      input: { action: "CANCEL" },
    });
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.targetStatus).toBe("AVAILABLE");

    // Another resident can now reserve and owner can confirm + close
    const second = await service.createReservation({
      actor: residentB,
      input: { targetType: "CLASSIFIED", targetId },
    });
    const confirmed = await service.reviewReservation({
      actor: owner,
      reservationId: second.id,
      input: { action: "CONFIRM", completeListing: true },
    });
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.targetStatus).toBe("CLOSED");
  });

  it("blocks self-reservation, expired items, and cross-tenant targets", async () => {
    const { repository } = createFakeReservationsRepo();
    const service = createReservationsService(repository, () => validNow);

    const owner = makeActor("owner-1", "condo-1");
    const resident = makeActor("resident-a", "condo-1");
    const otherCondoResident = makeActor("resident-x", "condo-2");

    await expect(
      service.createReservation({
        actor: owner,
        input: {
          targetType: "CLASSIFIED",
          targetId: "11111111-1111-4111-8111-111111111111",
        },
      }),
    ).rejects.toMatchObject({
      code: "CANNOT_RESERVE_OWN_ITEM",
      statusCode: 400,
    });

    await expect(
      service.createReservation({
        actor: resident,
        input: {
          targetType: "CLASSIFIED",
          targetId: "22222222-2222-4222-8222-222222222222",
        },
      }),
    ).rejects.toMatchObject({ code: "ITEM_EXPIRED", statusCode: 409 });

    await expect(
      service.createReservation({
        actor: otherCondoResident,
        input: {
          targetType: "CLASSIFIED",
          targetId: "11111111-1111-4111-8111-111111111111",
        },
      }),
    ).rejects.toMatchObject({ code: "TARGET_NOT_FOUND", statusCode: 404 });
  });

  it("supports GARAGE REQUEST acceptance transitions and blocks self-acceptance", async () => {
    const { listings, repository } = createFakeReservationsRepo();
    const service = createReservationsService(repository, () => validNow);

    const owner = makeActor("owner-1", "condo-1");
    const resident = makeActor("resident-a", "condo-1");
    const garageRequestId = "44444444-4444-4444-8444-444444444444";

    await expect(
      service.createReservation({
        actor: owner,
        input: { targetType: "GARAGE", targetId: garageRequestId },
      }),
    ).rejects.toMatchObject({
      code: "CANNOT_RESERVE_OWN_ITEM",
      statusCode: 400,
    });

    const accepted = await service.createReservation({
      actor: resident,
      input: {
        targetType: "GARAGE",
        targetId: garageRequestId,
        mapId: "55555555-5555-4555-8555-555555555555",
        pinX: 0.35,
        pinY: 0.65,
      },
    });
    expect(accepted.targetType).toBe("GARAGE");
    expect(accepted.targetStatus).toBe("RESERVED");
    expect(accepted.targetMapId).toBe("55555555-5555-4555-8555-555555555555");
    expect(accepted.targetPinX).toBe(0.35);

    const cancelled = await service.reviewReservation({
      actor: owner,
      reservationId: accepted.id,
      input: { action: "CANCEL" },
    });
    expect(cancelled.targetStatus).toBe("AVAILABLE");
    expect(listings.find((l) => l.id === garageRequestId)?.status).toBe(
      "AVAILABLE",
    );
    expect(listings.find((l) => l.id === garageRequestId)?.mapId).toBeNull();
  });

  it("allows requester to cancel own reservation and blocks cancelling after owner closes item", async () => {
    const { listings, repository } = createFakeReservationsRepo();
    const service = createReservationsService(repository, () => validNow);

    const owner = makeActor("owner-1", "condo-1");
    const residentA = makeActor("resident-a", "condo-1");
    const residentB = makeActor("resident-b", "condo-1");
    const garageOfferId = "33333333-3333-4333-8333-333333333333";

    const first = await service.createReservation({
      actor: residentA,
      input: { targetType: "GARAGE", targetId: garageOfferId },
    });
    expect(first.status).toBe("PENDING_OWNER");

    const cancelledByRequester = await service.reviewReservation({
      actor: residentA,
      reservationId: first.id,
      input: { action: "CANCEL" },
    });
    expect(cancelledByRequester.status).toBe("CANCELLED");
    expect(cancelledByRequester.targetStatus).toBe("AVAILABLE");
    expect(listings.find((l) => l.id === garageOfferId)?.status).toBe(
      "AVAILABLE",
    );

    const second = await service.createReservation({
      actor: residentB,
      input: { targetType: "GARAGE", targetId: garageOfferId },
    });
    await service.reviewReservation({
      actor: owner,
      reservationId: second.id,
      input: { action: "CONFIRM", completeListing: true },
    });

    await expect(
      service.reviewReservation({
        actor: residentB,
        reservationId: second.id,
        input: { action: "CANCEL" },
      }),
    ).rejects.toMatchObject({
      code: "RESERVATION_ALREADY_CLOSED",
      statusCode: 409,
    });
  });
});
