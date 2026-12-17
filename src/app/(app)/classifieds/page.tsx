import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ClassifiedsBoard } from "@/components/classifieds/classifieds-board";
import { BoardSkeleton } from "@/components/ui/loading-skeletons";
import { createClassifiedsService } from "@/modules/classifieds/service";
import { createReservationsService } from "@/modules/reservations/service";
import { requireApprovedMembership } from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Classificados",
};

async function ClassifiedsContent() {
  let actor: Awaited<ReturnType<typeof requireApprovedMembership>>;
  try {
    actor = await requireApprovedMembership();
  } catch {
    redirect("/login");
  }

  const classifiedsService = createClassifiedsService();
  const reservationsService = createReservationsService();

  const [initialItems, reservations] = await Promise.all([
    classifiedsService.listActiveClassifieds({ actor }),
    reservationsService.listMyReservations({ actor }),
  ]);

  return (
    <ClassifiedsBoard
      currentUserId={actor.user.id}
      initialItems={initialItems}
      initialIncomingReservations={reservations.incoming}
      initialOutgoingReservations={reservations.outgoing}
    />
  );
}

export default function ClassifiedsPage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <ClassifiedsContent />
    </Suspense>
  );
}
