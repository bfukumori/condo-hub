import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type {
  ServiceCategory,
  ServiceDirection,
  ServicePostStatus,
} from "@/generated/prisma/client";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import type { ServicesRepository } from "../repository";
import type { ServicePostDto } from "../schema";
import { createServicesService } from "../service";

interface StoredPost {
  id: string;
  condominiumId: string;
  authorId: string;
  direction: ServiceDirection;
  category: ServiceCategory;
  title: string;
  description: string;
  availability: string | null;
  priceCents: number | null;
  status: ServicePostStatus;
  createdAt: Date;
}

function makeActor(
  userId: string,
  condominiumId = "condo-1",
): ApprovedMembershipContext {
  return {
    condominiumId,
    user: {
      id: userId,
      email: `${userId}@test.com`,
      fullName: `Morador ${userId}`,
      whatsappMasked: "(11) 9****-**89",
    },
    membership: {
      id: `mem-${userId}`,
      userId,
      condominiumId,
      condominiumName: "Residencial Aurora",
      condominiumSlug: "residencial-aurora",
      block: "Torre A",
      unit: "101",
      role: "RESIDENT",
      status: "APPROVED",
    },
  };
}

function createFakeServicesRepo() {
  const posts: StoredPost[] = [];
  let seq = 1;

  function toDto(row: StoredPost): ServicePostDto {
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      author: {
        id: row.authorId,
        firstName: "Morador",
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**89",
      },
    };
  }

  const repository: ServicesRepository = {
    async create(input) {
      seq += 1;
      const created: StoredPost = {
        id: `srv-${seq}`,
        ...input,
        status: "ACTIVE",
        createdAt: new Date(),
      };
      posts.push(created);
      return toDto(created);
    },
    async listActiveByCondominium({
      condominiumId,
      direction,
      category,
      search,
    }) {
      return posts
        .filter((p) => {
          if (p.condominiumId !== condominiumId) return false;
          if (p.status !== "ACTIVE") return false;
          if (direction && p.direction !== direction) return false;
          if (category && p.category !== category) return false;
          if (search) {
            const q = search.toLowerCase();
            if (
              !p.title.toLowerCase().includes(q) &&
              !p.description.toLowerCase().includes(q)
            ) {
              return false;
            }
          }
          return true;
        })
        .map(toDto);
    },
    async listByAuthorInCondominium({ condominiumId, authorId }) {
      return posts
        .filter(
          (p) => p.condominiumId === condominiumId && p.authorId === authorId,
        )
        .map(toDto);
    },
    async findByIdInCondominium({ id, condominiumId }) {
      const found = posts.find(
        (p) => p.id === id && p.condominiumId === condominiumId,
      );
      return found ? toDto(found) : null;
    },
    async updateStatusByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      status,
    }) {
      const found = posts.find(
        (p) =>
          p.id === id &&
          p.condominiumId === condominiumId &&
          p.authorId === authorId,
      );
      if (!found) return null;
      found.status = status;
      return toDto(found);
    },
    async updatePostByAuthorInCondominium({
      id,
      condominiumId,
      authorId,
      data,
    }) {
      const found = posts.find(
        (p) =>
          p.id === id &&
          p.condominiumId === condominiumId &&
          p.authorId === authorId,
      );
      if (!found) return null;
      if (data.category !== undefined) found.category = data.category;
      if (data.title !== undefined) found.title = data.title;
      if (data.description !== undefined) found.description = data.description;
      if (data.availability !== undefined)
        found.availability = data.availability;
      if (data.priceCents !== undefined) found.priceCents = data.priceCents;
      if (data.status !== undefined) found.status = data.status;
      return toDto(found);
    },
  };

  return { posts, repository };
}

