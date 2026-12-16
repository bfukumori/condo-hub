import { describe, expect, it } from "vitest";
import {
  formatGarageSchedule,
  getPresetDates,
  getTimePresetRange,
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
});
