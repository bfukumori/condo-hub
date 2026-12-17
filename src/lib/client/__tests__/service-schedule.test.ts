import { describe, expect, it } from "vitest";
import {
  formatSelectedWeekdays,
  formatServiceAvailability,
} from "../service-schedule";

describe("service-schedule helpers", () => {
  it("formats weekday selections concisely in pt-BR", () => {
    expect(formatSelectedWeekdays([])).toBe("");
    expect(formatSelectedWeekdays(["seg"])).toBe("Seg");
    expect(formatSelectedWeekdays(["seg", "qua"])).toBe("Seg e Qua");
    expect(formatSelectedWeekdays(["seg", "qua", "sex"])).toBe(
      "Seg, Qua e Sex",
    );
    expect(formatSelectedWeekdays(["ter", "qua", "qui", "sex"])).toBe(
      "Ter a Sex",
    );
    expect(formatSelectedWeekdays(["seg", "ter", "qua", "qui", "sex"])).toBe(
      "Seg a Sex",
    );
    expect(
      formatSelectedWeekdays(["seg", "ter", "qua", "qui", "sex", "sab"]),
    ).toBe("Seg a Sáb");
    expect(formatSelectedWeekdays(["sab", "dom"])).toBe("Fim de semana");
    expect(
      formatSelectedWeekdays(["dom", "seg", "ter", "qua", "qui", "sex", "sab"]),
    ).toBe("Todos os dias");
  });

  it("combines days, quick presets, periods, and custom time ranges", () => {
    expect(
      formatServiceAvailability({
        quickWhen: "flexible",
        days: ["seg"],
        periods: ["morning"],
      }),
    ).toBe("Dias e horários a combinar");

    expect(
      formatServiceAvailability({
        quickWhen: "today",
        days: [],
        periods: ["afternoon"],
      }),
    ).toBe("Hoje • Tarde (13–18h)");

    expect(
      formatServiceAvailability({
        days: ["seg", "ter", "qua", "qui", "sex"],
        periods: ["morning", "afternoon"],
      }),
    ).toBe("Seg a Sex • Manhã e Tarde");

    expect(
      formatServiceAvailability({
        days: ["sab", "dom"],
        periods: [],
        useCustomTime: true,
        customStartTime: "09:00",
        customEndTime: "14:30",
      }),
    ).toBe("Fim de semana • 09:00 às 14:30");

    expect(
      formatServiceAvailability({
        days: ["seg"],
        periods: [],
        useCustomTime: true,
        customStartTime: "18:00",
        customEndTime: "12:00",
      }),
    ).toBe("Seg");
  });
});
