"use client";

import { AlertCircle, CheckCircle2, X } from "lucide-react";

export function ToastBanner({
  kind,
  message,
  onDismiss,
}: {
  kind: "success" | "error";
  message: string | null;
  onDismiss: () => void;
}) {
  if (!message) {
    return null;
  }

  const isError = kind === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      className={`fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
        isError
          ? "border-rose-200 bg-rose-50 text-rose-800"
          : "border-teal-200 bg-teal-50 text-teal-900"
      }`}
    >
      <div className="flex items-center gap-2">
        {isError ? (
          <AlertCircle
            className="h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
        ) : (
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-teal-700"
            aria-hidden="true"
          />
        )}
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar aviso"
        className="rounded-lg p-1 hover:bg-black/5"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
