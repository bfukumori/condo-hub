import { describe, expect, it } from "vitest";
import { computePdfRenderScale, isPdfFile } from "../pdf-to-image";

describe("pdf-to-image helpers", () => {
  it("detects PDF files by MIME type or .pdf extension", () => {
    expect(isPdfFile({ type: "application/pdf", name: "planta.bin" })).toBe(
      true,
    );
    expect(isPdfFile({ type: "", name: "SUBSOLO_1.PDF" })).toBe(true);
    expect(isPdfFile({ type: "image/png", name: "planta.png" })).toBe(false);
    expect(isPdfFile({ type: "", name: "planta.webp" })).toBe(false);
  });

  it("computes clamped rendering scale targeting maxDimension on the longest side", () => {
    // Standard A4 portrait (595 x 842 pts) -> 2400 / 842 = 2.8504
    expect(computePdfRenderScale(595, 842, 2400)).toBe(2.8504);

    // Large architectural CAD sheet (4800 x 3400 pts) -> 2400 / 4800 = 0.5
    expect(computePdfRenderScale(4800, 3400, 2400)).toBe(0.5);

    // Clamps to [0.25, 4]
    expect(computePdfRenderScale(200, 150, 2400)).toBe(4);
    expect(computePdfRenderScale(20000, 10000, 2400)).toBe(0.25);

    expect(() => computePdfRenderScale(0, 800, 2400)).toThrow();
    expect(() => computePdfRenderScale(800, -10, 2400)).toThrow();
  });
});
