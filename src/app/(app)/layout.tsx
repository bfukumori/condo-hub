import { AlertTriangle, Building2, Shield } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type CSSProperties, type ReactNode, Suspense } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { MobileFrame } from "@/components/layout/mobile-frame";
import { NotificationsBell } from "@/components/notifications/notifications-bell";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
import { AppGateSkeleton } from "@/components/ui/loading-skeletons";
import { isAppError } from "@/shared/http/errors";
import { requireApprovedMembership } from "@/shared/security/guards";
import { DEFAULT_BRAND_CONFIG } from "@/shared/theme/brand-config";

async function ApprovedAppGate({ children }: { children: ReactNode }) {
  let ctx: Awaited<ReturnType<typeof requireApprovedMembership>>;
  try {
    ctx = await requireApprovedMembership();
  } catch (error) {
    if (isAppError(error)) {
      if (error.code === "UNAUTHORIZED") {
        redirect("/login");
      }
      if (error.code === "MEMBERSHIP_REQUIRED") {
        redirect("/");
      }
      if (
        error.code === "MEMBERSHIP_PENDING" ||
        error.code === "MEMBERSHIP_REJECTED"
      ) {
        redirect("/pending");
      }
    }
    redirect("/login");
  }

  const brand = ctx.membership.brandConfig ?? DEFAULT_BRAND_CONFIG;
  const brandStyle = {
    "--brand-primary": brand.primaryColor,
    "--brand-accent": brand.accentColor,
  } as CSSProperties;

  return (
    <div style={brandStyle} className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{ backgroundColor: brand.primaryColor }}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">
              {brand.displayName ?? ctx.membership.condominiumName}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {ctx.membership.block} • {ctx.membership.unit}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <NotificationsBell />
          {ctx.membership.role === "ADMIN" ? (
            <Link
              href="/admin"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          ) : null}
        </div>
      </header>

      <PwaInstallBanner variant="bar" />

      {ctx.user.whatsappMasked.trim().length === 0 ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-amber-900">
            <span className="flex items-center gap-1.5 font-medium">
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <span>
                Cadastre seu WhatsApp para pedir vagas e publicar anúncios.
              </span>
            </span>
            <Link
              href="/profile?tab=settings#whatsapp"
              className="shrink-0 font-semibold text-amber-950 underline underline-offset-2 hover:text-amber-800"
            >
              Cadastrar
            </Link>
          </div>
        </div>
      ) : null}

      <main className="flex-1 px-4 py-5">{children}</main>
      <BottomNav />
    </div>
  );
}

export default function ProtectedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <MobileFrame withBottomPadding>
      <Suspense fallback={<AppGateSkeleton />}>
        <ApprovedAppGate>{children}</ApprovedAppGate>
      </Suspense>
    </MobileFrame>
  );
}
