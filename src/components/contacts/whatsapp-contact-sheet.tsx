"use client";

import { ExternalLink, MessageCircle, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ContactTargetType } from "@/modules/contacts/schema";

export interface WhatsAppContactTarget {
  targetType: ContactTargetType;
  targetId: string;
  title: string;
  authorFirstName: string;
  block: string;
  unit: string;
  whatsappMasked: string;
}

export function WhatsAppContactSheet({
  target,
  onClose,
}: {
  target: WhatsAppContactTarget | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    dialog.setAttribute("closedby", "any");

    if (target && !dialog.open) {
      setErrorMessage(null);
      dialog.showModal();
    } else if (!target && dialog.open) {
      dialog.close();
    }
  }, [target]);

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

  async function handleConfirmRedirect() {
    if (!target) {
      return;
    }
    setLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/contacts/whatsapp-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: target.targetType,
          targetId: target.targetId,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        whatsappUrl?: string;
        error?: { message?: string };
      };

      if (!response.ok || !body.whatsappUrl) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível gerar o link do WhatsApp.",
        );
        return;
      }

      window.open(body.whatsappUrl, "_blank", "noopener,noreferrer");
      dialogRef.current?.close();
    } catch {
      setErrorMessage("Erro de conexão ao solicitar contato.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="whatsapp-sheet-title"
      className="mt-auto mb-0 mx-auto w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2">
          <MessageCircle
            className="h-5 w-5 text-emerald-600"
            aria-hidden="true"
          />
          <h1
            id="whatsapp-sheet-title"
            className="text-base font-bold text-slate-900"
          >
            Contato via WhatsApp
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

      {target ? (
        <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">Anúncio</p>
            <p className="text-sm font-bold text-slate-900">{target.title}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <dl className="space-y-2">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Morador</dt>
                <dd className="font-semibold text-slate-900">
                  {target.authorFirstName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Unidade</dt>
                <dd className="font-semibold text-slate-900">
                  {target.block} • {target.unit}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Telefone</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {target.whatsappMasked || "Não informado"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-xs text-teal-900">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <p>
              Para proteger a privacidade dos moradores, o número completo não é
              exibido aqui — você será redirecionado com segurança ao WhatsApp.
            </p>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {errorMessage}
            </div>
          ) : null}

          <button
            type="button"
            disabled={loading}
            onClick={handleConfirmRedirect}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>
              {loading ? "Gerando redirecionamento..." : "Abrir no WhatsApp"}
            </span>
          </button>
        </div>
      ) : null}
    </dialog>
  );
}
