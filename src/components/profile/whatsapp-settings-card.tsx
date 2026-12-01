"use client";

import { CheckCircle2, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";

interface WhatsappErrorResponse {
  error?: {
    message?: string;
  };
}

interface WhatsappSuccessResponse {
  user?: {
    whatsappMasked?: string;
  };
}

export function WhatsappSettingsCard({
  initialWhatsappMasked,
}: {
  initialWhatsappMasked: string;
}) {
  const router = useRouter();
  const [masked, setMasked] = useState(initialWhatsappMasked);
  const [whatsapp, setWhatsapp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const hasWhatsapp = masked.trim().length > 0;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/profile/whatsapp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsapp }),
      });

      if (!response.ok) {
        const errBody = (await response
          .json()
          .catch(() => ({}))) as WhatsappErrorResponse;
        setErrorMessage(
          errBody.error?.message ?? "Não foi possível salvar o WhatsApp.",
        );
        return;
      }

      const data = (await response.json()) as WhatsappSuccessResponse;
      const nextMasked = data.user?.whatsappMasked ?? "";
      setMasked(nextMasked);
      setWhatsapp("");
      setSuccessMessage("WhatsApp atualizado com sucesso.");
      router.refresh();
    } catch {
      setErrorMessage("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="whatsapp"
      className={`rounded-2xl border p-4 ${
        hasWhatsapp
          ? "border-slate-200 bg-white"
          : "border-amber-300 bg-amber-50/70"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <Phone className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>WhatsApp de contato</span>
        </h2>
        {hasWhatsapp ? (
          <span className="font-mono text-xs font-semibold text-slate-700">
            {masked}
          </span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
            Obrigatório para anunciar
          </span>
        )}
      </div>

      <p className="mb-3 text-xs text-slate-600">
        {hasWhatsapp
          ? "Seu número fica criptografado e só é liberado quando você aprova uma reserva ou contato."
          : "Cadastre seu WhatsApp com DDD para publicar vagas, classificados ou serviços no condomínio."}
      </p>

      {errorMessage ? (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="mb-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2.5 sm:flex-row"
      >
        <label htmlFor="profile-whatsapp" className="sr-only">
          Número de WhatsApp com DDD
        </label>
        <input
          id="profile-whatsapp"
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="Ex: (11) 98765-4321"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? "Salvando..."
            : hasWhatsapp
              ? "Atualizar"
              : "Salvar WhatsApp"}
        </button>
      </form>
    </section>
  );
}
