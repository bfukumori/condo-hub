import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND_CONFIG, parseBrandConfig } from "../brand-config";

describe("brandConfig parser", () => {
  it("returns default brand config when null or invalid", () => {
    expect(parseBrandConfig(null)).toEqual(DEFAULT_BRAND_CONFIG);
    expect(parseBrandConfig({ primaryColor: "red" })).toEqual(
      DEFAULT_BRAND_CONFIG,
    );
  });

  it("parses valid white-label brandConfig", () => {
    expect(
      parseBrandConfig({
        primaryColor: "#1d4ed8",
        accentColor: "#2563eb",
        displayName: "Aurora Club",
      }),
    ).toEqual({
      primaryColor: "#1d4ed8",
      accentColor: "#2563eb",
      displayName: "Aurora Club",
    });
  });
});
