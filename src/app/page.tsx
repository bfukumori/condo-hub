import { ArrowRight, Building2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { MobileFrame } from "@/components/layout/mobile-frame";
import {
  createPrismaSecurityLoader,
  resolveActiveMembership,
} from "@/shared/security/guards";
import { getSessionFromCookies } from "@/shared/security/session";

async function HomeRouter() {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  const data = await createPrismaSecurityLoader().findUserWithMemberships(
    session.sub,
  );
  if (!data) {
    redirect("/login");
  }

  const active = resolveActiveMembership(data.memberships, {
    sessionCondominiumId: session.activeCondominiumId,
  });

  if (active?.status === "APPROVED") {
    redirect("/garage");
  }

  if (active) {
    redirect("/pending");
  }

  return (
    <div className="flex flex-1 flex-col justify-between px-5 py-8">
      <div className="space-y-6">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Olá, {data.user.fullName}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Vincule-se ao seu condomínio
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Para acessar os murais de garagem, classificados e serviços, abra o
            link de convite do seu condomínio.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Condomínio de demonstração
          </p>
          <p className="text-sm font-semibold text-slate-900">
            Residencial Aurora
          </p>
          <Link
            href="/join/residencial-aurora"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
          >
            <span>Entrar no Residencial Aurora</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <LogoutButton />
    </div>
  );
}

export default function HomePage() {
  return (
    <MobileFrame>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500">
            Carregando CondoHub...
          </div>
        }
      >
        <HomeRouter />
      </Suspense>
    </MobileFrame>
  );
}
