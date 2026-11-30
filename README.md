# CondoHub — Plataforma Web Mobile-First (PWA) de Condomínios

Aplicação Web responsiva **Mobile-First (PWA)** fullstack em **Next.js (App Router)**, multi-tenant, com **Neon PostgreSQL (Prisma 7)** e **Cloudflare R2**, para organizar demandas recorrentes de condomínios:

1. **Mural de Garagem (`/garage`):** ofertas mensais, diárias, empréstimos e pedidos de vaga com marcação visual em planta de pavimento (`<GarageFloorPlan />`).
2. **Classificados Internos (`/classifieds`):** venda e doação entre moradores com expiração automática em 15 dias, renovação em 1 toque e compressão client-side de até 3 fotos antes do upload para o R2.
3. **Guia de Serviços (`/services`):** ofertas profissionais e solicitações pontuais filtráveis por direção e categoria.
4. **Reservas & Contato Seguro via WhatsApp:** reserva atômica via `$transaction` e redirecionamento `https://wa.me/55...` gerado apenas sob demanda para moradores `APPROVED` do mesmo `condominiumId` (número armazenado com `AES-256-GCM` e exibido mascarado como `(11) 9****-**89`).

---

## Stack & Arquitetura

- **Framework:** Next.js 16 (App Router, `cacheComponents: true`, `partialPrefetching: true`) + React 19 + Tailwind CSS v4.
- **Linguagem & Qualidade:** TypeScript estrito (`strict: true`, `noUncheckedIndexedAccess: true`, zero `any`), Biome (`lint` + `format`) e Vitest.
- **Banco de Dados:** Neon PostgreSQL com Prisma ORM 7 (`prisma/schema.prisma`, `prisma.config.ts`, `@prisma/adapter-neon`).
- **Storage:** Cloudflare R2 via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` com URLs pré-assinadas isoladas por `condominiumId`.

### Estrutura de Pastas

```text
src/
├── app/
│   ├── (app)/              # Rotas protegidas mobile-first (/garage, /classifieds, /services, /profile, /admin)
│   ├── api/                # Route Handlers finos (validação Zod, sessão, delegação ao service)
│   ├── join/[slug]/        # Solicitação de vínculo ao condomínio
│   ├── login/              # Autenticação (Google OAuth + e-mail/senha)
│   ├── pending/            # Aguardo de aprovação pelo ADMIN
│   └── manifest.ts         # Web App Manifest (PWA)
├── components/             # Componentes UI por domínio
├── modules/                # Regras de negócio, schemas Zod e repositórios filtrados por condominiumId
│   ├── auth/
│   ├── classifieds/
│   ├── contacts/
│   ├── garage/
│   ├── memberships/
│   ├── reservations/
│   └── services/
└── shared/
    ├── db/                 # Singleton PrismaClient
    ├── http/               # AppError e tratamento padronizado de respostas
    ├── security/           # Sessão HttpOnly, AES-256-GCM, guardas de tenant e rate limit
    └── storage/            # Presigned URLs e limpeza de objetos no Cloudflare R2
```

---

## Setup Local

### 1. Instalar dependências

```bash
bun install
```

### 2. Configurar variáveis de ambiente

Copie `.env.example` para `.env`:

```bash
cp .env.example .env
```

Gere chaves seguras para `SESSION_SECRET` (mínimo 32 caracteres) e `WHATSAPP_ENCRYPTION_KEY` (exatamente 64 caracteres hexadecimais = 32 bytes):

```bash
openssl rand -hex 32
```

Preencha também:

- `DATABASE_URL`: string de conexão do Neon PostgreSQL (`postgresql://...?sslmode=require`).
- `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`: credenciais OAuth (callback em `${APP_URL}/api/auth/google/callback`).
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`: credenciais do Cloudflare R2.

### 3. Configurar CORS no bucket Cloudflare R2

Para que o navegador faça upload direto via Presigned URL, adicione a seguinte regra de CORS nas configurações do bucket no Cloudflare R2:

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://seu-dominio.com"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

### 4. Gerar Prisma Client, aplicar schema e rodar o Seed

```bash
bun run db:generate
bun run db:push
bun run db:seed
```

O seed cria o condomínio inicial **Residencial Aurora** (`slug: residencial-aurora`) e o usuário `ADMIN` configurado em `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (padrão: `admin@residencialaurora.com.br` / `Admin@CondoHub2026`).

- Convite para novos moradores: `http://localhost:3000/join/residencial-aurora`
- Painel administrativo do condomínio: `http://localhost:3000/admin`
- Painel Super-Admin (criação de novos condomínios, restrito a `SUPER_ADMIN_EMAILS`): `http://localhost:3000/super-admin`

### 5. Iniciar servidor de desenvolvimento

```bash
bun run dev
```

---

## Scripts Disponíveis

| Script                | Descrição                                                      |
| --------------------- | -------------------------------------------------------------- |
| `bun run dev`         | Inicia o servidor Next.js em modo desenvolvimento              |
| `bun run build`       | Gera o build de produção                                       |
| `bun run start`       | Inicia o servidor de produção                                  |
| `bun run lint`        | Executa `biome check` (lint + formatação + imports)            |
| `bun run format`      | Formata o código com Biome                                     |
| `bun run typecheck`   | Executa `tsc --noEmit`                                         |
| `bun run test`        | Executa a suíte de testes unitários e de integração com Vitest |
| `bun run db:generate` | Gera o Prisma Client em `src/generated/prisma`                 |
| `bun run db:push`     | Sincroniza o schema Prisma com o banco Neon                    |
| `bun run db:migrate`  | Cria e aplica migrations Prisma em desenvolvimento             |
| `bun run db:seed`     | Executa o seed inicial (`prisma/seed.ts`)                      |
