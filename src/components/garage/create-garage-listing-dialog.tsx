"use client";

import { Calendar, CalendarClock, X } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import {
  computeGarageScheduleEndsAt,
  type DayPreset,
  formatGarageSchedule,
  formatIsoToBrDate,
  getPresetDates,
  getTimePresetRange,
  maskBrDateInput,
  maskBrTimeInput,
  parseBrDateToIso,
  type TimePreset,
  validateGarageSchedule,
} from "@/lib/client/garage-schedule";
import type { GarageListingDto } from "@/modules/garage/schema";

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

function openNativeDatePicker(input: HTMLInputElement | null) {
  if (!input) {
    return;
  }
  const pickerInput = input as HTMLInputElement & { showPicker?: () => void };
  if (typeof pickerInput.showPicker === "function") {
    pickerInput.showPicker();
  } else {
    input.focus();
    input.click();
  }
}

export function CreateGarageListingDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (listing: GarageListingDto) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const startDatePickerRef = useRef<HTMLInputElement>(null);
  const endDatePickerRef = useRef<HTMLInputElement>(null);

  const initialDates = getPresetDates("today");
  const initialTimes = getTimePresetRange("afternoon");

  const [title, setTitle] = useState("");
  const [dayPreset, setDayPreset] = useState<DayPreset>("today");
  const [timePreset, setTimePreset] = useState<TimePreset | null>("afternoon");
  const [startDateBr, setStartDateBr] = useState(() =>
    formatIsoToBrDate(initialDates.startDate),
  );
  const [endDateBr, setEndDateBr] = useState(() =>
    formatIsoToBrDate(initialDates.endDate),
  );
  const [multiDay, setMultiDay] = useState(initialDates.multiDay);
  const [startTime, setStartTime] = useState(initialTimes.startTime);
  const [endTime, setEndTime] = useState(initialTimes.endTime);
  const [notes, setNotes] = useState("");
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

  const startDateIso = parseBrDateToIso(startDateBr);
  const endDateIso = multiDay ? parseBrDateToIso(endDateBr) : startDateIso;
  const schedulePreview =
    startDateIso && endDateIso
      ? formatGarageSchedule({
          startDate: startDateIso,
          endDate: endDateIso,
          startTime,
          endTime,
        })
      : "";

  function applyDayPreset(preset: DayPreset) {
    setDayPreset(preset);
    if (preset === "custom") {
      return;
    }
    const next = getPresetDates(preset);
    setStartDateBr(formatIsoToBrDate(next.startDate));
    setEndDateBr(formatIsoToBrDate(next.endDate));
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
    setStartDateBr(formatIsoToBrDate(freshDates.startDate));
    setEndDateBr(formatIsoToBrDate(freshDates.endDate));
    setMultiDay(freshDates.multiDay);
    setStartTime(freshTimes.startTime);
    setEndTime(freshTimes.endTime);
    setNotes("");
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!startDateIso) {
      setErrorMessage("Informe uma data inicial válida no formato DD/MM/AAAA.");
      return;
    }

    if (multiDay && !endDateIso) {
      setErrorMessage("Informe uma data final válida no formato DD/MM/AAAA.");
      return;
    }

    const scheduleError = validateGarageSchedule({
      startDate: startDateIso,
      endDate: endDateIso ?? startDateIso,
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

    const endsAt = computeGarageScheduleEndsAt({
      startDate: startDateIso,
      endDate: endDateIso ?? startDateIso,
      endTime,
    });
    if (!endsAt) {
      setErrorMessage("Informe um horário de término válido.");
      return;
    }
    if (new Date(endsAt).getTime() <= Date.now()) {
      setErrorMessage("O horário de término precisa estar no futuro.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/garage-listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          availabilityText: schedulePreview,
          notes: notes.trim().length > 0 ? notes.trim() : null,
          endsAt,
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
              <div className="relative">
                <input
                  id="garage-start-date"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={startDateBr}
                  onChange={(e) => {
                    setDayPreset("custom");
                    const masked = maskBrDateInput(e.target.value);
                    setStartDateBr(masked);
                    if (!multiDay) {
                      setEndDateBr(masked);
                    }
                  }}
                  placeholder="DD/MM/AAAA"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-2.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    openNativeDatePicker(startDatePickerRef.current)
                  }
                  aria-label="Escolher data no calendário"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <input
                  ref={startDatePickerRef}
                  type="date"
                  tabIndex={-1}
                  aria-hidden="true"
                  value={startDateIso ?? ""}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDayPreset("custom");
                    const formatted = formatIsoToBrDate(e.target.value);
                    setStartDateBr(formatted);
                    if (
                      !multiDay ||
                      (endDateIso && e.target.value > endDateIso)
                    ) {
                      setEndDateBr(formatted);
                    }
                  }}
                  className="sr-only"
                />
              </div>
            </div>

            {multiDay ? (
              <div className="space-y-1">
                <label
                  htmlFor="garage-end-date"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Data final
                </label>
                <div className="relative">
                  <input
                    id="garage-end-date"
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={endDateBr}
                    onChange={(e) => {
                      setDayPreset("custom");
                      setEndDateBr(maskBrDateInput(e.target.value));
                    }}
                    placeholder="DD/MM/AAAA"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-2.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      openNativeDatePicker(endDatePickerRef.current)
                    }
                    aria-label="Escolher data final no calendário"
                    className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <input
                    ref={endDatePickerRef}
                    type="date"
                    tabIndex={-1}
                    aria-hidden="true"
                    min={startDateIso ?? undefined}
                    value={endDateIso ?? ""}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setDayPreset("custom");
                      setEndDateBr(formatIsoToBrDate(e.target.value));
                    }}
                    className="sr-only"
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setMultiDay(true);
                    setEndDateBr(startDateBr);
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
                setEndDateBr(startDateBr);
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
                Das (24h)
              </label>
              <input
                id="garage-start-time"
                type="text"
                inputMode="numeric"
                required
                maxLength={5}
                value={startTime}
                onChange={(e) => {
                  setTimePreset(null);
                  setStartTime(maskBrTimeInput(e.target.value));
                }}
                placeholder="13:00"
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="garage-end-time"
                className="block text-[11px] font-medium text-slate-600"
              >
                Até (24h)
              </label>
              <input
                id="garage-end-time"
                type="text"
                inputMode="numeric"
                required
                maxLength={5}
                value={endTime}
                onChange={(e) => {
                  setTimePreset(null);
                  setEndTime(maskBrTimeInput(e.target.value));
                }}
                placeholder="18:00"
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
