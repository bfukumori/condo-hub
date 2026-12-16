import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MobileFrame } from "@/components/layout/mobile-frame";
import { OfflineRetryButton } from "@/components/pwa/offline-retry-button";

export const metadata: Metadata = {
  title: "Sem conexão",
};

export default function OfflinePage() {
  return (
    <MobileFrame>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
          <WifiOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Você está sem conexão
        </h1>

        <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-600">
          Verifique sua internet e tente novamente para acessar os murais de
          garagem, classificados e serviços do seu condomínio.
        </p>

        <div className="mt-6 w-full max-w-xs space-y-2.5">
          <OfflineRetryButton />

          <Link
            href="/"
            className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </MobileFrame>
  );
}
