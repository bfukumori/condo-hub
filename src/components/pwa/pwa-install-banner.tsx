"use client";

import { Download, Smartphone, X } from "lucide-react";
import { usePwaInstall } from "@/components/pwa/pwa-provider";
import { shouldShowInstallBanner } from "@/lib/client/pwa";

export function PwaInstallBanner({
  variant = "bar",
  className = "",
}: {
  variant?: "bar" | "card";
  className?: string;
}) {
  const {
    mounted,
    isInstalled,
    isDismissed,
    canNativePrompt,
    isPrompting,
    platform,
    triggerInstall,
    dismissBanner,
  } = usePwaInstall();

  const visible = shouldShowInstallBanner({
    mounted,
    isInstalled,
    isDismissed,
    canNativePrompt,
    platform,
  });

  if (!visible) {
    return null;
  }

  const actionLabel = canNativePrompt
    ? isPrompting
      ? "Instalando..."
      : "Instalar"
    : "Como instalar";

  if (variant === "card") {
    return (
      <section
        aria-label="Instalar aplicativo"
        className={`rounded-2xl border border-teal-200 bg-teal-50/70 p-4 ${className}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900">
                Instale o CondoHub no celular
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Acesse mais rápido direto da tela inicial, sem abrir o navegador
                toda vez.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dispensar aviso de instalação"
            className="rounded-lg p-1 text-slate-400 hover:bg-teal-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          disabled={isPrompting}
          onClick={() => {
            void triggerInstall();
          }}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{actionLabel}</span>
        </button>
      </section>
    );
  }

  return (
    <div
      className={`border-b border-teal-200 bg-teal-50 px-4 py-2.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-teal-950">
              Instale o CondoHub no celular
            </p>
            <p className="truncate text-[11px] text-teal-800">
              Acesso rápido direto da tela inicial
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={isPrompting}
            onClick={() => {
              void triggerInstall();
            }}
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {actionLabel}
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dispensar aviso de instalação"
            className="rounded-lg p-1 text-teal-700 hover:bg-teal-100 hover:text-teal-950"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
