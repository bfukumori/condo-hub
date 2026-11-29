# SPEC.md — Plataforma Web Mobile-First de Condomínios (MVP)

## 1. Visão Geral e Objetivo

Aplicação Web responsiva **Mobile-First (PWA)** fullstack em **Next.js (App Router)**, multi-tenant (preparada para White-Label futuro), com **Neon PostgreSQL** e **Cloudflare R2**, para organizar demandas recorrentes de condomínios que hoje se perdem em grupos de WhatsApp:

1. **Mural de Garagem** (com marcação visual em planta de pavimento).
2. **Classificados Internos** (Venda e Doação com expiração automática de 15 dias e renovação em 1 toque).
3. **Guia de Serviços** (Ofertas profissionais de moradores e solicitações de serviço).

### Princípios Arquiteturais e Regras de Qualidade

- **Isolamento Multi-Tenant:** Toda entidade de negócio pertence a um `condominiumId`. Toda query deve filtrar obrigatoriamente pelo `condominiumId` da sessão autenticada para evitar acesso cruzado entre condomínios (IDOR).
- **Mobile-First & PWA:** Interface projetada primariamente para viewports mobile (`360px` a `430px`), instalável na tela inicial (`manifest.ts` / `manifest.json`), com navegação inferior fixa no mobile (`Garagem`, `Classificados`, `Serviços`, `Perfil`).
- **Privacidade e Zero Atrito:** Não há chat interno. O número de WhatsApp nunca é exibido em texto claro no card; é exibido mascarado (`(11) 9****-**89`) e o link `https://wa.me/...` só é gerado mediante solicitação autenticada de morador `APPROVED` do mesmo condomínio.
- **Stack & Padrões de Código:**
  - **TypeScript estrito** (`strict: true`, `noUncheckedIndexedAccess: true`, **proibido o uso de `any`**).
  - **Frontend & Backend:** Next.js (App Router) com Tailwind CSS, arquitetura limpa modular (`SOLID`, `KISS`, `DRY` sem overengineering).
  - **Validação:** **Zod** obrigatório em variáveis de ambiente (`src/env.ts`), payloads de Route Handlers, query params e formulários.
  - **Banco de Dados:** PostgreSQL (Neon) com Prisma ORM (`prisma/schema.prisma`) e seed inicial (`prisma/seed.ts`).
  - **Storage:** Cloudflare R2 via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (upload direto com compressão prévia no cliente).
  - **Qualidade & Testes:** **Biome** (lint/format) e **Vitest** (testes unitários e de integração).

---

## 2. Estrutura de Pastas (Next.js Fullstack Modular)

- `src/app/api/**`: Route Handlers finos (autenticação, validação Zod, chamada ao service, mapeamento de status HTTP).
- `src/app/(app)/**`: Rotas mobile-first protegidas (`/garage`, `/classifieds`, `/services`, `/profile`, `/admin`).
- `src/app/join/[slug]/page.tsx` e `src/app/pending/page.tsx`: Solicitação de vínculo ao condomínio e tela de aguardo de aprovação.
- `src/modules/<dominio>/`: `schema.ts` (Zod + tipos inferidos), `repository.ts` (Prisma filtrado por `condominiumId`), `service.ts` (regras de negócio).
- `src/shared/db/`: singleton do Prisma Client.
- `src/shared/security/`: sessão `HttpOnly`, criptografia AES-256-GCM para WhatsApp, máscara determinística, guardas (`requireApprovedMembership`, `requireCondominiumAdmin`) e rate limit.
- `src/shared/storage/`: geração de presigned URLs do Cloudflare R2 com validação de MIME type e tamanho.

---

## 3. Papéis, Autenticação e Onboarding

### Papéis e Estados de Vínculo

- **`MembershipRole`:** `RESIDENT` | `ADMIN`
- **`MembershipStatus`:** `PENDING` | `APPROVED` | `REJECTED`

### Fluxo de Onboarding

