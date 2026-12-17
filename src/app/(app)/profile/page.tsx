import { Building2, Shield, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { CondominiumSwitcher } from "@/components/profile/condominium-switcher";
import { MyListingsSection } from "@/components/profile/my-listings-section";
import { NotificationSettingsCard } from "@/components/profile/notification-settings-card";
import { WhatsappSettingsCard } from "@/components/profile/whatsapp-settings-card";
import { PwaInstallCard } from "@/components/pwa/pwa-install-card";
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

async function ProfileContent() {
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
    <div className="space-y-6">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white">
          <UserRound className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-slate-900">
            {ctx.user.fullName}
          </h1>
          <p className="truncate text-xs text-slate-500">{ctx.user.email}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Building2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>Vínculo ativo</span>
        </h2>

        <dl className="space-y-2.5 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Condomínio</dt>
            <dd className="font-semibold text-slate-900">
              {ctx.membership.condominiumName}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Unidade</dt>
            <dd className="font-semibold text-slate-900">
              {ctx.membership.block} • {ctx.membership.unit}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">WhatsApp mascarado</dt>
            <dd className="font-mono font-semibold text-slate-900">
              {ctx.user.whatsappMasked || "Não informado"}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Papel</dt>
            <dd className="font-semibold text-slate-900">
              {ctx.membership.role === "ADMIN" ? "Administração" : "Morador"}
            </dd>
          </div>
        </dl>
      </div>

      <WhatsappSettingsCard initialWhatsappMasked={ctx.user.whatsappMasked} />

      <NotificationSettingsCard
        initialNotifyGarageRequests={
          ctx.membership.notifyGarageRequests ?? true
        }
        initialNotifyServiceRequests={
          ctx.membership.notifyServiceRequests ?? true
        }
      />

      <CondominiumSwitcher
        activeCondominiumId={ctx.condominiumId}
        approvedMemberships={approvedMemberships}
      />

      <PwaInstallCard />

      <MyListingsSection
        currentUserId={ctx.user.id}
        initialClassifieds={myClassifieds}
        initialGarageListings={myGarageLoans}
        initialServicePosts={myServicePosts}
        initialIncomingReservations={reservations.incoming}
        initialOutgoingReservations={reservations.outgoing}
      />

      {ctx.membership.role === "ADMIN" ? (
        <Link
          href="/admin"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
        >
          <Shield className="h-4 w-4" aria-hidden="true" />
          <span>Abrir painel de aprovações</span>
        </Link>
      ) : null}

      {isSuperAdminEmail(ctx.user.email) ? (
        <Link
          href="/super-admin"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 transition-colors hover:bg-teal-100"
        >
          <Building2 className="h-4 w-4" aria-hidden="true" />
          <span>Painel Super-Admin (Condomínios)</span>
        </Link>
      ) : null}

      <LogoutButton className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
