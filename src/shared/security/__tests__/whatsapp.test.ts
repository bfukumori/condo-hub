import { describe, expect, it } from "vitest";
import { AppError } from "@/shared/http/errors";
import {
  buildWhatsappMeUrl,
  decryptWhatsapp,
  encryptWhatsapp,
  maskWhatsapp,
  normalizeBrazilianWhatsapp,
} from "../whatsapp";

const TEST_HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_HEX_KEY =
  "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

describe("whatsapp security helpers", () => {
  it("normalizes Brazilian mobile numbers with or without formatting and country code", () => {
    expect(normalizeBrazilianWhatsapp("(11) 98765-4389")).toBe("11987654389");
    expect(normalizeBrazilianWhatsapp("+55 11 98765-4389")).toBe("11987654389");
    expect(normalizeBrazilianWhatsapp("5511987654389")).toBe("11987654389");
    expect(normalizeBrazilianWhatsapp("1134567889")).toBe("1134567889");
  });

  it("rejects invalid phone numbers", () => {
    expect(() => normalizeBrazilianWhatsapp("123")).toThrow(AppError);
    expect(() => normalizeBrazilianWhatsapp("01987654321")).toThrow(AppError);
    expect(() => normalizeBrazilianWhatsapp("11887654321")).toThrow(AppError);
  });

  it("deterministically masks 11-digit and 10-digit WhatsApp numbers", () => {
    expect(maskWhatsapp("(11) 98765-4389")).toBe("(11) 9****-**89");
    expect(maskWhatsapp("5511987654389")).toBe("(11) 9****-**89");
    expect(maskWhatsapp("1134567889")).toBe("(11) 3***-**89");
  });

  it("encrypts with AES-256-GCM using unique random IVs and decrypts back to normalized digits", () => {
    const encryptedA = encryptWhatsapp("(11) 98765-4389", TEST_HEX_KEY);
    const encryptedB = encryptWhatsapp("(11) 98765-4389", TEST_HEX_KEY);

    expect(encryptedA).not.toBe(encryptedB);
    expect(encryptedA.startsWith("v1:")).toBe(true);
    expect(encryptedA).not.toContain("987654389");

    expect(decryptWhatsapp(encryptedA, TEST_HEX_KEY)).toBe("11987654389");
    expect(decryptWhatsapp(encryptedB, TEST_HEX_KEY)).toBe("11987654389");
  });

  it("fails decryption when ciphertext, auth tag, or key is tampered", () => {
    const encrypted = encryptWhatsapp("11987654389", TEST_HEX_KEY);
    const parts = encrypted.split(":");
    const tamperedCipher = `${parts[0]}:${parts[1]}:${parts[2]}:AAAA`;
    const tamperedTag = `${parts[0]}:${parts[1]}:AAAA:${parts[3]}`;

    expect(() => decryptWhatsapp(tamperedCipher, TEST_HEX_KEY)).toThrow(
      AppError,
    );
    expect(() => decryptWhatsapp(tamperedTag, TEST_HEX_KEY)).toThrow(AppError);
    expect(() => decryptWhatsapp(encrypted, OTHER_HEX_KEY)).toThrow(AppError);
    expect(() => decryptWhatsapp("invalid-format", TEST_HEX_KEY)).toThrow(
      AppError,
    );
  });

  it("builds wa.me URLs with optional contextual message", () => {
    expect(buildWhatsappMeUrl("11987654389")).toBe(
      "https://wa.me/5511987654389",
    );
    expect(buildWhatsappMeUrl("11987654389", "Olá vizinho!")).toBe(
      "https://wa.me/5511987654389?text=Ol%C3%A1%20vizinho!",
    );
  });
});
