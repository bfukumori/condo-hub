import { describe, expect, it } from "vitest";
import { computeScaledDimensions } from "../image-compression";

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
});
