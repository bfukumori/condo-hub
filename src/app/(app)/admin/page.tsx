import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminMembershipsPanel } from "@/components/admin/admin-memberships-panel";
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

  const service = createMembershipsService();
  const initialMemberships = await service.listCondominiumMemberships({
    actor,
    query: {},
  });

  return (
    <AdminMembershipsPanel
      condominiumName={actor.membership.condominiumName}
      condominiumSlug={actor.membership.condominiumSlug}
      currentMembershipId={actor.membership.id}
      initialMemberships={initialMemberships}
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
