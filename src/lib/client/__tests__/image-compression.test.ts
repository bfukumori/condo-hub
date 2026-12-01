import { describe, expect, it } from "vitest";
import {
  computeScaledDimensions,
  normalizeRotation,
} from "../image-compression";

describe("client image compression dimension scaling", () => {
  it("downscales images wider than 1080px while preserving aspect ratio", () => {
    expect(computeScaledDimensions(2160, 1440, 1080)).toEqual({
      width: 1080,
      height: 720,
    });
    expect(computeScaledDimensions(4000, 3000, 1080)).toEqual({
      width: 1080,
      height: 810,
    });
  });

  it("does not upscale images already <= 1080px wide", () => {
    expect(computeScaledDimensions(800, 600, 1080)).toEqual({
      width: 800,
      height: 600,
    });
    expect(computeScaledDimensions(1080, 1920, 1080)).toEqual({
      width: 1080,
      height: 1920,
    });
  });

  it("normalizes rotation angles into 90-degree quadrants", () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(90)).toBe(90);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(-180)).toBe(180);
  });
});
