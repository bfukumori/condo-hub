"use client";

import { CalendarClock, X } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type { PinCoordinates } from "@/lib/client/floor-plan";
import {
  type DayPreset,
  formatGarageSchedule,
  getPresetDates,
  getTimePresetRange,
  type TimePreset,
  validateGarageSchedule,
} from "@/lib/client/garage-schedule";
import type { GarageListingDto, GarageMapDto } from "@/modules/garage/schema";
import { GarageFloorPlan } from "./garage-floor-plan";

const DAY_PRESETS: Array<{ key: DayPreset; label: string }> = [
  { key: "today", label: "Hoje" },
  { key: "tomorrow", label: "Amanhã" },
  { key: "weekend", label: "Fim de semana" },
  { key: "custom", label: "Outra data" },
];

const TIME_PRESETS: Array<{ key: TimePreset; label: string }> = [
  { key: "morning", label: "Manhã (08–12h)" },
  { key: "afternoon", label: "Tarde (13–18h)" },
  { key: "evening", label: "Noite (18–23h)" },
  { key: "all-day", label: "Dia todo (08–22h)" },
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
  const initialDates = getPresetDates("today");
  const initialTimes = getTimePresetRange("afternoon");

  const [title, setTitle] = useState("");
  const [dayPreset, setDayPreset] = useState<DayPreset>("today");
  const [timePreset, setTimePreset] = useState<TimePreset | null>("afternoon");
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);
  const [multiDay, setMultiDay] = useState(initialDates.multiDay);
  const [startTime, setStartTime] = useState(initialTimes.startTime);
  const [endTime, setEndTime] = useState(initialTimes.endTime);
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
  const resolvedEndDate = multiDay ? endDate : startDate;
  const schedulePreview = formatGarageSchedule({
    startDate,
    endDate: resolvedEndDate,
    startTime,
    endTime,
  });

  function applyDayPreset(preset: DayPreset) {
    setDayPreset(preset);
    if (preset === "custom") {
      return;
    }
    const next = getPresetDates(preset);
    setStartDate(next.startDate);
    setEndDate(next.endDate);
    setMultiDay(next.multiDay);
  }

  function applyTimePreset(preset: TimePreset) {
    setTimePreset(preset);
    const next = getTimePresetRange(preset);
    setStartTime(next.startTime);
    setEndTime(next.endTime);
  }

  function resetForm() {
    const freshDates = getPresetDates("today");
    const freshTimes = getTimePresetRange("afternoon");
    setTitle("");
    setDayPreset("today");
    setTimePreset("afternoon");
    setStartDate(freshDates.startDate);
    setEndDate(freshDates.endDate);
    setMultiDay(freshDates.multiDay);
    setStartTime(freshTimes.startTime);
    setEndTime(freshTimes.endTime);
    setNotes("");
    setSelectedMapId("");
    setSelectedPin(null);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const scheduleError = validateGarageSchedule({
      startDate,
      endDate: resolvedEndDate,
      startTime,
      endTime,
    });
    if (scheduleError) {
      setErrorMessage(scheduleError);
      return;
    }

    if (!schedulePreview) {
      setErrorMessage("Informe os dias e horários desejados.");
      return;
    }

    if (selectedMap && !selectedPin) {
      setErrorMessage(
        "Toque na planta para marcar a região desejada ou remova a planta.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/garage-listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "REQUEST",
          title,
          priceCents: null,
          availabilityText: schedulePreview,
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
          body.error?.message ?? "Não foi possível enviar o pedido de vaga.",
        );
        return;
      }

      resetForm();
      onCreated(body.listing);
      dialogRef.current?.close();
    } catch {
      setErrorMessage("Erro de conexão ao enviar pedido de vaga.");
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
          Pedir vaga emprestada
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
            placeholder="Ex: Preciso de uma vaga para visita"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs font-semibold text-slate-800">
            Quando você precisa?
          </p>

          <div className="flex flex-wrap gap-1.5">
            {DAY_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyDayPreset(preset.key)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  dayPreset === preset.key
                    ? "bg-teal-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="garage-start-date"
                className="block text-[11px] font-medium text-slate-600"
              >
                {multiDay ? "Data inicial" : "Dia"}
              </label>
              <input
                id="garage-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setDayPreset("custom");
                  setStartDate(e.target.value);
                  if (!multiDay || e.target.value > endDate) {
                    setEndDate(e.target.value);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {multiDay ? (
              <div className="space-y-1">
                <label
                  htmlFor="garage-end-date"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Data final
                </label>
                <input
                  id="garage-end-date"
                  type="date"
                  required
                  min={startDate}
                  value={endDate}
                  onChange={(e) => {
                    setDayPreset("custom");
                    setEndDate(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            ) : (
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setMultiDay(true);
                    setEndDate(startDate);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-teal-700 hover:bg-teal-50"
                >
                  + Mais de um dia
                </button>
              </div>
            )}
          </div>

          {multiDay ? (
            <button
              type="button"
              onClick={() => {
                setMultiDay(false);
                setEndDate(startDate);
              }}
              className="text-[11px] font-medium text-slate-500 underline underline-offset-2 hover:text-slate-700"
            >
              Usar apenas um dia
            </button>
          ) : null}

          <div className="flex flex-wrap gap-1.5 pt-1">
            {TIME_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyTimePreset(preset.key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  timePreset === preset.key
                    ? "bg-teal-100 text-teal-900 ring-1 ring-teal-700/30"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="garage-start-time"
                className="block text-[11px] font-medium text-slate-600"
              >
                Das
              </label>
              <input
                id="garage-start-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => {
                  setTimePreset(null);
                  setStartTime(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="garage-end-time"
                className="block text-[11px] font-medium text-slate-600"
              >
                Até
              </label>
              <input
                id="garage-end-time"
                type="time"
                required
                value={endTime}
                onChange={(e) => {
                  setTimePreset(null);
                  setEndTime(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          {schedulePreview ? (
            <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3 py-2 text-xs font-medium text-teal-900">
              <CalendarClock
                className="h-4 w-4 shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <span>{schedulePreview}</span>
            </div>
          ) : null}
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
            placeholder="Ex: Carro pequeno, visita de família, qualquer bloco ajuda!"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        {maps.length > 0 ? (
          <div className="space-y-2.5">
            <label
              htmlFor="garage-map-select"
              className="block text-xs font-semibold text-slate-700"
            >
              Marcar região preferida na planta (opcional)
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

        <div className="space-y-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting ? "Enviando pedido..." : "Enviar pedido aos vizinhos"}
          </button>
          <p className="text-center text-[11px] text-slate-500">
            Vizinhos com alertas ativos receberão uma notificação para
            responder.
          </p>
        </div>
      </form>
    </dialog>
  );
}
