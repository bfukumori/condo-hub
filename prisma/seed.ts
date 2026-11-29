import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { z } from "zod";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/shared/security/password";
import { encryptWhatsapp, maskWhatsapp } from "../src/shared/security/whatsapp";

const seedEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, "DATABASE_URL é obrigatória para o seed."),
  WHATSAPP_ENCRYPTION_KEY: z
    .string()
    .regex(
      /^[0-9a-fA-F]{64}$/,
      "WHATSAPP_ENCRYPTION_KEY deve ter 64 chars hex.",
    ),
  SEED_ADMIN_EMAIL: z.email().default("admin@residencialaurora.com.br"),
  SEED_ADMIN_PASSWORD: z.string().min(8).default("Admin@CondoHub2026"),
  SEED_ADMIN_WHATSAPP: z.string().default("11999998899"),
});

async function main() {
  const env = seedEnvSchema.parse(process.env);
  const adapter = new PrismaNeon({ connectionString: env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  try {
    const condominium = await prisma.condominium.upsert({
      where: { slug: "residencial-aurora" },
      update: {
        name: "Residencial Aurora",
        cep: "01310-100",
        address: "Av. Paulista, 1000 - Bela Vista, São Paulo - SP",
        isActive: true,
      },
      create: {
        name: "Residencial Aurora",
        slug: "residencial-aurora",
        cep: "01310-100",
        address: "Av. Paulista, 1000 - Bela Vista, São Paulo - SP",
        isActive: true,
      },
    });

    const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
    const whatsappEncrypted = encryptWhatsapp(
      env.SEED_ADMIN_WHATSAPP,
      env.WHATSAPP_ENCRYPTION_KEY,
    );
    const whatsappMasked = maskWhatsapp(env.SEED_ADMIN_WHATSAPP);

    const adminUser = await prisma.user.upsert({
      where: { email: env.SEED_ADMIN_EMAIL.toLowerCase() },
      update: {
        fullName: "Síndico Residencial Aurora",
        passwordHash,
        whatsappEncrypted,
        whatsappMasked,
      },
      create: {
        email: env.SEED_ADMIN_EMAIL.toLowerCase(),
        fullName: "Síndico Residencial Aurora",
        passwordHash,
        whatsappEncrypted,
        whatsappMasked,
      },
    });

    await prisma.membership.upsert({
      where: {
        userId_condominiumId: {
          userId: adminUser.id,
          condominiumId: condominium.id,
        },
      },
      update: {
        role: "ADMIN",
        status: "APPROVED",
        block: "Administração",
        unit: "001",
      },
      create: {
        userId: adminUser.id,
        condominiumId: condominium.id,
        block: "Administração",
        unit: "001",
        role: "ADMIN",
        status: "APPROVED",
      },
    });

    console.info(
      `Seed concluído: condomínio "${condominium.name}" (${condominium.slug}) e admin ${adminUser.email}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Erro ao executar seed:", error);
  process.exit(1);
});
