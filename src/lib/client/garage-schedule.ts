export type DayPreset = "today" | "tomorrow" | "weekend" | "custom";
export type TimePreset = "morning" | "afternoon" | "evening" | "all-day";

const WEEKDAY_SHORT_PT = [
  "Dom",
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatLocalDateIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatIsoToBrDate(dateIso: string): string {
  const parsed = parseLocalDateIso(dateIso);
  if (!parsed) {
    return "";
  }
  return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
}

export function parseBrDateToIso(brDate: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(brDate.trim());
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const iso = `${year}-${pad2(month)}-${pad2(day)}`;
  return parseLocalDateIso(iso) ? iso : null;
}

export function maskBrDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function maskBrTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function parseLocalDateIso(dateIso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function parseTimeMinutes(timeStr: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

export function getPresetDates(
  preset: Exclude<DayPreset, "custom">,
  now: Date = new Date(),
): { startDate: string; endDate: string; multiDay: boolean } {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (preset === "today") {
    const iso = formatLocalDateIso(base);
    return { startDate: iso, endDate: iso, multiDay: false };
  }

  if (preset === "tomorrow") {
    const tomorrow = new Date(base);
    tomorrow.setDate(base.getDate() + 1);
    const iso = formatLocalDateIso(tomorrow);
    return { startDate: iso, endDate: iso, multiDay: false };
  }

  const dayOfWeek = base.getDay();
  if (dayOfWeek === 0) {
    const iso = formatLocalDateIso(base);
    return { startDate: iso, endDate: iso, multiDay: false };
  }

  const daysUntilSaturday = 6 - dayOfWeek;
  const saturday = new Date(base);
  saturday.setDate(base.getDate() + daysUntilSaturday);
  const sunday = new Date(saturday);
  sunday.setDate(saturday.getDate() + 1);

  return {
    startDate: formatLocalDateIso(saturday),
    endDate: formatLocalDateIso(sunday),
    multiDay: true,
  };
}

export function getTimePresetRange(preset: TimePreset): {
  startTime: string;
  endTime: string;
} {
  switch (preset) {
    case "morning":
      return { startTime: "08:00", endTime: "12:00" };
    case "afternoon":
      return { startTime: "13:00", endTime: "18:00" };
    case "evening":
      return { startTime: "18:00", endTime: "23:00" };
    case "all-day":
      return { startTime: "08:00", endTime: "22:00" };
  }
}

export function validateGarageSchedule(input: {
  startDate: string;
  endDate?: string;
  startTime: string;
  endTime: string;
}): string | null {
  const start = parseLocalDateIso(input.startDate);
  if (!start) {
    return "Informe uma data inicial válida.";
  }

  const resolvedEndIso = input.endDate?.trim() || input.startDate;
  const end = parseLocalDateIso(resolvedEndIso);
  if (!end) {
    return "Informe uma data final válida.";
  }

  if (end.getTime() < start.getTime()) {
    return "A data final deve ser igual ou posterior à data inicial.";
  }

  const startMinutes = parseTimeMinutes(input.startTime);
  const endMinutes = parseTimeMinutes(input.endTime);
  if (startMinutes === null || endMinutes === null) {
    return "Informe horários válidos de início e término.";
  }

  if (resolvedEndIso === input.startDate && endMinutes <= startMinutes) {
    return "O horário de término deve ser maior que o de início.";
  }

  return null;
}

function formatDayLabel(date: Date, now: Date): string {
  const todayIso = formatLocalDateIso(now);
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );
  const tomorrowIso = formatLocalDateIso(tomorrow);
  const targetIso = formatLocalDateIso(date);
  const ddMm = `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;

  if (targetIso === todayIso) {
    return `Hoje (${ddMm})`;
  }
  if (targetIso === tomorrowIso) {
    return `Amanhã (${ddMm})`;
  }
  return `${WEEKDAY_SHORT_PT[date.getDay()]}, ${ddMm}`;
}

export function formatGarageSchedule(input: {
  startDate: string;
  endDate?: string;
  startTime: string;
  endTime: string;
  now?: Date;
}): string {
  const now = input.now ?? new Date();
  const start = parseLocalDateIso(input.startDate);
  const resolvedEndIso = input.endDate?.trim() || input.startDate;
  const end = parseLocalDateIso(resolvedEndIso);

  if (!start || !end) {
    return "";
  }

  const startLabel = formatDayLabel(start, now);
  if (resolvedEndIso === input.startDate) {
    return `${startLabel}, das ${input.startTime} às ${input.endTime}`;
  }

  const endLabel = formatDayLabel(end, now);
  return `${startLabel} (${input.startTime}) até ${endLabel} (${input.endTime})`;
}

export function computeGarageScheduleEndsAt(input: {
  startDate: string;
  endDate?: string;
  endTime: string;
}): string | null {
  const resolvedEndIso = input.endDate?.trim() || input.startDate;
  const end = parseLocalDateIso(resolvedEndIso);
  const endMinutes = parseTimeMinutes(input.endTime);

  if (!end || endMinutes === null) {
    return null;
  }

  const endsAt = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate(),
    Math.floor(endMinutes / 60),
    endMinutes % 60,
    0,
    0,
  );
  return endsAt.toISOString();
}
