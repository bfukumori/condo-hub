import { getSuperAdminEmails } from "@/env";
import type {
  MembershipRole,
  MembershipStatus,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import { AppError } from "@/shared/http/errors";
import {
  type BrandConfig,
  parseBrandConfig,
} from "@/shared/theme/brand-config";
import { getSessionFromCookies, type SessionPayload } from "./session";

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  whatsappMasked: string;
}

export interface SafeMembership {
  id: string;
  userId: string;
  condominiumId: string;
  condominiumName: string;
  condominiumSlug: string;
  brandConfig?: BrandConfig;
  block: string;
  unit: string;
  role: MembershipRole;
  status: MembershipStatus;
  notifyGarageRequests?: boolean;
  notifyServiceRequests?: boolean;
}

export interface UserWithMemberships {
  user: SafeUser;
  memberships: SafeMembership[];
}

export interface SecurityLoader {
  findUserWithMemberships(userId: string): Promise<UserWithMemberships | null>;
}

export interface AuthenticatedContext {
  user: SafeUser;
  memberships: SafeMembership[];
  session: SessionPayload;
}

export interface ApprovedMembershipContext {
  user: SafeUser;
  membership: SafeMembership;
  condominiumId: string;
}

export type CondominiumAdminContext = ApprovedMembershipContext;

export function createPrismaSecurityLoader(): SecurityLoader {
  return {
    async findUserWithMemberships(userId: string) {
      const db = getPrismaClient();
      const record = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          whatsappMasked: true,
          memberships: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              userId: true,
              condominiumId: true,
              block: true,
              unit: true,
              role: true,
              status: true,
              notifyGarageRequests: true,
              notifyServiceRequests: true,
              condominium: {
                select: {
                  name: true,
                  slug: true,
                  brandConfig: true,
                },
              },
            },
          },
        },
      });

      if (!record) {
        return null;
      }

      return {
        user: {
          id: record.id,
          email: record.email,
          fullName: record.fullName,
          whatsappMasked: record.whatsappMasked,
        },
        memberships: record.memberships.map((m) => ({
          id: m.id,
          userId: m.userId,
          condominiumId: m.condominiumId,
          condominiumName: m.condominium.name,
          condominiumSlug: m.condominium.slug,
          brandConfig: parseBrandConfig(m.condominium.brandConfig),
          block: m.block,
          unit: m.unit,
          role: m.role,
          status: m.status,
          notifyGarageRequests: m.notifyGarageRequests,
          notifyServiceRequests: m.notifyServiceRequests,
        })),
      };
    },
  };
}

export interface GuardDependencies {
  getSession?: () => Promise<SessionPayload | null>;
  loader?: SecurityLoader;
}

export async function requireAuthenticatedUser(
  deps?: GuardDependencies,
): Promise<AuthenticatedContext> {
  const getSession = deps?.getSession ?? getSessionFromCookies;
  const session = await getSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", 401, "Sessão inválida ou expirada.");
  }

  const loader = deps?.loader ?? createPrismaSecurityLoader();
  const data = await loader.findUserWithMemberships(session.sub);
  if (!data) {
    throw new AppError("UNAUTHORIZED", 401, "Usuário não encontrado.");
  }

  return {
    user: data.user,
    memberships: data.memberships,
    session,
  };
}

export function resolveActiveMembership(
  memberships: SafeMembership[],
  options?: { requestedCondominiumId?: string; sessionCondominiumId?: string },
): SafeMembership | null {
  if (options?.requestedCondominiumId) {
    return (
      memberships.find(
        (m) => m.condominiumId === options.requestedCondominiumId,
      ) ?? null
    );
  }

  if (options?.sessionCondominiumId) {
    const fromSession = memberships.find(
      (m) => m.condominiumId === options.sessionCondominiumId,
    );
    if (fromSession) {
      return fromSession;
    }
  }

  return (
    memberships.find((m) => m.status === "APPROVED") ?? memberships[0] ?? null
  );
}

export async function requireApprovedMembership(
  options?: { condominiumId?: string },
  deps?: GuardDependencies,
): Promise<ApprovedMembershipContext> {
  const { user, memberships, session } = await requireAuthenticatedUser(deps);

  if (options?.condominiumId) {
    const target = memberships.find(
      (m) => m.condominiumId === options.condominiumId,
    );
    if (!target) {
      throw new AppError(
        "CROSS_TENANT_FORBIDDEN",
        403,
        "Você não pertence ao condomínio informado.",
      );
    }

    if (target.status === "PENDING") {
      throw new AppError(
        "MEMBERSHIP_PENDING",
        403,
        "Seu cadastro ainda está aguardando aprovação da administração.",
      );
    }

    if (target.status === "REJECTED") {
      throw new AppError(
        "MEMBERSHIP_REJECTED",
        403,
        "Sua solicitação de vínculo neste condomínio foi recusada.",
      );
    }

    return {
      user,
      membership: target,
      condominiumId: target.condominiumId,
    };
  }

  const resolved = resolveActiveMembership(memberships, {
    sessionCondominiumId: session.activeCondominiumId,
  });

  if (!resolved) {
    throw new AppError(
      "MEMBERSHIP_REQUIRED",
      403,
      "Você ainda não solicitou vínculo a um condomínio.",
    );
  }

  if (resolved.status === "PENDING") {
    throw new AppError(
      "MEMBERSHIP_PENDING",
      403,
      "Seu cadastro ainda está aguardando aprovação da administração.",
    );
  }

  if (resolved.status === "REJECTED") {
    throw new AppError(
      "MEMBERSHIP_REJECTED",
      403,
      "Sua solicitação de vínculo neste condomínio foi recusada.",
    );
  }

  return {
    user,
    membership: resolved,
    condominiumId: resolved.condominiumId,
  };
}

/**
 * Ensures the authenticated user has a registered WhatsApp number before publishing listings.
 */
export function assertActorHasWhatsapp(
  actor: Pick<ApprovedMembershipContext, "user">,
): void {
  if (actor.user.whatsappMasked.trim().length === 0) {
    throw new AppError(
      "WHATSAPP_REQUIRED",
      400,
      "Cadastre seu WhatsApp no perfil antes de publicar anúncios.",
    );
  }
}

export async function requireCondominiumAdmin(
  options?: { condominiumId?: string },
  deps?: GuardDependencies,
): Promise<CondominiumAdminContext> {
  const ctx = await requireApprovedMembership(options, deps);

  if (ctx.membership.role !== "ADMIN") {
    throw new AppError(
      "ADMIN_REQUIRED",
      403,
      "Acesso restrito à administração do condomínio.",
    );
  }

  if (options?.condominiumId && options.condominiumId !== ctx.condominiumId) {
    throw new AppError(
      "CROSS_TENANT_FORBIDDEN",
      403,
      "Operação não permitida para outro condomínio.",
    );
  }

  return ctx;
}

export function isSuperAdminEmail(
  email: string,
  allowList?: string[],
): boolean {
  const allowed = allowList ?? getSuperAdminEmails();
  if (allowed.length === 0) {
    return false;
  }
  return allowed.includes(email.trim().toLowerCase());
}

export async function requireSuperAdmin(
  deps?: GuardDependencies & { superAdminEmails?: string[] },
): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedUser(deps);
  if (!isSuperAdminEmail(ctx.user.email, deps?.superAdminEmails)) {
    throw new AppError(
      "SUPER_ADMIN_REQUIRED",
      403,
      "Acesso restrito ao Super-Admin da plataforma.",
    );
  }
  return ctx;
}
