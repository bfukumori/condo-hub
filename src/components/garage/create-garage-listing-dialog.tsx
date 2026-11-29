"use client";

import { X } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type { GarageListingType } from "@/generated/prisma/client";
import type { PinCoordinates } from "@/lib/client/floor-plan";
import type { GarageListingDto, GarageMapDto } from "@/modules/garage/schema";
import { GarageFloorPlan } from "./garage-floor-plan";

const MODALITY_OPTIONS: Array<{ value: GarageListingType; label: string }> = [
  { value: "MONTHLY", label: "Mensal" },
  { value: "DAILY", label: "Diária" },
  { value: "LOAN", label: "Empréstimo" },
  { value: "REQUEST", label: "Pedido de Vaga" },
];

export function CreateGarageListingDialog({
  open,
  maps,
  onClose,
  onCreated,
}: {
  open: boolean;
  maps: GarageMapDto[];
  onClose: () => void;
  onCreated: (listing: GarageListingDto) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<GarageListingType>("MONTHLY");
  const [title, setTitle] = useState("");
  const [priceBrl, setPriceBrl] = useState("");
  const [availabilityText, setAvailabilityText] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedMapId, setSelectedMapId] = useState<string>("");
  const [selectedPin, setSelectedPin] = useState<PinCoordinates | null>(null);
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

  const selectedMap = maps.find((m) => m.id === selectedMapId) ?? null;
  const requiresPrice = type === "MONTHLY" || type === "DAILY";

  function parsePriceCents(): number | null {
    if (type === "LOAN") {
      return 0;
    }
    if (type === "REQUEST" && priceBrl.trim().length === 0) {
      return null;
    }
    const normalized = priceBrl.replace(/\s+/g, "").replace(",", ".");
    const numeric = Number.parseFloat(normalized);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return -1;
    }
    return Math.round(numeric * 100);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const priceCents = parsePriceCents();
    if (requiresPrice && (priceCents === null || priceCents <= 0)) {
      setErrorMessage("Informe um valor válido maior que zero.");
      return;
    }

    if (selectedMap && !selectedPin) {
      setErrorMessage("Toque na planta para marcar a posição da vaga.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/garage-listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title,
          priceCents: priceCents === -1 ? null : priceCents,
          availabilityText,
          notes: notes.trim().length > 0 ? notes.trim() : null,
          mapId: selectedMap ? selectedMap.id : null,
          pinX: selectedMap && selectedPin ? selectedPin.pinX : null,
          pinY: selectedMap && selectedPin ? selectedPin.pinY : null,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        listing?: GarageListingDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.listing) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível publicar o anúncio de vaga.",
        );
        return;
      }

      setTitle("");
      setPriceBrl("");
      setAvailabilityText("");
      setNotes("");
      setSelectedMapId("");
      setSelectedPin(null);
      setType("MONTHLY");
      onCreated(body.listing);
      dialogRef.current?.close();
    } catch {
      setErrorMessage("Erro de conexão ao publicar vaga.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="create-garage-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <h1
          id="create-garage-title"
          className="text-base font-bold text-slate-900"
        >
          Anunciar vaga ou pedido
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
          {MODALITY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setType(option.value);
                if (option.value === "LOAN") {
                  setPriceBrl("");
                }
                if (option.value === "REQUEST") {
                  setSelectedMapId("");
                  setSelectedPin(null);
                }
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                type === option.value
                  ? "border-teal-700 bg-teal-50 text-teal-800"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="garage-title"
            className="block text-xs font-semibold text-slate-700"
          >
            Título
          </label>
          <input
            id="garage-title"
            type="text"
            required
            minLength={3}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              type === "REQUEST"
                ? "Ex: Procuro vaga coberta para carro pequeno"
                : "Ex: Vaga 42 coberta — Subsolo 1"
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="garage-availability"
              className="block text-xs font-semibold text-slate-700"
            >
              Disponibilidade
            </label>
            <input
              id="garage-availability"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={availabilityText}
              onChange={(e) => setAvailabilityText(e.target.value)}
              placeholder="Ex: Imediato / Finais de semana"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {type !== "LOAN" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="garage-price"
                className="block text-xs font-semibold text-slate-700"
              >
                {type === "REQUEST" ? "Orçamento (opcional)" : "Valor (R$)"}
              </label>
              <input
                id="garage-price"
                type="text"
                inputMode="decimal"
                required={requiresPrice}
                value={priceBrl}
                onChange={(e) => setPriceBrl(e.target.value)}
                placeholder={type === "DAILY" ? "30,00" : "250,00"}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          ) : (
            <div className="flex items-end">
              <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-center text-xs font-semibold text-emerald-800">
                Empréstimo gratuito
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="garage-notes"
            className="block text-xs font-semibold text-slate-700"
          >
            Observações (opcional)
          </label>
          <textarea
            id="garage-notes"
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex: Vaga próxima ao elevador da Torre A, cabe SUV."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        {type !== "REQUEST" && maps.length > 0 ? (
          <div className="space-y-2.5">
            <label
              htmlFor="garage-map-select"
              className="block text-xs font-semibold text-slate-700"
            >
              Marcar na planta (opcional)
            </label>
            <select
              id="garage-map-select"
              value={selectedMapId}
              onChange={(e) => {
                setSelectedMapId(e.target.value);
                setSelectedPin(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="">Sem marcação na planta</option>
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.floorName}
                </option>
              ))}
            </select>

            {selectedMap ? (
              <GarageFloorPlan
                mode="select"
                imageUrl={selectedMap.imageUrl}
                floorName={selectedMap.floorName}
                selectedPin={selectedPin}
                onSelectPin={setSelectedPin}
              />
            ) : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          {submitting ? "Publicando..." : "Publicar na Garagem"}
        </button>
      </form>
    </dialog>
  );
}
