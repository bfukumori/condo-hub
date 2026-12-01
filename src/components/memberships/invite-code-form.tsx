"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";
import { extractCondominiumSlug } from "@/lib/client/invite-link";

interface LookupErrorResponse {
  error?: {
    message?: string;
  };
}

export function InviteCodeForm() {
  const router = useRouter();
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const slug = extractCondominiumSlug(inviteCode);
    if (!slug) {
      setErrorMessage("Informe um código ou link de convite válido.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/condominiums/${encodeURIComponent(slug)}`,
      );

      if (!response.ok) {
        if (response.status === 404) {
          setErrorMessage(
            "Condomínio não encontrado. Verifique o código ou peça um novo link ao síndico.",
          );
          return;
        }
        const errBody = (await response
          .json()
          .catch(() => ({}))) as LookupErrorResponse;
        setErrorMessage(
          errBody.error?.message ?? "Não foi possível validar o condomínio.",
        );
        return;
      }

      router.push(`/join/${encodeURIComponent(slug)}`);
    } catch {
      setErrorMessage("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
    >
      <div className="space-y-1.5">
        <label
          htmlFor="invite-code"
          className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
        >
          Link ou código do condomínio
        </label>
        <input
          id="invite-code"
          name="inviteCode"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          required
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value)}
          placeholder="Ex: moov ou https://.../join/moov"
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <p className="text-xs text-slate-500">
          Peça o link de convite ou o código ao síndico ou à administração.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span>{submitting ? "Verificando..." : "Continuar"}</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}
