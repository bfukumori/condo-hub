"use client";

import { Clock, HandHelping, MapPin, X } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type { PinCoordinates } from "@/lib/client/floor-plan";
import type { GarageMapDto } from "@/modules/garage/schema";
import { GarageFloorPlan } from "./garage-floor-plan";

export interface OfferGarageSpotTarget {
  id: string;
  title: string;
  availabilityText: string;
  requesterName: string;
  requesterUnit: string;
}

export function OfferGarageSpotDialog({
  open,
  target,
  maps: initialMaps,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
}: {
  open: boolean;
  target: OfferGarageSpotTarget | null;
  maps?: GarageMapDto[];
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (pin: {
    spotLabel: string;
    mapId: string | null;
    pinX: number | null;
    pinY: number | null;
  }) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [maps, setMaps] = useState<GarageMapDto[]>(initialMaps ?? []);
  const [loadingMaps, setLoadingMaps] = useState(false);
  const [spotLabel, setSpotLabel] = useState("");
  const [selectedMapId, setSelectedMapId] = useState("");
  const [selectedPin, setSelectedPin] = useState<PinCoordinates | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialMaps) {
      setMaps(initialMaps);
    }
  }, [initialMaps]);

  useEffect(() => {
    if (!open || initialMaps !== undefined) {
      return;
    }
    let active = true;
    setLoadingMaps(true);
    void fetch("/api/garage-maps", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { maps?: GarageMapDto[] } | null) => {
        if (active && data?.maps) {
          setMaps(data.maps);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          setLoadingMaps(false);
        }
      });

    return () => {
      active = false;
    };
  }, [open, initialMaps]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    dialog.setAttribute("closedby", "any");

    if (open && target && !dialog.open) {
      setSpotLabel("");
      setSelectedMapId("");
      setSelectedPin(null);
      setLocalError(null);
      dialog.showModal();
    } else if ((!open || !target) && dialog.open) {
      dialog.close();
    }
  }, [open, target]);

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

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    const trimmedSpotLabel = spotLabel.trim();
    if (trimmedSpotLabel.length === 0) {
      setLocalError("Informe qual vaga você vai emprestar (ex: Vaga 42).");
      return;
    }

    if (selectedMap && !selectedPin) {
      setLocalError(
        'Toque na planta para marcar sua vaga ou selecione "Não marcar na planta".',
      );
      return;
    }

    onConfirm({
      spotLabel: trimmedSpotLabel,
      mapId: selectedMap ? selectedMap.id : null,
      pinX: selectedMap && selectedPin ? selectedPin.pinX : null,
      pinY: selectedMap && selectedPin ? selectedPin.pinY : null,
    });
  }

  const displayError = localError ?? errorMessage;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="offer-garage-spot-title"
      className="mt-auto mb-0 mx-auto w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2">
          <HandHelping className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h1
            id="offer-garage-spot-title"
            className="text-base font-bold text-slate-900"
          >
            Emprestar minha vaga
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
        <form
          onSubmit={handleSubmit}
          className="max-h-[80dvh] space-y-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-sm font-bold text-slate-900">{target.title}</p>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-800">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{target.availabilityText}</span>
            </p>
            <p className="text-xs text-slate-600">
              Vizinho: <strong>{target.requesterName}</strong> (
              {target.requesterUnit})
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="offer-garage-spot-label"
              className="block text-xs font-semibold text-slate-700"
            >
              Qual vaga você vai emprestar?
            </label>
            <input
              id="offer-garage-spot-label"
              type="text"
              required
              maxLength={100}
              value={spotLabel}
              onChange={(e) => {
                setSpotLabel(e.target.value);
                setLocalError(null);
              }}
              placeholder="Ex: Vaga 42 • Subsolo 1 (perto do elevador)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            <p className="text-[11px] text-slate-500">
              Fica salvo no app para o vizinho consultar sempre que precisar.
            </p>
          </div>

          {loadingMaps ? (
            <p className="text-xs text-slate-500">
              Carregando plantas da garagem...
            </p>
          ) : maps.length > 0 ? (
            <div className="space-y-2.5">
              <label
                htmlFor="offer-garage-map-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <MapPin
                  className="h-3.5 w-3.5 text-teal-700"
                  aria-hidden="true"
                />
                <span>Marcar minha vaga na planta (opcional)</span>
              </label>
              <p className="text-[11px] text-slate-500">
                Facilita para o vizinho encontrar exatamente onde estacionar.
              </p>
              <select
                id="offer-garage-map-select"
                value={selectedMapId}
                onChange={(e) => {
                  setSelectedMapId(e.target.value);
                  setSelectedPin(null);
                  setLocalError(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="">Não marcar na planta</option>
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
                  onSelectPin={(coords) => {
                    setSelectedPin(coords);
                    setLocalError(null);
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {displayError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {displayError}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            <HandHelping className="h-4 w-4" aria-hidden="true" />
            <span>
              {submitting ? "Confirmando..." : "Confirmar empréstimo"}
            </span>
          </button>
        </form>
      ) : null}
    </dialog>
  );
}
