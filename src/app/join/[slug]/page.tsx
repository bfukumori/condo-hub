import { Building2, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { MobileFrame } from "@/components/layout/mobile-frame";
import { JoinCondominiumForm } from "@/components/memberships/join-condominium-form";
import { createMembershipsService } from "@/modules/memberships/service";
import { isAppError } from "@/shared/http/errors";
import { createPrismaSecurityLoader } from "@/shared/security/guards";
import { getSessionFromCookies } from "@/shared/security/session";

export const metadata: Metadata = {
  title: "Solicitar vínculo",
};

async function JoinCondominiumContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string }>;
}) {
  const { slug } = await paramsPromise;
  const session = await getSessionFromCookies();

  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/join/${slug}`)}`);
  }

  const securityData =
    await createPrismaSecurityLoader().findUserWithMemberships(session.sub);
  if (!securityData) {
    redirect(`/login?next=${encodeURIComponent(`/join/${slug}`)}`);
  }

  const service = createMembershipsService();
  let condominium: Awaited<ReturnType<typeof service.getCondominiumBySlug>>;
  try {
    condominium = await service.getCondominiumBySlug(slug);
  } catch (error) {
    if (isAppError(error) && error.statusCode === 404) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
          <h1 className="text-xl font-bold text-slate-900">
            Condomínio não encontrado
          </h1>
          <p className="text-sm text-slate-600">
            Verifique se o link de convite está correto ou peça um novo link ao
            síndico.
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
    throw error;
  }

  const existing = securityData.memberships.find(
    (m) => m.condominiumId === condominium.id,
  );

  if (existing?.status === "APPROVED") {
    redirect("/garage");
  }

  if (existing?.status === "PENDING") {
    redirect("/pending");
  }

  return (
    <div className="flex flex-1 flex-col justify-between px-5 py-8">
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                Solicitação de acesso
              </p>
              <h1 className="text-lg font-bold text-slate-900">
                {condominium.name}
              </h1>
              <p className="flex items-center gap-1 text-xs text-slate-600">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{condominium.address}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900">
            Olá, {securityData.user.fullName}
          </p>
          <p className="text-xs text-slate-600">
            {existing?.status === "REJECTED"
              ? "Sua solicitação anterior foi recusada. Revise seus dados e envie novamente."
              : "Informe sua unidade e WhatsApp para validação da administração."}
          </p>
        </div>

        <JoinCondominiumForm
          condominiumSlug={condominium.slug}
          condominiumName={condominium.name}
          initialWhatsappMasked={securityData.user.whatsappMasked}
        />
      </div>

      <div className="pt-6">
        <LogoutButton className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" />
      </div>
    </div>
  );
}

export default function JoinCondominiumPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <MobileFrame>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500">
            Carregando condomínio...
          </div>
        }
      >
        <JoinCondominiumContent paramsPromise={params} />
      </Suspense>
    </MobileFrame>
  );
}
