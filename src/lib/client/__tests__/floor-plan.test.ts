import { describe, expect, it } from "vitest";
import { computeNormalizedPinCoordinates } from "../floor-plan";

describe("computeNormalizedPinCoordinates", () => {
  it("normalizes pointer coordinates relative to image bounding rect", () => {
    const rect = { left: 100, top: 200, width: 400, height: 200 };

    expect(
      computeNormalizedPinCoordinates({ clientX: 300, clientY: 300, rect }),
    ).toEqual({
      pinX: 0.5,
      pinY: 0.5,
    });

    expect(
      computeNormalizedPinCoordinates({ clientX: 100, clientY: 200, rect }),
    ).toEqual({
      pinX: 0,
      pinY: 0,
    });

    expect(
      computeNormalizedPinCoordinates({ clientX: 500, clientY: 400, rect }),
    ).toEqual({
      pinX: 1,
      pinY: 1,
    });
  });

  it("clamps out-of-bounds coordinates to [0, 1]", () => {
    const rect = { left: 50, top: 50, width: 200, height: 100 };

    expect(
      computeNormalizedPinCoordinates({ clientX: 10, clientY: 500, rect }),
    ).toEqual({
      pinX: 0,
      pinY: 1,
    });
  });
});
