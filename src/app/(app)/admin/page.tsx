import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminDashboardTabs } from "@/components/admin/admin-dashboard-tabs";
import { createGarageService } from "@/modules/garage/service";
import { createMembershipsService } from "@/modules/memberships/service";
import { isAppError } from "@/shared/http/errors";
import { requireCondominiumAdmin } from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Painel Admin",
};

async function AdminPanelContent() {
  let actor: Awaited<ReturnType<typeof requireCondominiumAdmin>>;
  try {
    actor = await requireCondominiumAdmin();
  } catch (error) {
    if (isAppError(error) && error.code === "ADMIN_REQUIRED") {
      redirect("/profile");
    }
    redirect("/login");
  }

  const membershipsService = createMembershipsService();
  const garageService = createGarageService();

  const [initialMemberships, initialGarageMaps] = await Promise.all([
    membershipsService.listCondominiumMemberships({
      actor,
      query: {},
    }),
    garageService.listMaps({ actor }),
  ]);

  return (
    <AdminDashboardTabs
      condominiumName={actor.membership.condominiumName}
      condominiumSlug={actor.membership.condominiumSlug}
      currentMembershipId={actor.membership.id}
      initialMemberships={initialMemberships}
      initialGarageMaps={initialGarageMaps}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-center text-sm text-slate-500">
          Carregando painel administrativo...
        </div>
      }
    >
      <AdminPanelContent />
    </Suspense>
  );
}
