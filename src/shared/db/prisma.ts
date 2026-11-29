import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { getDatabaseEnv } from "@/env";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prismaClient?: PrismaClient;
};

export function getPrismaClient(): PrismaClient {
  if (globalForPrisma.prismaClient) {
    return globalForPrisma.prismaClient;
  }

  const { DATABASE_URL } = getDatabaseEnv();
  const adapter = new PrismaNeon({ connectionString: DATABASE_URL });
  const client = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prismaClient = client;
  }

  return client;
}
