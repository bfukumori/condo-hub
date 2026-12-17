import "server-only";
import { checkBotId } from "botid/server";
import { AppError } from "@/shared/http/errors";

export interface BotCheckOptions {
  readonly context?: string;
}

export async function assertNotBot(
  options: BotCheckOptions = {},
): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const verification = await checkBotId();

  if (verification.isBot) {
    console.warn("[security:bot-protection] Blocked automated request", {
      context: options.context ?? "unknown",
      isVerifiedBot: verification.isVerifiedBot,
      bypassed: verification.bypassed,
      ...("verifiedBotName" in verification
        ? {
            verifiedBotName: verification.verifiedBotName ?? null,
            verifiedBotCategory: verification.verifiedBotCategory ?? null,
          }
        : {}),
    });

    throw new AppError(
      "FORBIDDEN",
      403,
      "Acesso bloqueado pela proteção antibot.",
    );
  }
}
