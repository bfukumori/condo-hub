"use client";

import {
  GraduationCap,
  HeartPulse,
  Laptop,
  LayoutGrid,
  type LucideIcon,
  MessageCircle,
  MoreHorizontal,
  PawPrint,
  Plus,
  Search,
  Sparkles,
  SprayCan,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import { ToastBanner } from "@/components/ui/toast-banner";
import type {
  ServiceCategory,
  ServiceDirection,
} from "@/generated/prisma/client";
import {
  SERVICE_CATEGORY_LABELS,
  SERVICE_CATEGORY_OPTIONS,
} from "@/modules/services/categories";
import type { ServicePostDto } from "@/modules/services/schema";
import { CreateServicePostDialog } from "./create-service-post-dialog";

type DirectionFilter = "ALL" | ServiceDirection;
type CategoryFilter = "ALL" | ServiceCategory;

const CATEGORY_ICONS: Record<CategoryFilter, LucideIcon> = {
  ALL: LayoutGrid,
  ALIMENTACAO: UtensilsCrossed,
  AULAS: GraduationCap,
  ESTETICA: Sparkles,
  LIMPEZA: SprayCan,
  MANUTENCAO: Wrench,
  OUTROS: MoreHorizontal,
  PETS: PawPrint,
  SAUDE: HeartPulse,
  TECNOLOGIA: Laptop,
};

const CATEGORY_FILTERS: Array<{ key: CategoryFilter; label: string }> = [
  { key: "ALL", label: "Todas" },
  ...SERVICE_CATEGORY_OPTIONS.map((opt) => ({
    key: opt.value,
    label: opt.label,
  })),
];

function formatServicePrice(priceCents: number | null): string {
  if (!priceCents || priceCents <= 0) {
    return "A combinar";
  }
  return (priceCents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function ServicesBoard({
  currentUserId,
  initialPosts,
}: {
  currentUserId: string;
  initialPosts: ServicePostDto[];
}) {
  const [posts, setPosts] = useState<ServicePostDto[]>(initialPosts);
  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const normalizedSearch = search.trim().toLowerCase();
  const visiblePosts = posts.filter((post) => {
    if (directionFilter !== "ALL" && post.direction !== directionFilter) {
      return false;
    }
    if (categoryFilter !== "ALL" && post.category !== categoryFilter) {
      return false;
    }
    if (
      normalizedSearch.length > 0 &&
      !post.title.toLowerCase().includes(normalizedSearch) &&
      !post.description.toLowerCase().includes(normalizedSearch)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Guia de Serviços</h1>
          <p className="text-xs text-slate-500">
            Ofertas e solicitações entre vizinhos
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Publicar</span>
        </button>
      </div>

      <div className="space-y-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar serviços"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar serviço ou habilidade..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filtrar por direção"
          className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
        >
          {(
            [
              { key: "ALL", label: "Todos" },
              { key: "OFFER", label: "Ofertas" },
              { key: "REQUEST", label: "Solicitações" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={directionFilter === tab.key}
              onClick={() => setDirectionFilter(tab.key)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                directionFilter === tab.key
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Categorias
            </span>
            {categoryFilter !== "ALL" ? (
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className="text-[11px] font-semibold text-teal-700 hover:text-teal-900"
              >
                Limpar
              </button>
            ) : null}
          </div>

          <fieldset
            aria-label="Filtrar por categoria"
            className="m-0 flex flex-wrap gap-1.5 border-0 p-0"
          >
            {CATEGORY_FILTERS.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.key];
              const isSelected = categoryFilter === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? "border-teal-700 bg-teal-700 text-white shadow-2xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </fieldset>
        </div>
      </div>

      {visiblePosts.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
          <Wrench
            className="mx-auto h-7 w-7 text-slate-400"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-slate-700">
            Nenhum serviço encontrado
          </p>
          <p className="text-xs text-slate-500">
            Divulgue seu trabalho ou peça uma indicação usando o botão acima.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visiblePosts.map((post) => {
            const isOwner = post.authorId === currentUserId;
            return (
              <li
                key={post.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      post.direction === "OFFER"
                        ? "bg-teal-50 text-teal-800"
                        : "bg-indigo-50 text-indigo-800"
                    }`}
                  >
                    {post.direction === "OFFER" ? "Ofereço" : "Preciso"}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {SERVICE_CATEGORY_LABELS[post.category]}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {post.title}
                    </h2>
                    <span className="shrink-0 text-sm font-bold text-teal-800">
                      {formatServicePrice(post.priceCents)}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {post.description}
                  </p>
                  {post.availability ? (
                    <p className="text-xs font-medium text-slate-500">
                      Horários: {post.availability}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span>
                    Por{" "}
                    <strong className="text-slate-900">
                      {post.author.firstName}
                    </strong>{" "}
                    ({post.author.block} • {post.author.unit})
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {post.author.whatsappMasked}
                  </span>
                </div>

                {isOwner ? (
                  <p className="text-center text-xs font-medium text-slate-500">
                    Sua publicação • Gerencie em Perfil
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setContactTarget({
                        targetType: "SERVICE",
                        targetId: post.id,
                        title: post.title,
                        authorFirstName: post.author.firstName,
                        block: post.author.block,
                        unit: post.author.unit,
                        whatsappMasked: post.author.whatsappMasked,
                      })
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Chamar no WhatsApp</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <CreateServicePostDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => {
          setPosts((prev) => [created, ...prev]);
          setToastMessage(`Serviço "${created.title}" publicado.`);
        }}
      />

      <WhatsAppContactSheet
        target={contactTarget}
        onClose={() => setContactTarget(null)}
      />

      <ToastBanner
        kind="success"
        message={toastMessage}
        onDismiss={() => setToastMessage(null)}
      />
    </div>
  );
}
