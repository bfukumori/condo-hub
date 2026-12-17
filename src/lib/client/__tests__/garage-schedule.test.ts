import { describe, expect, it } from "vitest";
import {
  computeGarageScheduleEndsAt,
  formatGarageSchedule,
  formatIsoToBrDate,
  getPresetDates,
  getTimePresetRange,
  maskBrDateInput,
  maskBrTimeInput,
  parseBrDateToIso,
  validateGarageSchedule,
} from "../garage-schedule";

describe("garage-schedule helpers", () => {
  const wednesday = new Date(2026, 11, 16, 15, 0, 0); // 16/12/2026 (Wed)

  it("computes today, tomorrow, and weekend presets in local calendar dates", () => {
    expect(getPresetDates("today", wednesday)).toEqual({
      startDate: "2026-12-16",
      endDate: "2026-12-16",
      multiDay: false,
    });

    expect(getPresetDates("tomorrow", wednesday)).toEqual({
      startDate: "2026-12-17",
      endDate: "2026-12-17",
      multiDay: false,
    });

    expect(getPresetDates("weekend", wednesday)).toEqual({
      startDate: "2026-12-19",
      endDate: "2026-12-20",
      multiDay: true,
    });
  });

  it("returns expected time preset ranges", () => {
    expect(getTimePresetRange("morning")).toEqual({
      startTime: "08:00",
      endTime: "12:00",
    });
    expect(getTimePresetRange("evening")).toEqual({
      startTime: "18:00",
      endTime: "23:00",
    });
  });

  it("validates date and time ordering", () => {
    expect(
      validateGarageSchedule({
        startDate: "2026-12-16",
        endDate: "2026-12-16",
        startTime: "14:00",
        endTime: "18:00",
      }),
    ).toBeNull();

    expect(
      validateGarageSchedule({
        startDate: "2026-12-16",
        endDate: "2026-12-16",
        startTime: "18:00",
        endTime: "14:00",
      }),
    ).toBe("O horário de término deve ser maior que o de início.");

    expect(
      validateGarageSchedule({
        startDate: "2026-12-18",
        endDate: "2026-12-16",
        startTime: "08:00",
        endTime: "12:00",
      }),
    ).toBe("A data final deve ser igual ou posterior à data inicial.");
  });

  it("formats single-day and multi-day schedules in friendly pt-BR", () => {
    expect(
      formatGarageSchedule({
        startDate: "2026-12-16",
        endDate: "2026-12-16",
        startTime: "14:00",
        endTime: "20:00",
        now: wednesday,
      }),
    ).toBe("Hoje (16/12), das 14:00 às 20:00");

    expect(
      formatGarageSchedule({
        startDate: "2026-12-17",
        endDate: "2026-12-17",
        startTime: "08:00",
        endTime: "12:00",
        now: wednesday,
      }),
    ).toBe("Amanhã (17/12), das 08:00 às 12:00");

    expect(
      formatGarageSchedule({
        startDate: "2026-12-19",
        endDate: "2026-12-20",
        startTime: "08:00",
        endTime: "22:00",
        now: wednesday,
      }),
    ).toBe("Sáb, 19/12 (08:00) até Dom, 20/12 (22:00)");
  });

  it("formats, parses, and masks Brazilian DD/MM/AAAA dates and HH:MM times", () => {
    expect(formatIsoToBrDate("2026-12-16")).toBe("16/12/2026");
    expect(formatIsoToBrDate("invalid")).toBe("");

    expect(parseBrDateToIso("16/12/2026")).toBe("2026-12-16");
    expect(parseBrDateToIso("31/02/2026")).toBeNull();
    expect(parseBrDateToIso("16/12/26")).toBeNull();

    expect(maskBrDateInput("16122026")).toBe("16/12/2026");
    expect(maskBrDateInput("16/12")).toBe("16/12");
    expect(maskBrTimeInput("1430")).toBe("14:30");
    expect(maskBrTimeInput("08")).toBe("08");
  });

  it("computes local end-of-loan ISO timestamp from schedule dates and endTime", () => {
    const singleDayIso = computeGarageScheduleEndsAt({
      startDate: "2026-12-16",
      endTime: "23:00",
    });
    expect(singleDayIso).not.toBeNull();
    const singleDay = new Date(singleDayIso ?? "");
    expect(singleDay.getFullYear()).toBe(2026);
    expect(singleDay.getMonth()).toBe(11);
    expect(singleDay.getDate()).toBe(16);
    expect(singleDay.getHours()).toBe(23);
    expect(singleDay.getMinutes()).toBe(0);

    const multiDayIso = computeGarageScheduleEndsAt({
      startDate: "2026-12-19",
      endDate: "2026-12-20",
      endTime: "18:30",
    });
    expect(multiDayIso).not.toBeNull();
    const multiDay = new Date(multiDayIso ?? "");
    expect(multiDay.getDate()).toBe(20);
    expect(multiDay.getHours()).toBe(18);
    expect(multiDay.getMinutes()).toBe(30);

    expect(
      computeGarageScheduleEndsAt({
        startDate: "invalid",
        endTime: "23:00",
      }),
    ).toBeNull();
  });
});
