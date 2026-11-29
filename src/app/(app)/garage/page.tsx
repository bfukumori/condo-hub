import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GarageBoard } from "@/components/garage/garage-board";
import { createGarageService } from "@/modules/garage/service";
import { createReservationsService } from "@/modules/reservations/service";
import { requireApprovedMembership } from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Garagem",
};

async function GarageContent() {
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
    garageService.listActiveListings({ actor }),
    reservationsService.listMyReservations({ actor }),
  ]);

  return (
    <GarageBoard
      currentUserId={actor.user.id}
      initialMaps={initialMaps}
      initialListings={initialListings}
      initialOutgoingReservations={reservations.outgoing}
    />
  );
}

export default function GaragePage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-center text-sm text-slate-500">
          Carregando mural de garagem...
        </div>
      }
    >
      <GarageContent />
    </Suspense>
  );
}
