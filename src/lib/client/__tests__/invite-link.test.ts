import { describe, expect, it } from "vitest";
import { extractCondominiumSlug } from "../invite-link";

describe("extractCondominiumSlug", () => {
  it("accepts plain slugs with trimming and lowercase normalization", () => {
    expect(extractCondominiumSlug("moov")).toBe("moov");
    expect(extractCondominiumSlug("  Residencial-Moov  ")).toBe(
      "residencial-moov",
    );
    expect(extractCondominiumSlug("torre-01")).toBe("torre-01");
  });

  it("extracts slug from full http and https invite URLs", () => {
    expect(extractCondominiumSlug("https://condohub.app/join/moov")).toBe(
      "moov",
    );
    expect(
      extractCondominiumSlug("http://localhost:3000/join/residencial-moov/"),
    ).toBe("residencial-moov");
    expect(
      extractCondominiumSlug(
        "https://condohub.app/join/Moov-Club?utm_source=whatsapp#convite",
      ),
    ).toBe("moov-club");
  });

  it("extracts slug from relative paths and schemeless domain paths", () => {
    expect(extractCondominiumSlug("/join/moov")).toBe("moov");
    expect(extractCondominiumSlug("join/moov/")).toBe("moov");
    expect(extractCondominiumSlug("condohub.app/join/moov?ref=1")).toBe("moov");
    expect(extractCondominiumSlug("localhost:3000/join/residencial-moov")).toBe(
      "residencial-moov",
    );
  });

  it("rejects empty, too-short, too-long, or invalid slug inputs", () => {
    expect(extractCondominiumSlug("")).toBeNull();
    expect(extractCondominiumSlug("   ")).toBeNull();
    expect(extractCondominiumSlug("a")).toBeNull();
    expect(extractCondominiumSlug("a".repeat(81))).toBeNull();
    expect(extractCondominiumSlug("-moov")).toBeNull();
    expect(extractCondominiumSlug("moov-")).toBeNull();
    expect(extractCondominiumSlug("moov--club")).toBeNull();
    expect(extractCondominiumSlug("moov club")).toBeNull();
    expect(extractCondominiumSlug("moov_club")).toBeNull();
  });

  it("rejects non-/join/ URLs, extra path segments, and malformed encoding", () => {
    expect(extractCondominiumSlug("https://condohub.app/login")).toBeNull();
    expect(
      extractCondominiumSlug("https://condohub.app/join/moov/extra"),
    ).toBeNull();
    expect(extractCondominiumSlug("/login")).toBeNull();
    expect(
      extractCondominiumSlug("https://condohub.app/join/%E0%A4%A"),
    ).toBeNull();
    expect(extractCondominiumSlug("/join/%E0%A4%A")).toBeNull();
    expect(extractCondominiumSlug("https://not a valid url")).toBeNull();
  });
});
