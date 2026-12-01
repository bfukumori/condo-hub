import { beforeAll, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { AppError } from "@/shared/http/errors";
import { decryptWhatsapp } from "@/shared/security/whatsapp";
import type { AuthRepository, AuthUserRecord } from "../repository";
import { createAuthService } from "../service";

beforeAll(() => {
  process.env.SESSION_SECRET ??= "test-session-secret-with-at-least-32-chars";
  process.env.WHATSAPP_ENCRYPTION_KEY ??= "0123456789abcdef".repeat(4);
});

function createFakeAuthRepo() {
  const users: AuthUserRecord[] = [];
  const encryptedByUserId = new Map<string, string>();
  let seq = 1;

  const repository: AuthRepository = {
    async findUserByEmail(email) {
      return users.find((u) => u.email === email) ?? null;
    },
    async findUserByGoogleId(googleId) {
      return users.find((u) => u.googleId === googleId) ?? null;
    },
    async findSafeUserWithMemberships(userId) {
      const found = users.find((u) => u.id === userId);
      if (!found) return null;
      return {
        user: {
          id: found.id,
          email: found.email,
          fullName: found.fullName,
          whatsappMasked: found.whatsappMasked,
        },
        memberships: found.memberships,
      };
    },
    async createEmailUser(input) {
      seq += 1;
      const created: AuthUserRecord = {
        id: `user-${seq}`,
        email: input.email,
        fullName: input.fullName,
        passwordHash: input.passwordHash,
        googleId: null,
        whatsappMasked: input.whatsappMasked,
        memberships: [],
      };
      users.push(created);
      encryptedByUserId.set(created.id, input.whatsappEncrypted);
      return created;
    },
    async upsertGoogleUser(input) {
      seq += 1;
      const created: AuthUserRecord = {
        id: `user-${seq}`,
        email: input.email,
        fullName: input.fullName,
        passwordHash: null,
        googleId: input.googleId,
        whatsappMasked: "",
        memberships: [],
      };
      users.push(created);
      return created;
    },
    async updateUserWhatsapp(input) {
      const target = users.find((u) => u.id === input.userId);
      if (!target) {
        throw new AppError("USER_NOT_FOUND", 404, "Usuário não encontrado.");
      }
      encryptedByUserId.set(target.id, input.whatsappEncrypted);
      target.whatsappMasked = input.whatsappMasked;
      return target;
    },
  };

  return { users, encryptedByUserId, repository };
}

describe("auth service mandatory WhatsApp", () => {
  it("requires valid Brazilian WhatsApp during email registration and stores encrypted + masked", async () => {
    const { encryptedByUserId, repository } = createFakeAuthRepo();
    const service = createAuthService(repository);

    await expect(
      service.registerWithEmail({
        fullName: "Bruno Silva",
        email: "bruno@example.com",
        password: "Password123!",
      }),
    ).rejects.toBeInstanceOf(ZodError);

    const session = await service.registerWithEmail({
      fullName: "Bruno Silva",
      email: "bruno@example.com",
      password: "Password123!",
      whatsapp: "(11) 98765-4321",
    });

    expect(session.user.whatsappMasked).toBe("(11) 9****-**21");
    const encrypted = encryptedByUserId.get(session.user.id) ?? "";
    expect(encrypted).toMatch(/^v1:/);
    expect(decryptWhatsapp(encrypted)).toBe("11987654321");
  });

  it("allows updating WhatsApp on an existing account via updateMyWhatsapp", async () => {
    const { encryptedByUserId, repository } = createFakeAuthRepo();
    const service = createAuthService(repository);

    const googleSession = await service.authenticateWithGoogle({
      sub: "google-123",
      email: "google@example.com",
      email_verified: true,
      name: "Google User",
    });
    expect(googleSession.user.whatsappMasked).toBe("");

    await expect(
      service.updateMyWhatsapp(googleSession.user.id, { whatsapp: "123" }),
    ).rejects.toBeInstanceOf(ZodError);

    const updated = await service.updateMyWhatsapp(googleSession.user.id, {
      whatsapp: "+55 (21) 99988-7766",
    });

    expect(updated.whatsappMasked).toBe("(21) 9****-**66");
    expect(
      decryptWhatsapp(encryptedByUserId.get(googleSession.user.id) ?? ""),
    ).toBe("21999887766");
  });
});
