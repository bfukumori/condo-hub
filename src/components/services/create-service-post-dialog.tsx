"use client";

import { X } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type {
  ServiceCategory,
  ServiceDirection,
} from "@/generated/prisma/client";
import type { ServicePostDto } from "@/modules/services/schema";

const CATEGORY_OPTIONS: Array<{ value: ServiceCategory; label: string }> = [
  { value: "MANUTENCAO", label: "Manutenção" },
  { value: "AULAS", label: "Aulas" },
  { value: "ALIMENTACAO", label: "Alimentação" },
  { value: "TECNOLOGIA", label: "Tecnologia" },
  { value: "PETS", label: "Pets" },
  { value: "LIMPEZA", label: "Limpeza" },
  { value: "SAUDE", label: "Saúde" },
  { value: "ESTETICA", label: "Estética" },
  { value: "OUTROS", label: "Outros" },
];

export function CreateServicePostDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (post: ServicePostDto) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [direction, setDirection] = useState<ServiceDirection>("OFFER");
  const [category, setCategory] = useState<ServiceCategory>("MANUTENCAO");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceBrl, setPriceBrl] = useState("");
  const [availability, setAvailability] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    dialog.setAttribute("closedby", "any");
    if (open && !dialog.open) {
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

  function parseOptionalPriceCents(): number | null | "invalid" {
    const trimmed = priceBrl.trim();
    if (!trimmed) {
      return null;
    }
    const normalized = trimmed.replace(/\s+/g, "").replace(",", ".");
    const numeric = Number.parseFloat(normalized);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return "invalid";
    }
    return Math.round(numeric * 100);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsedPriceCents = parseOptionalPriceCents();
    if (parsedPriceCents === "invalid") {
      setErrorMessage("Informe um preço válido maior que zero ou deixe vazio.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direction,
          category,
          title,
          description,
          priceCents: parsedPriceCents,
          availability:
            availability.trim().length > 0 ? availability.trim() : null,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        post?: ServicePostDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.post) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível publicar o serviço.",
        );
        return;
      }

      setTitle("");
      setDescription("");
      setPriceBrl("");
      setAvailability("");
      setDirection("OFFER");
      setCategory("MANUTENCAO");
      onCreated(body.post);
      dialogRef.current?.close();
    } catch {
      setErrorMessage("Erro de conexão ao publicar serviço.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="create-service-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <h1
          id="create-service-title"
          className="text-base font-bold text-slate-900"
        >
          Publicar no Guia de Serviços
        </h1>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Fechar modal"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-4">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDirection("OFFER")}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              direction === "OFFER"
                ? "border-teal-700 bg-teal-50 text-teal-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            Ofereço serviço
          </button>
          <button
            type="button"
            onClick={() => setDirection("REQUEST")}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              direction === "REQUEST"
                ? "border-teal-700 bg-teal-50 text-teal-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            Preciso de serviço
          </button>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="service-category"
            className="block text-xs font-semibold text-slate-700"
          >
            Categoria
          </label>
          <select
            id="service-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ServiceCategory)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="service-title"
            className="block text-xs font-semibold text-slate-700"
          >
            Título
          </label>
          <input
            id="service-title"
            type="text"
            required
            minLength={3}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              direction === "OFFER"
                ? "Ex: Eletricista residencial e instalação de luminárias"
                : "Ex: Procuro passeador de cães para esta semana"
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="service-description"
            className="block text-xs font-semibold text-slate-700"
          >
            Descrição
          </label>
          <textarea
            id="service-description"
            required
            minLength={5}
            maxLength={1500}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descreva sua experiência, escopo ou necessidade."
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="service-price"
              className="block text-xs font-semibold text-slate-700"
            >
              {direction === "OFFER"
                ? "Preço (R$, opcional)"
                : "Orçamento (R$, opcional)"}
            </label>
            <input
              id="service-price"
              type="text"
              inputMode="decimal"
              value={priceBrl}
              onChange={(e) => setPriceBrl(e.target.value)}
              placeholder="Ex: 120,00 (vazio = A combinar)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="service-availability"
              className="block text-xs font-semibold text-slate-700"
            >
              Horários (opcional)
            </label>
            <input
              id="service-availability"
              type="text"
              maxLength={120}
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              placeholder="Ex: Seg a Sex após 18h"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          {submitting ? "Publicando..." : "Publicar no Guia de Serviços"}
        </button>
      </form>
    </dialog>
  );
}
