import crypto from "node:crypto";
import { getSecurityEnv } from "@/env";
import { AppError } from "@/shared/http/errors";

const ENCRYPTION_VERSION = "v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const HEX_64_REGEX = /^[0-9a-fA-F]{64}$/;

function resolveAesKey(hexKey?: string): Buffer {
  const keyHex = hexKey ?? getSecurityEnv().WHATSAPP_ENCRYPTION_KEY;
  if (!HEX_64_REGEX.test(keyHex)) {
    throw new AppError(
      "INVALID_ENCRYPTION_KEY",
      500,
      "Chave de criptografia do WhatsApp inválida.",
    );
  }
  return Buffer.from(keyHex, "hex");
}

/**
 * Normalizes a Brazilian phone/WhatsApp number to 10 or 11 national digits (DDD + number).
 */
export function normalizeBrazilianWhatsapp(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, "");
  const withoutCountry =
    digitsOnly.startsWith("55") &&
    (digitsOnly.length === 12 || digitsOnly.length === 13)
      ? digitsOnly.slice(2)
      : digitsOnly;

  if (withoutCountry.length !== 10 && withoutCountry.length !== 11) {
    throw new AppError(
      "INVALID_WHATSAPP",
      400,
      "Informe um número de WhatsApp válido com DDD (10 ou 11 dígitos).",
    );
  }

  const ddd = withoutCountry.slice(0, 2);
  if (!/^[1-9]{2}$/.test(ddd)) {
    throw new AppError("INVALID_WHATSAPP", 400, "DDD do WhatsApp inválido.");
  }

  if (withoutCountry.length === 11 && withoutCountry[2] !== "9") {
    throw new AppError(
      "INVALID_WHATSAPP",
      400,
      "Celular com 11 dígitos deve iniciar com 9 após o DDD.",
    );
  }

  return withoutCountry;
}

/**
 * Deterministically masks a Brazilian WhatsApp number, e.g. (11) 9****-**89.
 */
export function maskWhatsapp(rawOrNormalized: string): string {
  const normalized = normalizeBrazilianWhatsapp(rawOrNormalized);
  const ddd = normalized.slice(0, 2);
  const firstSubscriberDigit = normalized[2] ?? "";

  if (normalized.length === 11) {
    const lastTwo = normalized.slice(9);
    return `(${ddd}) ${firstSubscriberDigit}****-**${lastTwo}`;
  }

  const lastTwo = normalized.slice(8);
  return `(${ddd}) ${firstSubscriberDigit}***-**${lastTwo}`;
}

export function encryptWhatsapp(
  rawOrNormalized: string,
  hexKey?: string,
): string {
  const normalized = normalizeBrazilianWhatsapp(rawOrNormalized);
  const key = resolveAesKey(hexKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const ciphertext = Buffer.concat([
    cipher.update(normalized, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decryptWhatsapp(
  encryptedPayload: string,
  hexKey?: string,
): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_VERSION) {
    throw new AppError(
      "WHATSAPP_DECRYPT_FAILED",
      500,
      "Formato de telefone criptografado inválido.",
    );
  }

  const [, ivB64, tagB64, cipherB64] = parts;
  if (!ivB64 || !tagB64 || !cipherB64) {
    throw new AppError(
      "WHATSAPP_DECRYPT_FAILED",
      500,
      "Dados criptografados de telefone incompletos.",
    );
  }

  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(cipherB64, "base64url");

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new AppError(
      "WHATSAPP_DECRYPT_FAILED",
      500,
      "Metadados de criptografia inválidos.",
    );
  }

  try {
    const key = resolveAesKey(hexKey);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    return normalizeBrazilianWhatsapp(decrypted);
  } catch {
    throw new AppError(
      "WHATSAPP_DECRYPT_FAILED",
      500,
      "Não foi possível descriptografar o WhatsApp.",
    );
  }
}

export function buildWhatsappMeUrl(
  normalizedPhone: string,
  message?: string,
): string {
  const normalized = normalizeBrazilianWhatsapp(normalizedPhone);
  const baseUrl = `https://wa.me/55${normalized}`;
  if (!message || message.trim().length === 0) {
    return baseUrl;
  }
  return `${baseUrl}?text=${encodeURIComponent(message.trim())}`;
}