1. Usuário entra via **Google OAuth** ou **E-mail e Senha** (hash seguro com Argon2 ou Bcrypt; nunca retornar `passwordHash`).
2. Usuário acessa `/join/:slug` (condomínios cadastrados inicialmente via seed/painel interno) e envia obrigatoriamente:
   - `block` (Bloco / Torre)
   - `unit` (Número do Apartamento)
   - `whatsapp` (Celular com DDD — criptografado com AES-256-GCM em `whatsappEncrypted` e mascarado em `whatsappMasked`).
3. Vínculo nasce com `status = PENDING`. Até ser aprovado pelo `ADMIN` do mesmo `condominiumId`, o morador vê apenas a tela `/pending`.

---

## 4. Regras de Negócio por Módulo

### Módulo 1: Mural de Garagem

- **Modalidades (`GarageListingType`):** `MONTHLY` (Aluguel mensal), `DAILY` (Aluguel por dia), `LOAN` (Empréstimo gratuito), `REQUEST` (Pedido de vaga).
- **Campos principais:** `type`, `title`, `priceCents` (opcional/`null` ou `0` quando não aplicável), `availabilityText`, `notes` (opcional), `mapId` (opcional), `pinX` e `pinY` (números normalizados de `0.0` a `1.0` quando houver `mapId`), `status` (`AVAILABLE` | `RESERVED` | `CLOSED`).
- **Planta visual:** `ADMIN` cadastra `GarageMap` (`floorName`, `imageUrl`). O componente `<GarageFloorPlan />` permite selecionar coordenadas normalizadas `(pinX, pinY)` na criação e exibir pinos clicáveis na visualização.

### Módulo 2: Classificados (Venda e Doação)

- **Tipos (`ClassifiedKind`):** `SALE` (`priceCents > 0`) | `DONATION` (`priceCents === 0`).
- **Condição (`ItemCondition`):** `NEW` | `USED`.
- **Fotos:** Até `3` URLs (`photos.length <= 3`), comprimidas no cliente antes do upload via presigned URL no R2.
- **Expiração e Renovação:** `expiresAt` é definido na criação como `now() + 15 dias`.
  - Listagem pública ativa filtra `status !== 'CLOSED'` e `expiresAt > now()`.
  - Renovação em 1 toque (`POST /api/classifieds/:id/renew`) atualiza `expiresAt = now() + 15 dias` e, se não estiver `CLOSED`, restaura `status = 'AVAILABLE'`.

### Módulo 3: Guia de Serviços

- **Direção (`ServiceDirection`):** `OFFER` (morador oferecendo serviço) | `REQUEST` (morador solicitando serviço).
- **Categorias (`ServiceCategory`):** `MANUTENCAO` | `AULAS` | `ALIMENTACAO` | `TECNOLOGIA` | `PETS` | `LIMPEZA` | `OUTROS`.
- **Status (`ServicePostStatus`):** `ACTIVE` | `CLOSED`.

### Fluxo de Reserva e WhatsApp Mascarado

1. Cards exibem apenas `authorFirstName`, `block`, `unit` e, quando aplicável, `whatsappMasked` (nunca o número real em texto claro).
2. Ao clicar em **"Tenho interesse / Reservar"** (`POST /api/reservations`), uma transação atômica verifica se o alvo (`GARAGE` ou `CLASSIFIED`) está `AVAILABLE` (e não expirado, no caso de classificados), cria a `Reservation` (`status = PENDING_OWNER`) e muda o item para `RESERVED`.
3. O autor do anúncio pode confirmar (`CONFIRMED`, podendo encerrar/concluir o item) ou cancelar (`CANCELLED`, retornando atomicamente o item para `AVAILABLE`).
4. Ao clicar em **"Chamar no WhatsApp"**, o modal exibe `whatsappMasked` e solicita `POST /api/contacts/whatsapp-link`, que valida `membership.status === 'APPROVED'` no mesmo `condominiumId`, aplica rate limit, descriptografa apenas no servidor e retorna `https://wa.me/55...` com mensagem contextualizada.

