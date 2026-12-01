import { AppError } from "@/shared/http/errors";
import {
  resolveActiveMembership,
  type SafeUser,
} from "@/shared/security/guards";
import { hashPassword, verifyPassword } from "@/shared/security/password";
import {
  encryptWhatsapp,
  maskWhatsapp,
  normalizeBrazilianWhatsapp,
} from "@/shared/security/whatsapp";
import {
  type AuthRepository,
  type AuthUserRecord,
  createAuthRepository,
} from "./repository";
import {
  type AuthSessionResult,
  type GoogleUserInfo,
  loginInputSchema,
  registerInputSchema,
  updateWhatsappInputSchema,
} from "./schema";

function toSafeUser(record: AuthUserRecord): SafeUser {
  return {
    id: record.id,
    email: record.email,
    fullName: record.fullName,
    whatsappMasked: record.whatsappMasked,
  };
}

function toAuthSessionResult(record: AuthUserRecord): AuthSessionResult {
  const active = resolveActiveMembership(record.memberships);
  return {
    user: toSafeUser(record),
    memberships: record.memberships,
    activeCondominiumId: active?.condominiumId,
  };
}

export function createAuthService(repo?: AuthRepository) {
  const getRepo = () => repo ?? createAuthRepository();

  return {
    async registerWithEmail(rawInput: unknown): Promise<AuthSessionResult> {
      const input = registerInputSchema.parse(rawInput);
      const repository = getRepo();

      const existing = await repository.findUserByEmail(input.email);
      if (existing) {
        throw new AppError(
          "EMAIL_ALREADY_IN_USE",
          409,
          "Já existe uma conta cadastrada com este e-mail.",
        );
      }

      const normalizedWhatsapp = normalizeBrazilianWhatsapp(input.whatsapp);
      const whatsappEncrypted = encryptWhatsapp(normalizedWhatsapp);
      const whatsappMasked = maskWhatsapp(normalizedWhatsapp);

      const passwordHash = await hashPassword(input.password);
      const created = await repository.createEmailUser({
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        whatsappEncrypted,
        whatsappMasked,
      });

      return toAuthSessionResult(created);
    },

    async loginWithEmail(rawInput: unknown): Promise<AuthSessionResult> {
      const input = loginInputSchema.parse(rawInput);
      const repository = getRepo();

      const user = await repository.findUserByEmail(input.email);
      if (!user?.passwordHash) {
        throw new AppError(
          "INVALID_CREDENTIALS",
          401,
          "E-mail ou senha inválidos.",
        );
      }

      const validPassword = await verifyPassword(
        input.password,
        user.passwordHash,
      );
      if (!validPassword) {
        throw new AppError(
          "INVALID_CREDENTIALS",
          401,
          "E-mail ou senha inválidos.",
        );
      }

      return toAuthSessionResult(user);
    },

    async authenticateWithGoogle(
      profile: GoogleUserInfo,
    ): Promise<AuthSessionResult> {
      if (!profile.email_verified) {
        throw new AppError(
          "GOOGLE_EMAIL_UNVERIFIED",
          403,
          "A conta Google precisa ter um e-mail verificado.",
        );
      }

      const repository = getRepo();
      const user = await repository.upsertGoogleUser({
        googleId: profile.sub,
        email: profile.email,
        fullName: profile.name,
      });

      return toAuthSessionResult(user);
    },

    async getCurrentSessionProfile(
      userId: string,
      activeCondominiumId?: string,
    ) {
      const repository = getRepo();
      const data = await repository.findSafeUserWithMemberships(userId);
      if (!data) {
        throw new AppError("UNAUTHORIZED", 401, "Usuário não encontrado.");
      }

      const activeMembership = resolveActiveMembership(data.memberships, {
        sessionCondominiumId: activeCondominiumId,
      });

      return {
        user: data.user,
        memberships: data.memberships,
        activeMembership,
      };
    },

    async updateMyWhatsapp(
      userId: string,
      rawInput: unknown,
    ): Promise<SafeUser> {
      const input = updateWhatsappInputSchema.parse(rawInput);
      const normalizedWhatsapp = normalizeBrazilianWhatsapp(input.whatsapp);
      const whatsappEncrypted = encryptWhatsapp(normalizedWhatsapp);
      const whatsappMasked = maskWhatsapp(normalizedWhatsapp);

      const updated = await getRepo().updateUserWhatsapp({
        userId,
        whatsappEncrypted,
        whatsappMasked,
      });

      return toSafeUser(updated);
    },
  };
}