describe("services module", () => {
  it("creates OFFER and REQUEST posts and rejects invalid categories", async () => {
    const { repository } = createFakeServicesRepo();
    const service = createServicesService(repository);
    const actor = makeActor("user-1", "condo-1");

    const offer = await service.createPost({
      actor,
      input: {
        direction: "OFFER",
        category: "SAUDE",
        title: "Fisioterapia domiciliar",
        description: "Atendimento de fisioterapia ortopédica no apartamento.",
        availability: "Sábados",
        priceCents: 15000,
      },
    });
    expect(offer.direction).toBe("OFFER");
    expect(offer.category).toBe("SAUDE");
    expect(offer.priceCents).toBe(15000);
    expect(offer.status).toBe("ACTIVE");

    const estetica = await service.createPost({
      actor,
      input: {
        direction: "OFFER",
        category: "ESTETICA",
        title: "Manicure e design de sobrancelhas",
        description: "Atendimento com horário marcado.",
      },
    });
    expect(estetica.category).toBe("ESTETICA");
    expect(estetica.priceCents).toBeNull();

    const updatedEstetica = await service.updatePost({
      actor,
      id: estetica.id,
      input: { priceCents: 8000 },
    });
    expect(updatedEstetica.priceCents).toBe(8000);

    const request = await service.createPost({
      actor,
      input: {
        direction: "REQUEST",
        category: "PETS",
        title: "Dog walker para manhãs",
        description: "Preciso de passeio diário de 30 minutos.",
      },
    });
    expect(request.direction).toBe("REQUEST");

    await expect(
      service.createPost({
        actor,
        input: {
          direction: "OFFER",
          category: "INVALID_CATEGORY",
          title: "Teste inválido",
          description: "Descrição válida",
        },
      }),
    ).rejects.toThrow(ZodError);
  });

  it("filters by direction/category/search, isolates by condominium, and lets author close/reactivate", async () => {
    const { repository } = createFakeServicesRepo();
    const service = createServicesService(repository);

    const author = makeActor("user-1", "condo-1");
    const neighbor = makeActor("user-2", "condo-1");
    const otherCondoUser = makeActor("user-3", "condo-2");

    const offer = await service.createPost({
      actor: author,
      input: {
        direction: "OFFER",
        category: "TECNOLOGIA",
        title: "Suporte Wi-Fi e redes",
        description: "Configuração de roteadores mesh no apartamento.",
      },
    });

    await service.createPost({
      actor: neighbor,
      input: {
        direction: "REQUEST",
        category: "AULAS",
        title: "Aulas de inglês",
        description: "Conversação para adultos.",
      },
    });

    await service.createPost({
      actor: otherCondoUser,
      input: {
        direction: "OFFER",
        category: "TECNOLOGIA",
        title: "Formatação de notebook",
        description: "Outro condomínio.",
      },
    });

    const techOffers = await service.listActivePosts({
      actor: neighbor,
      query: { direction: "OFFER", category: "TECNOLOGIA", search: "mesh" },
    });
    expect(techOffers).toHaveLength(1);
    expect(techOffers[0]?.id).toBe(offer.id);

    // Non-author cannot close
    await expect(
      service.updatePostStatus({
        actor: neighbor,
        id: offer.id,
        input: { status: "CLOSED" },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    // Other condominium cannot close
    await expect(
      service.updatePostStatus({
        actor: otherCondoUser,
        id: offer.id,
        input: { status: "CLOSED" },
      }),
    ).rejects.toMatchObject({
      code: "SERVICE_POST_NOT_FOUND",
      statusCode: 404,
    });

    // Author closes -> removed from active list
    const closed = await service.updatePostStatus({
      actor: author,
      id: offer.id,
      input: { status: "CLOSED" },
    });
    expect(closed.status).toBe("CLOSED");
    expect(
      await service.listActivePosts({
        actor: neighbor,
        query: { direction: "OFFER" },
      }),
    ).toHaveLength(0);

    // Author reactivates -> back in active list
    const reactivated = await service.updatePostStatus({
      actor: author,
      id: offer.id,
      input: { status: "ACTIVE" },
    });
    expect(reactivated.status).toBe("ACTIVE");
    expect(
      await service.listActivePosts({
        actor: neighbor,
        query: { direction: "OFFER" },
      }),
    ).toHaveLength(1);
  });
});
