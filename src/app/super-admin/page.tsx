import { ArrowLeft, ShieldAlert, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MobileFrame } from "@/components/layout/mobile-frame";
import { SuperAdminCondominiumsPanel } from "@/components/super-admin/super-admin-condominiums-panel";
import { AdminSkeleton } from "@/components/ui/loading-skeletons";
import { createCondominiumsService } from "@/modules/condominiums/service";
import { isAppError } from "@/shared/http/errors";
import { requireSuperAdmin } from "@/shared/security/guards";

export const metadata: Metadata = {
  title: "Super-Admin",
};

async function SuperAdminContent() {
  let actor: Awaited<ReturnType<typeof requireSuperAdmin>>;
  try {
    actor = await requireSuperAdmin();
  } catch (error) {
    if (isAppError(error) && error.code === "SUPER_ADMIN_REQUIRED") {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Acesso restrito</h1>
          <p className="text-sm text-slate-600">
            Esta área é exclusiva para e-mails configurados em{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              SUPER_ADMIN_EMAILS
            </code>
            .
          </p>
          <Link
            href="/"
            className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Voltar ao início
          </Link>
        </div>
      );
    }
    redirect("/login?next=/super-admin");
  }

  const service = createCondominiumsService();
  const initialCondominiums = await service.listCondominiums();

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          <Link
            href="/profile"
            aria-label="Voltar ao perfil"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <p className="text-sm font-bold text-slate-900">Super-Admin</p>
            <p className="text-[11px] text-slate-500">{actor.user.email}</p>
          </div>
        </div>
        <ShieldCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
      </header>

      <main className="flex-1 px-4 py-5">
        <SuperAdminCondominiumsPanel
          initialCondominiums={initialCondominiums}
          hasWhatsapp={actor.user.whatsappMasked.trim().length > 0}
        />
      </main>
    </div>
  );
}

export default function SuperAdminPage() {
  return (
    <MobileFrame>
      <Suspense
        fallback={
          <div className="p-4">
            <AdminSkeleton />
          </div>
        }
      >
        <SuperAdminContent />
      </Suspense>
    </MobileFrame>
  );
}
