"use client";

import { Building2, DoorClosed, Phone, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";
import type { CondominiumPublicDto } from "@/modules/memberships/schema";

interface RequestErrorResponse {
  error?: {
    message?: string;
  };
}

type JoinCondominiumFormProps = {
  initialWhatsappMasked?: string;
} & (
  | {
      condominiumSlug: string;
      condominiumName: string;
      condominiums?: never;
    }
  | {
      condominiums: CondominiumPublicDto[];
      condominiumSlug?: never;
      condominiumName?: never;
    }
);

export function JoinCondominiumForm(props: JoinCondominiumFormProps) {
  const router = useRouter();
  const selectableCondos = props.condominiums ?? [];
  const [selectedSlug, setSelectedSlug] = useState(
    props.condominiumSlug ?? selectableCondos[0]?.slug ?? "",
  );
  const [block, setBlock] = useState("");
  const [unit, setUnit] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasSavedWhatsapp = Boolean(
    props.initialWhatsappMasked &&
      props.initialWhatsappMasked.trim().length > 0,
  );
  const activeCondoName =
    props.condominiumName ??
    selectableCondos.find((c) => c.slug === selectedSlug)?.name ??
    selectableCondos[0]?.name ??
    "seu condomínio";
  const resolvedSlug =
    props.condominiumSlug ?? selectedSlug ?? selectableCondos[0]?.slug ?? "";

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/memberships/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          condominiumSlug: resolvedSlug,
          block,
          unit,
          ...(hasSavedWhatsapp ? {} : { whatsapp }),
        }),
      });

      if (!response.ok) {
        const errBody = (await response
          .json()
          .catch(() => ({}))) as RequestErrorResponse;
        setErrorMessage(
          errBody.error?.message ?? "Não foi possível enviar sua solicitação.",
        );
        return;
      }

      router.replace("/pending");
      router.refresh();
    } catch {
      setErrorMessage("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      {selectableCondos.length === 1 && selectableCondos[0] ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-800">
          <Building2
            className="h-4 w-4 shrink-0 text-teal-700"
            aria-hidden="true"
          />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Condomínio
            </p>
            <p className="font-bold text-slate-900">
              {selectableCondos[0].name}
            </p>
          </div>
        </div>
      ) : selectableCondos.length > 1 ? (
        <div className="space-y-1.5">
          <label
            htmlFor="join-condominium"
            className="block text-sm font-medium text-slate-700"
          >
            Condomínio
          </label>
          <select
            id="join-condominium"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {selectableCondos.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label
            htmlFor="join-block"
            className="block text-sm font-medium text-slate-700"
          >
            Bloco / Torre
          </label>
          <div className="relative">
            <Building2
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="join-block"
              name="block"
              type="text"
              enterKeyHint="next"
              required
              value={block}
              onChange={(e) => setBlock(e.target.value)}
              placeholder="Ex: Torre A"
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="join-unit"
            className="block text-sm font-medium text-slate-700"
          >
            Apartamento
          </label>
          <div className="relative">
            <DoorClosed
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="join-unit"
              name="unit"
              type="text"
              enterKeyHint={hasSavedWhatsapp ? "done" : "next"}
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Ex: 102"
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>
      </div>

      {hasSavedWhatsapp ? (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          <span>WhatsApp cadastrado</span>
          <span className="font-mono font-semibold text-slate-900">
            {props.initialWhatsappMasked}
          </span>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label
            htmlFor="join-whatsapp"
            className="block text-sm font-medium text-slate-700"
          >
            WhatsApp com DDD
          </label>
          <div className="relative">
            <Phone
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="join-whatsapp"
              name="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              enterKeyHint="done"
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="(11) 99999-8899"
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-xs leading-relaxed text-teal-900">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
          aria-hidden="true"
        />
        <p>
          Seu número é criptografado no servidor e exibido de forma mascarada
          (ex: <span className="font-mono font-semibold">(11) 9****-**99</span>
          ). Apenas moradores aprovados de <strong>{activeCondoName}</strong>{" "}
          podem solicitar contato.
        </p>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting
          ? "Enviando solicitação..."
          : "Solicitar acesso ao condomínio"}
      </button>
    </form>
  );
}
