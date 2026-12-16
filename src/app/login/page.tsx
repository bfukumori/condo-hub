import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { MobileFrame } from "@/components/layout/mobile-frame";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
import { sanitizeNextPath } from "@/modules/auth/google-oauth";
import { createMembershipsService } from "@/modules/memberships/service";
import { getSessionFromCookies } from "@/shared/security/session";

export const metadata: Metadata = {
  title: "Entrar",
};

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_denied: "Acesso com Google cancelado.",
  google_state_invalid: "Sessão de autenticação expirada. Tente novamente.",
  google_auth_failed: "Não foi possível entrar com o Google.",
};

async function LoginContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParamsPromise;
  const nextPath = sanitizeNextPath(params.next);
  const session = await getSessionFromCookies();

  if (session) {
    redirect(nextPath ?? "/");
  }

  const activeCondominiums =
    await createMembershipsService().listActiveCondominiums();

  const initialError = params.error
    ? (OAUTH_ERROR_MESSAGES[params.error] ?? "Erro ao autenticar.")
    : null;

  return (
    <div className="flex flex-1 flex-col justify-center px-5 py-10">
      <div className="mb-8 space-y-2 text-center">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-xs">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          CondoHub
        </h1>
        <p className="text-sm text-slate-600">
          Garagem, classificados e serviços exclusivos do seu condomínio.
        </p>
      </div>

      <AuthForm
        nextPath={nextPath}
        initialError={initialError}
        condominiums={activeCondominiums}
      />

      <PwaInstallBanner variant="card" className="mt-6" />
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <MobileFrame>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500">
            Carregando...
          </div>
        }
      >
        <LoginContent searchParamsPromise={searchParams} />
      </Suspense>
    </MobileFrame>
  );
}
