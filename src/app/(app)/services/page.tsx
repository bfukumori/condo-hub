import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ServicesBoard } from "@/components/services/services-board";
import { BoardSkeleton } from "@/components/ui/loading-skeletons";
import { createServicesService } from "@/modules/services/service";
import { requireApprovedMembership } from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Serviços",
};

async function ServicesContent() {
  let actor: Awaited<ReturnType<typeof requireApprovedMembership>>;
  try {
    actor = await requireApprovedMembership();
  } catch {
    redirect("/login");
  }

  const servicesService = createServicesService();
  const initialPosts = await servicesService.listActivePosts({ actor });

  return (
    <ServicesBoard currentUserId={actor.user.id} initialPosts={initialPosts} />
  );
}

export default function ServicesPage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <ServicesContent />
    </Suspense>
  );
}
