import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GarageBoard } from "@/components/garage/garage-board";
import { BoardSkeleton } from "@/components/ui/loading-skeletons";
import { createGarageService } from "@/modules/garage/service";
import { createReservationsService } from "@/modules/reservations/service";
import { requireApprovedMembership } from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Empréstimo de Vagas",
};

async function GarageContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ view?: string; listingId?: string }>;
}) {
  const params = await searchParamsPromise;
  let actor: Awaited<ReturnType<typeof requireApprovedMembership>>;
  try {
    actor = await requireApprovedMembership();
  } catch {
    redirect("/login");
  }

  const garageService = createGarageService();
  const reservationsService = createReservationsService();

  const [initialMaps, initialListings, reservations] = await Promise.all([
    garageService.listMaps({ actor }),
    garageService.listActiveListings({ actor, query: { type: "REQUEST" } }),
    reservationsService.listMyReservations({ actor }),
  ]);

  const initialViewMode = params.view === "map" ? "map" : "list";

  return (
    <GarageBoard
      currentUserId={actor.user.id}
      initialMaps={initialMaps}
      initialListings={initialListings}
      initialOutgoingReservations={reservations.outgoing}
      initialViewMode={initialViewMode}
      initialSelectedListingId={params.listingId ?? null}
    />
  );
}

export default function GaragePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; listingId?: string }>;
}) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <GarageContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
