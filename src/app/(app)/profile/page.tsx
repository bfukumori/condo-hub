import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  type ProfileTabKey,
  ProfileTabs,
} from "@/components/profile/profile-tabs";
import { ProfileSkeleton } from "@/components/ui/loading-skeletons";
import { createClassifiedsService } from "@/modules/classifieds/service";
import { createGarageService } from "@/modules/garage/service";
import { createReservationsService } from "@/modules/reservations/service";
import { createServicesService } from "@/modules/services/service";
import {
  isSuperAdminEmail,
  requireApprovedMembership,
  requireAuthenticatedUser,
} from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Perfil",
};

function resolveInitialTab(tabParam?: string): ProfileTabKey {
  if (tabParam === "activity" || tabParam === "settings") {
    return tabParam;
  }
  return "profile";
}

async function ProfileContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ tab?: string }>;
}) {
  const params = await searchParamsPromise;
  let ctx: Awaited<ReturnType<typeof requireApprovedMembership>>;
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  try {
    [ctx, auth] = await Promise.all([
      requireApprovedMembership(),
      requireAuthenticatedUser(),
    ]);
  } catch {
    redirect("/login");
  }

  const approvedMemberships = auth.memberships.filter(
    (m) => m.status === "APPROVED",
  );

  const classifiedsService = createClassifiedsService();
  const garageService = createGarageService();
  const servicesService = createServicesService();
  const reservationsService = createReservationsService();

  const [myClassifieds, myGarageLoans, myServicePosts, reservations] =
    await Promise.all([
      classifiedsService.listMyClassifieds({ actor: ctx }),
      garageService.listMyLoans({ actor: ctx }),
      servicesService.listMyPosts({ actor: ctx }),
      reservationsService.listMyReservations({ actor: ctx }),
    ]);

  return (
    <ProfileTabs
      initialTab={resolveInitialTab(params.tab)}
      user={{
        id: ctx.user.id,
        fullName: ctx.user.fullName,
        email: ctx.user.email,
        whatsappMasked: ctx.user.whatsappMasked,
      }}
      membership={{
        condominiumId: ctx.condominiumId,
        condominiumName: ctx.membership.condominiumName,
        block: ctx.membership.block,
        unit: ctx.membership.unit,
        role: ctx.membership.role,
        notifyGarageRequests: ctx.membership.notifyGarageRequests ?? true,
        notifyServiceRequests: ctx.membership.notifyServiceRequests ?? true,
      }}
      isSuperAdmin={isSuperAdminEmail(ctx.user.email)}
      approvedMemberships={approvedMemberships}
      initialClassifieds={myClassifieds}
      initialGarageListings={myGarageLoans}
      initialServicePosts={myServicePosts}
      initialIncomingReservations={reservations.incoming}
      initialOutgoingReservations={reservations.outgoing}
    />
  );
}

export default function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
