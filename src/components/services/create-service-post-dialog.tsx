"use client";

import {
  CalendarClock,
  GraduationCap,
  HandHelping,
  HeartPulse,
  Laptop,
  type LucideIcon,
  MoreHorizontal,
  PawPrint,
  Sparkles,
  SprayCan,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type {
  ServiceCategory,
  ServiceDirection,
} from "@/generated/prisma/client";
import {
  maskBrTimeInput,
  parseTimeMinutes,
} from "@/lib/client/garage-schedule";
import { emitNotificationsUpdated } from "@/lib/client/live-events";
import {
  formatServiceAvailability,
  SERVICE_PERIOD_OPTIONS,
  type ServicePeriodKey,
  type ServiceQuickWhenKey,
  WEEKDAY_OPTIONS,
  type WeekdayKey,
} from "@/lib/client/service-schedule";
import { SERVICE_CATEGORY_OPTIONS } from "@/modules/services/categories";
import type { ServicePostDto } from "@/modules/services/schema";

const CATEGORY_ICONS: Record<ServiceCategory, LucideIcon> = {
  ALIMENTACAO: UtensilsCrossed,
  AULAS: GraduationCap,
  ESTETICA: Sparkles,
  LIMPEZA: SprayCan,
  MANUTENCAO: Wrench,
  OUTROS: MoreHorizontal,
  PETS: PawPrint,
  SAUDE: HeartPulse,
  TECNOLOGIA: Laptop,
};

const WEEKDAYS_MON_FRI: WeekdayKey[] = ["seg", "ter", "qua", "qui", "sex"];
const WEEKDAYS_WEEKEND: WeekdayKey[] = ["sab", "dom"];
const WEEKDAYS_ALL: WeekdayKey[] = [
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sab",
  "dom",
];

function sameDaySet(a: WeekdayKey[], b: WeekdayKey[]): boolean {
  return a.length === b.length && b.every((d) => a.includes(d));
}

export function CreateServicePostDialog({
  open,
  initialDirection = "OFFER",
  onClose,
  onCreated,
}: {
  open: boolean;
  initialDirection?: ServiceDirection;
  onClose: () => void;
  onCreated: (post: ServicePostDto) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [direction, setDirection] =
    useState<ServiceDirection>(initialDirection);
  const [category, setCategory] = useState<ServiceCategory>("MANUTENCAO");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [hasPrice, setHasPrice] = useState(false);
  const [priceBrl, setPriceBrl] = useState("");

  const [quickWhen, setQuickWhen] = useState<ServiceQuickWhenKey | null>(null);
  const [selectedDays, setSelectedDays] = useState<WeekdayKey[]>([]);
  const [selectedPeriods, setSelectedPeriods] = useState<ServicePeriodKey[]>(
    [],
  );
  const [useCustomTime, setUseCustomTime] = useState(false);
  const [customStartTime, setCustomStartTime] = useState("09:00");
  const [customEndTime, setCustomEndTime] = useState("18:00");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    dialog.setAttribute("closedby", "any");
    if (open && !dialog.open) {
      setDirection(initialDirection);
      setErrorMessage(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialDirection]);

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

  function toggleWeekday(day: WeekdayKey) {
    setQuickWhen(null);
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function applyQuickDayGroup(days: WeekdayKey[]) {
    setQuickWhen(null);
    setSelectedDays((prev) => (sameDaySet(prev, days) ? [] : days));
  }

  function toggleQuickWhen(key: ServiceQuickWhenKey) {
    setSelectedDays([]);
    setQuickWhen((prev) => (prev === key ? null : key));
    if (key === "flexible") {
      setSelectedPeriods([]);
      setUseCustomTime(false);
    }
  }

  function togglePeriod(period: ServicePeriodKey) {
    if (quickWhen === "flexible") {
      setQuickWhen(null);
    }
    setUseCustomTime(false);
    setSelectedPeriods((prev) =>
      prev.includes(period)
        ? prev.filter((p) => p !== period)
        : [...prev, period],
    );
  }

  function clearAvailability() {
    setQuickWhen(null);
    setSelectedDays([]);
    setSelectedPeriods([]);
    setUseCustomTime(false);
  }

  const availabilityPreview = formatServiceAvailability({
    quickWhen,
    days: selectedDays,
    periods: selectedPeriods,
    useCustomTime,
    customStartTime,
    customEndTime,
  });

  function parseOptionalPriceCents(): number | null | "invalid" {
    if (!hasPrice) {
      return null;
    }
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

  function resetForm() {
    setTitle("");
    setDescription("");
    setHasPrice(false);
    setPriceBrl("");
    clearAvailability();
    setCustomStartTime("09:00");
    setCustomEndTime("18:00");
    setDirection(initialDirection);
    setCategory("MANUTENCAO");
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsedPriceCents = parseOptionalPriceCents();
    if (parsedPriceCents === "invalid") {
      setErrorMessage("Informe um valor válido maior que zero.");
      return;
    }

    if (useCustomTime && quickWhen !== "flexible") {
      const startMin = parseTimeMinutes(customStartTime);
      const endMin = parseTimeMinutes(customEndTime);
      if (startMin === null || endMin === null || endMin <= startMin) {
        setErrorMessage(
          "Informe horários válidos (o término deve ser maior que o início).",
        );
        return;
      }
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
            availabilityPreview.length > 0 ? availabilityPreview : null,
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

      if (body.post.direction === "REQUEST") {
        emitNotificationsUpdated();
      }
      resetForm();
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
          {direction === "OFFER" ? "Oferecer serviço" : "Solicitar serviço"}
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

      <form
        onSubmit={handleSubmit}
        className="max-h-[82dvh] space-y-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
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
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
              direction === "OFFER"
                ? "border-teal-700 bg-teal-50 text-teal-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ofereço serviço</span>
          </button>
          <button
            type="button"
            onClick={() => setDirection("REQUEST")}
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
              direction === "REQUEST"
                ? "border-indigo-700 bg-indigo-50 text-indigo-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <HandHelping className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preciso de serviço</span>
          </button>
        </div>

        <fieldset className="m-0 space-y-1.5 border-0 p-0">
          <legend className="text-xs font-semibold text-slate-700">
            Categoria
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {SERVICE_CATEGORY_OPTIONS.map((opt) => {
              const Icon = CATEGORY_ICONS[opt.value];
              const isSelected = category === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCategory(opt.value)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <label
            htmlFor="service-title"
            className="block text-xs font-semibold text-slate-700"
          >
            {direction === "OFFER" ? "O que você faz?" : "Do que você precisa?"}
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
            Detalhes
          </label>
          <textarea
            id="service-description"
            required
            minLength={5}
            maxLength={1500}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              direction === "OFFER"
                ? "Conte sua experiência, o que inclui ou diferenciais."
                : "Descreva o que precisa, tamanho/modelo ou detalhes úteis."
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800">
              {direction === "OFFER"
                ? "Dias e horários de atendimento (opcional)"
                : "Para quando você precisa? (opcional)"}
            </p>
            {availabilityPreview ? (
              <button
                type="button"
                onClick={clearAvailability}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
              >
                Limpar
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {direction === "REQUEST"
              ? (
                  [
                    { key: "today", label: "Hoje" },
                    { key: "tomorrow", label: "Amanhã" },
                    { key: "urgent", label: "O quanto antes" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => toggleQuickWhen(preset.key)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      quickWhen === preset.key
                        ? "bg-indigo-700 text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))
              : null}

            <button
              type="button"
              onClick={() => applyQuickDayGroup(WEEKDAYS_MON_FRI)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                quickWhen === null && sameDaySet(selectedDays, WEEKDAYS_MON_FRI)
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              Seg a Sex
            </button>
            <button
              type="button"
              onClick={() => applyQuickDayGroup(WEEKDAYS_WEEKEND)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                quickWhen === null && sameDaySet(selectedDays, WEEKDAYS_WEEKEND)
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              Fim de semana
            </button>
            <button
              type="button"
              onClick={() => applyQuickDayGroup(WEEKDAYS_ALL)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                quickWhen === null && sameDaySet(selectedDays, WEEKDAYS_ALL)
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              Todos os dias
            </button>
            <button
              type="button"
              onClick={() => toggleQuickWhen("flexible")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                quickWhen === "flexible"
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              A combinar
            </button>
          </div>

          {quickWhen !== "flexible" ? (
            <>
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_OPTIONS.map((day) => {
                  const active =
                    quickWhen === null && selectedDays.includes(day.key);
                  return (
                    <button
                      key={day.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleWeekday(day.key)}
                      className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-teal-700 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {SERVICE_PERIOD_OPTIONS.map((period) => {
                  const active =
                    !useCustomTime && selectedPeriods.includes(period.key);
                  return (
                    <button
                      key={period.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => togglePeriod(period.key)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-teal-100 text-teal-900 ring-1 ring-teal-700/30"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {period.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={useCustomTime}
                  onClick={() => {
                    setSelectedPeriods([]);
                    setUseCustomTime((prev) => !prev);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    useCustomTime
                      ? "bg-teal-100 text-teal-900 ring-1 ring-teal-700/30"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Horário específico
                </button>
              </div>

              {useCustomTime ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="service-start-time"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Das (24h)
                    </label>
                    <input
                      id="service-start-time"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={customStartTime}
                      onChange={(e) =>
                        setCustomStartTime(maskBrTimeInput(e.target.value))
                      }
                      placeholder="09:00"
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="service-end-time"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Até (24h)
                    </label>
                    <input
                      id="service-end-time"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={customEndTime}
                      onChange={(e) =>
                        setCustomEndTime(maskBrTimeInput(e.target.value))
                      }
                      placeholder="18:00"
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {availabilityPreview ? (
            <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3 py-2 text-xs font-medium text-teal-900">
              <CalendarClock
                className="h-4 w-4 shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <span>{availabilityPreview}</span>
            </div>
          ) : null}
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              {direction === "OFFER" ? "Valor do serviço" : "Orçamento"}
            </span>
            <div className="flex gap-1 rounded-lg bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setHasPrice(false)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  !hasPrice
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                A combinar
              </button>
              <button
                type="button"
                onClick={() => setHasPrice(true)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  hasPrice
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                Definir R$
              </button>
            </div>
          </div>

          {hasPrice ? (
            <div>
              <label htmlFor="service-price" className="sr-only">
                {direction === "OFFER"
                  ? "Valor em reais"
                  : "Orçamento estimado em reais"}
              </label>
              <input
                id="service-price"
                type="text"
                inputMode="decimal"
                value={priceBrl}
                onChange={(e) => setPriceBrl(e.target.value)}
                placeholder={
                  direction === "OFFER"
                    ? "Ex: 120,00"
                    : "Ex: 150,00 (máximo desejado)"
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting
              ? "Publicando..."
              : direction === "OFFER"
                ? "Publicar oferta de serviço"
                : "Enviar solicitação aos vizinhos"}
          </button>
          <p className="text-center text-[11px] text-slate-500">
            {direction === "REQUEST"
              ? "Vizinhos com alertas de serviços ativos receberão uma notificação."
              : "Você será notificado se algum morador entrar em contato por este anúncio."}
          </p>
        </div>
      </form>
    </dialog>
  );
}
