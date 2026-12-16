"use client";

import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  SquarePlus,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  type MobileOs,
  type PwaPlatform,
  resolveInstallUrl,
} from "@/lib/client/pwa";

interface PwaInstallDialogProps {
  open: boolean;
  onClose: () => void;
  platform: PwaPlatform;
  mobileOs: MobileOs;
  canNativePrompt: boolean;
  isPrompting: boolean;
  onTriggerNativeInstall: () => void;
}

export function PwaInstallDialog({
  open,
  onClose,
  platform,
  mobileOs,
  canNativePrompt,
  isPrompting,
  onTriggerNativeInstall,
}: PwaInstallDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    dialog.setAttribute("closedby", "any");

    if (open && !dialog.open) {
      setCopied(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => dialog.removeEventListener("close", handleClose);
    }

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onClose]);

  async function handleCopyLink() {
    const url = resolveInstallUrl(
      typeof window !== "undefined" ? window.location.origin : undefined,
    );
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pwa-install-dialog-title"
      className="mt-auto mb-0 mx-auto w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <h1
            id="pwa-install-dialog-title"
            className="text-base font-bold text-slate-900"
          >
            Instalar CondoHub
          </h1>
        </div>

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Fechar"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="text-sm leading-relaxed text-slate-600">
          Adicione o CondoHub à tela inicial do celular para abrir em tela
          cheia, com acesso rápido à garagem, classificados e serviços.
        </p>

        {canNativePrompt ? (
          <button
            type="button"
            disabled={isPrompting}
            onClick={onTriggerNativeInstall}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {isPrompting ? "Abrindo instalação..." : "Instalar agora"}
            </span>
          </button>
        ) : null}

        {platform === "in-app-browser" ? (
          <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-slate-800">
            <p className="font-semibold text-amber-950">
              Você abriu o link dentro de outro aplicativo
            </p>
            <p className="text-xs leading-relaxed text-amber-900">
              Navegadores internos (como WhatsApp ou Instagram) não permitem
              instalar aplicativos diretamente.
            </p>
            <ol className="space-y-2 text-xs text-slate-700">
              <li className="flex items-start gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white font-bold text-teal-800">
                  1
                </span>
                <span>
                  Toque no menu do navegador e escolha{" "}
                  <strong>
                    {mobileOs === "ios"
                      ? "Abrir no Safari"
                      : "Abrir no navegador (Chrome)"}
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white font-bold text-teal-800">
                  2
                </span>
                <span>
                  Se preferir, copie o link abaixo e cole diretamente no{" "}
                  {mobileOs === "ios" ? "Safari" : "Chrome"}.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>Link copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar link do CondoHub</span>
                </>
              )}
            </button>
          </div>
        ) : null}

        {platform === "ios-safari" ? (
          <ol className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <li className="flex items-start gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-2xs">
                <Share className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  1. Toque em Compartilhar
                </p>
                <p className="text-xs text-slate-600">
                  Ícone de quadrado com seta na barra inferior do Safari.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-2xs">
                <SquarePlus className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  2. Adicionar à Tela de Início
                </p>
                <p className="text-xs text-slate-600">
                  Role a lista de ações para baixo e toque nessa opção.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-2xs">
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  3. Confirme em &ldquo;Adicionar&rdquo;
                </p>
                <p className="text-xs text-slate-600">
                  O ícone do CondoHub aparecerá na tela inicial do iPhone.
                </p>
              </div>
            </li>
          </ol>
        ) : null}

        {platform === "ios-other" ? (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs leading-relaxed text-slate-600">
              No iPhone/iPad, a instalação funciona melhor pelo{" "}
              <strong>Safari</strong> ou pelo menu{" "}
              <strong>Compartilhar → Adicionar à Tela de Início</strong>.
            </p>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>Link copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar link para abrir no Safari</span>
                </>
              )}
            </button>
          </div>
        ) : null}

        {platform === "android-chromium" || platform === "android-other" ? (
          <ol className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <li className="flex items-start gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-2xs">
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  1. Abra o menu do navegador
                </p>
                <p className="text-xs text-slate-600">
                  Toque nos três pontinhos no canto superior direito.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-2xs">
                <Download className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  2. Toque em &ldquo;Instalar aplicativo&rdquo;
                </p>
                <p className="text-xs text-slate-600">
                  Ou selecione &ldquo;Adicionar à tela inicial&rdquo;.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-2xs">
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  3. Confirme a instalação
                </p>
                <p className="text-xs text-slate-600">
                  O aplicativo ficará disponível junto aos seus outros apps.
                </p>
              </div>
            </li>
          </ol>
        ) : null}

        {platform === "desktop" && !canNativePrompt ? (
          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <ExternalLink
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              No computador, clique no ícone de instalação na barra de endereços
              do Chrome/Edge ou abra o link no celular para instalar na tela
              inicial.
            </p>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
