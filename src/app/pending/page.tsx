import { Clock3, RefreshCw, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { MobileFrame } from "@/components/layout/mobile-frame";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
import {
  createPrismaSecurityLoader,
  resolveActiveMembership,
} from "@/shared/security/guards";
import { getSessionFromCookies } from "@/shared/security/session";

export const metadata: Metadata = {
  title: "Aguardando aprovação",
};

async function PendingContent() {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  const securityData =
    await createPrismaSecurityLoader().findUserWithMemberships(session.sub);
  if (!securityData) {
    redirect("/login");
  }

  const membership = resolveActiveMembership(securityData.memberships, {
    sessionCondominiumId: session.activeCondominiumId,
  });

  if (!membership) {
    redirect("/");
  }

  if (membership.status === "APPROVED") {
    redirect("/garage");
  }

  const isRejected = membership.status === "REJECTED";

  return (
    <div className="flex flex-1 flex-col justify-between px-5 py-10">
      <div className="space-y-6 text-center">
        <div
          className={`mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl ${
            isRejected
              ? "bg-rose-100 text-rose-700"
              : "bg-amber-100 text-amber-700"
          }`}
        >
          {isRejected ? (
            <XCircle className="h-7 w-7" aria-hidden="true" />
          ) : (
            <Clock3 className="h-7 w-7" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">
            {isRejected ? "Solicitação recusada" : "Aguardando aprovação"}
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            {isRejected
              ? `A administração de ${membership.condominiumName} recusou seu vínculo. Você pode revisar seus dados e enviar novamente.`
              : `Sua solicitação para entrar em ${membership.condominiumName} foi enviada e está em análise pelo síndico ou administração.`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-sm">
          <dl className="space-y-2">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Morador</dt>
              <dd className="font-semibold text-slate-900">
                {securityData.user.fullName}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Condomínio</dt>
              <dd className="font-semibold text-slate-900">
                {membership.condominiumName}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Unidade</dt>
              <dd className="font-semibold text-slate-900">
                {membership.block} • {membership.unit}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">WhatsApp</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {securityData.user.whatsappMasked || "Não informado"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="space-y-2.5">
          {isRejected ? (
            <Link
              href={`/join/${membership.condominiumSlug}`}
              className="flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              Reenviar solicitação
            </Link>
          ) : (
            <Link
              href="/pending"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Verificar aprovação</span>
            </Link>
          )}
        </div>

        <PwaInstallBanner variant="card" className="text-left" />
      </div>

      <LogoutButton className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" />
    </div>
  );
}

export default function PendingPage() {
  return (
    <MobileFrame>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500">
            Verificando seu vínculo...
          </div>
        }
      >
        <PendingContent />
      </Suspense>
    </MobileFrame>
  );
}