---

## 5. Modelo de Dados (Prisma — PostgreSQL)

```prisma
enum MembershipRole {
  RESIDENT
  ADMIN
}

enum MembershipStatus {
  PENDING
  APPROVED
  REJECTED
}

enum GarageListingType {
  MONTHLY
  DAILY
  LOAN
  REQUEST
}

enum ListingStatus {
  AVAILABLE
  RESERVED
  CLOSED
}

enum ClassifiedKind {
  SALE
  DONATION
}

enum ItemCondition {
  NEW
  USED
}

enum ServiceDirection {
  OFFER
  REQUEST
}

enum ServiceCategory {
  MANUTENCAO
  AULAS
  ALIMENTACAO
  TECNOLOGIA
  PETS
  LIMPEZA
  OUTROS
}

enum ServicePostStatus {
  ACTIVE
  CLOSED
}

enum ReservationTargetType {
  GARAGE
  CLASSIFIED
}

enum ReservationStatus {
  PENDING_OWNER
  CONFIRMED
  CANCELLED
}

model Condominium {
  id          String   @id @default(uuid())
  name        String
  slug        String   @unique
  cep         String
  address     String
  brandConfig Json?
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())

  memberships Membership[]
  garageMaps  GarageMap[]
}

model User {
  id                String   @id @default(uuid())
  email             String   @unique
  passwordHash      String?
  googleId          String?  @unique
  fullName          String
  whatsappEncrypted String
  whatsappMasked    String
  createdAt         DateTime @default(now())

  memberships Membership[]
}

model Membership {
  id            String           @id @default(uuid())
  userId        String
  condominiumId String
  block         String
  unit          String
  role          MembershipRole   @default(RESIDENT)
  status        MembershipStatus @default(PENDING)
  createdAt     DateTime         @default(now())

  user        User        @relation(fields: [userId], references: [id])
  condominium Condominium @relation(fields: [condominiumId], references: [id])

  @@unique([userId, condominiumId])
  @@index([condominiumId, status])
}

model GarageMap {
  id            String   @id @default(uuid())
  condominiumId String
  floorName     String
  imageUrl      String
  createdAt     DateTime @default(now())

  condominium Condominium     @relation(fields: [condominiumId], references: [id])
  listings    GarageListing[]

  @@index([condominiumId])
}

model GarageListing {
  id               String            @id @default(uuid())
  condominiumId    String
  authorId         String
  mapId            String?
  type             GarageListingType
  title            String
  priceCents       Int?
  availabilityText String
  notes            String?
  pinX             Float?
  pinY             Float?
  status           ListingStatus     @default(AVAILABLE)
  createdAt        DateTime          @default(now())

  map GarageMap? @relation(fields: [mapId], references: [id])

  @@index([condominiumId, status, type])
}

model ClassifiedItem {
  id            String         @id @default(uuid())
  condominiumId String
  authorId      String
  kind          ClassifiedKind
  title         String
  description   String
  condition     ItemCondition
  priceCents    Int            @default(0)
  photos        String[]
  status        ListingStatus  @default(AVAILABLE)
  expiresAt     DateTime
  createdAt     DateTime       @default(now())

  @@index([condominiumId, status, expiresAt])
}

model ServicePost {
  id            String            @id @default(uuid())
  condominiumId String
  authorId      String
  direction     ServiceDirection
  category      ServiceCategory
  title         String
  description   String
  availability  String?
  status        ServicePostStatus @default(ACTIVE)
  createdAt     DateTime          @default(now())

  @@index([condominiumId, direction, category, status])
}

model Reservation {
  id            String                @id @default(uuid())
  condominiumId String
  targetType    ReservationTargetType
  targetId      String
  requesterId   String
  ownerId       String
  status        ReservationStatus     @default(PENDING_OWNER)
  createdAt     DateTime              @default(now())

  @@index([condominiumId, ownerId, status])
  @@index([targetType, targetId])
}```
