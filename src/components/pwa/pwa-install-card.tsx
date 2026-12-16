"use client";

import { CheckCircle2, Download, Smartphone } from "lucide-react";
import { usePwaInstall } from "@/components/pwa/pwa-provider";

export function PwaInstallCard() {
  const {
    mounted,
    isInstalled,
    canNativePrompt,
    isPrompting,
    triggerInstall,
    openGuide,
  } = usePwaInstall();

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Smartphone className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <span>Aplicativo no celular</span>
      </h2>

      {mounted && isInstalled ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Aplicativo instalado</p>
            <p className="mt-0.5 text-emerald-800">
              Você já está usando o CondoHub pela tela inicial.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-slate-600">
            Instale o CondoHub na tela inicial para abrir em tela cheia com um
            toque.
          </p>

          <button
            type="button"
            disabled={isPrompting}
            onClick={() => {
              void triggerInstall();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {isPrompting ? "Abrindo instalação..." : "Instalar CondoHub"}
            </span>
          </button>

          {canNativePrompt ? (
            <button
              type="button"
              onClick={openGuide}
              className="w-full text-center text-xs font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900"
            >
              Ver instruções passo a passo
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
