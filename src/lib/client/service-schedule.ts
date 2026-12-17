import { parseTimeMinutes } from "./garage-schedule";

export type WeekdayKey = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";

export type ServicePeriodKey = "morning" | "afternoon" | "evening" | "business";

export type ServiceQuickWhenKey = "today" | "tomorrow" | "urgent" | "flexible";

export const WEEKDAY_OPTIONS: Array<{ key: WeekdayKey; label: string }> = [
  { key: "seg", label: "Seg" },
  { key: "ter", label: "Ter" },
  { key: "qua", label: "Qua" },
  { key: "qui", label: "Qui" },
  { key: "sex", label: "Sex" },
  { key: "sab", label: "Sáb" },
  { key: "dom", label: "Dom" },
];

export const SERVICE_PERIOD_OPTIONS: Array<{
  key: ServicePeriodKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "morning", label: "Manhã (08–12h)", shortLabel: "Manhã" },
  { key: "afternoon", label: "Tarde (13–18h)", shortLabel: "Tarde" },
  { key: "evening", label: "Noite (18–22h)", shortLabel: "Noite" },
  { key: "business", label: "Comercial (08–18h)", shortLabel: "Comercial" },
];

const QUICK_WHEN_LABELS: Record<ServiceQuickWhenKey, string> = {
  today: "Hoje",
  tomorrow: "Amanhã",
  urgent: "O quanto antes",
  flexible: "Dias e horários a combinar",
};

export function formatSelectedWeekdays(days: WeekdayKey[]): string {
  const ordered = WEEKDAY_OPTIONS.filter((opt) => days.includes(opt.key));
  if (ordered.length === 0) {
    return "";
  }
  if (ordered.length === WEEKDAY_OPTIONS.length) {
    return "Todos os dias";
  }

  const keys = ordered.map((d) => d.key);
  if (keys.join(",") === "seg,ter,qua,qui,sex") {
    return "Seg a Sex";
  }
  if (keys.join(",") === "seg,ter,qua,qui,sex,sab") {
    return "Seg a Sáb";
  }
  if (keys.join(",") === "sab,dom") {
    return "Fim de semana";
  }

  const indices = ordered.map((d) =>
    WEEKDAY_OPTIONS.findIndex((opt) => opt.key === d.key),
  );
  const isContiguous = indices.every(
    (idx, pos) => pos === 0 || idx === (indices[pos - 1] ?? -1) + 1,
  );
  if (isContiguous && ordered.length >= 3) {
    const first = ordered[0];
    const last = ordered[ordered.length - 1];
    if (first && last) {
      return `${first.label} a ${last.label}`;
    }
  }

  const labels = ordered.map((d) => d.label);
  if (labels.length === 1) {
    return labels[0] ?? "";
  }
  if (labels.length === 2) {
    return `${labels[0]} e ${labels[1]}`;
  }
  return `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}`;
}

function formatSelectedPeriods(periods: ServicePeriodKey[]): string {
  const ordered = SERVICE_PERIOD_OPTIONS.filter((opt) =>
    periods.includes(opt.key),
  );
  if (ordered.length === 0) {
    return "";
  }
  if (ordered.length === 1) {
    return ordered[0]?.label ?? "";
  }
  const shorts = ordered.map((p) => p.shortLabel);
  if (shorts.length === 2) {
    return `${shorts[0]} e ${shorts[1]}`;
  }
  return `${shorts.slice(0, -1).join(", ")} e ${shorts[shorts.length - 1]}`;
}

export function formatServiceAvailability(input: {
  quickWhen?: ServiceQuickWhenKey | null;
  days: WeekdayKey[];
  periods: ServicePeriodKey[];
  customStartTime?: string;
  customEndTime?: string;
  useCustomTime?: boolean;
}): string {
  if (input.quickWhen === "flexible") {
    return QUICK_WHEN_LABELS.flexible;
  }

  const dayPart = input.quickWhen
    ? QUICK_WHEN_LABELS[input.quickWhen]
    : formatSelectedWeekdays(input.days);

  let timePart = "";
  if (input.useCustomTime) {
    const startMin = parseTimeMinutes(input.customStartTime ?? "");
    const endMin = parseTimeMinutes(input.customEndTime ?? "");
    if (startMin !== null && endMin !== null && endMin > startMin) {
      timePart = `${input.customStartTime?.trim()} às ${input.customEndTime?.trim()}`;
    }
  } else {
    timePart = formatSelectedPeriods(input.periods);
  }

  if (dayPart && timePart) {
    return `${dayPart} • ${timePart}`;
  }
  return dayPart || timePart;
}
