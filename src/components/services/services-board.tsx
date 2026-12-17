"use client";

import {
  CalendarClock,
  GraduationCap,
  HandHelping,
  HeartPulse,
  Laptop,
  LayoutGrid,
  type LucideIcon,
  MessageCircle,
  MoreHorizontal,
  PawPrint,
  Pencil,
  Plus,
  Search,
  Sparkles,
  SprayCan,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { type SubmitEvent, useCallback, useEffect, useState } from "react";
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
  emitNotificationsUpdated,
  SERVICES_UPDATED_EVENT,
} from "@/lib/client/live-events";
import {
  SERVICE_CATEGORY_LABELS,
  SERVICE_CATEGORY_OPTIONS,
} from "@/modules/services/categories";
import type { ServicePostDto } from "@/modules/services/schema";
import { CreateServicePostDialog } from "./create-service-post-dialog";

type DirectionFilter = "ALL" | ServiceDirection;
type CategoryFilter = "ALL" | ServiceCategory;

const LIVE_POLL_INTERVAL_MS = 8000;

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

interface EditingServiceState {
  id: string;
  category: ServiceCategory;
  title: string;
  description: string;
  availability: string;
  priceBrl: string;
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
  const [dialogDirection, setDialogDirection] =
    useState<ServiceDirection>("OFFER");
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditingServiceState | null>(null);
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshPosts = useCallback(async () => {
    try {
      const response = await fetch("/api/services", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as { posts?: ServicePostDto[] };
      if (data.posts) {
        setPosts(data.posts);
      }
    } catch {
      // Ignore transient network errors during background sync.
    }
  }, []);

  useEffect(() => {
    const triggerRefreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshPosts();
      }
    };

    const intervalId = window.setInterval(
      triggerRefreshIfVisible,
      LIVE_POLL_INTERVAL_MS,
    );

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (
        typeof event.data === "object" &&
        event.data !== null &&
        "type" in event.data &&
        event.data.type === "CONDOHUB_PUSH_RECEIVED"
      ) {
        void refreshPosts();
      }
    };

    document.addEventListener("visibilitychange", triggerRefreshIfVisible);
    window.addEventListener("focus", triggerRefreshIfVisible);
    window.addEventListener("online", triggerRefreshIfVisible);
    window.addEventListener(SERVICES_UPDATED_EVENT, refreshPosts);
    navigator.serviceWorker?.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", triggerRefreshIfVisible);
      window.removeEventListener("focus", triggerRefreshIfVisible);
      window.removeEventListener("online", triggerRefreshIfVisible);
      window.removeEventListener(SERVICES_UPDATED_EVENT, refreshPosts);
      navigator.serviceWorker?.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
    };
  }, [refreshPosts]);

  function openCreateDialog(direction: ServiceDirection) {
    setDialogDirection(direction);
    setDialogOpen(true);
  }

  async function handleSaveEdit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) {
      return;
    }

    const trimmedPrice = editing.priceBrl.trim();
    let priceCents: number | null = null;
    if (trimmedPrice.length > 0) {
      const parsed = Number.parseFloat(
        trimmedPrice.replace(/\s+/g, "").replace(",", "."),
      );
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMessage("Informe um valor válido maior que zero.");
        return;
      }
      priceCents = Math.round(parsed * 100);
    }

    setBusyId(editing.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/services/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: editing.category,
          title: editing.title,
          description: editing.description,
          availability:
            editing.availability.trim().length > 0
              ? editing.availability.trim()
              : null,
          priceCents,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        post?: ServicePostDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.post) {
        setErrorMessage(body.error?.message ?? "Erro ao salvar edição.");
        return;
      }

      setEditing(null);
      setFeedback(`Serviço "${body.post.title}" atualizado.`);
      await refreshPosts();
    } catch {
      setErrorMessage("Erro de conexão ao salvar edição.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleClosePost(post: ServicePostDto) {
    setBusyId(post.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/services/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CLOSED" }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        post?: ServicePostDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.post) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível encerrar a publicação.",
        );
        return;
      }

      setConfirmCloseId(null);
      setFeedback(`Publicação "${post.title}" encerrada.`);
      emitNotificationsUpdated();
      await refreshPosts();
    } catch {
      setErrorMessage("Erro de conexão ao encerrar publicação.");
    } finally {
      setBusyId(null);
    }
  }

  const myPosts = posts.filter((post) => post.authorId === currentUserId);
  const neighborPosts = posts.filter((post) => post.authorId !== currentUserId);

  const normalizedSearch = search.trim().toLowerCase();
  const visibleNeighborPosts = neighborPosts.filter((post) => {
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
      <div className="space-y-2.5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Guia de Serviços</h1>
          <p className="text-xs text-slate-500">
            Ofertas e solicitações entre vizinhos • Atualização automática
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => openCreateDialog("OFFER")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Oferecer serviço</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateDialog("REQUEST")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100"
          >
            <HandHelping className="h-4 w-4" aria-hidden="true" />
            <span>Solicitar serviço</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-800"
        >
          {feedback}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      {myPosts.length > 0 ? (
        <section className="space-y-2.5 rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-teal-900">
              Suas publicações ativas
            </h2>
            <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-bold text-white">
              {myPosts.length}
            </span>
          </div>

          <ul className="space-y-2.5">
            {myPosts.map((post) => {
              const Icon = CATEGORY_ICONS[post.category];
              const isBusy = busyId === post.id;
              const isEditingThis = editing?.id === post.id;
              const isConfirmingClose = confirmCloseId === post.id;

              return (
                <li
                  key={post.id}
                  className="space-y-2.5 rounded-2xl border border-teal-200 bg-white p-3 shadow-2xs"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              post.direction === "OFFER"
                                ? "bg-teal-100 text-teal-900"
                                : "bg-indigo-100 text-indigo-900"
                            }`}
                          >
                            {post.direction === "OFFER" ? "Ofereço" : "Preciso"}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {SERVICE_CATEGORY_LABELS[post.category]}
                          </span>
                        </div>
                        <span className="shrink-0 text-xs font-bold text-teal-800">
                          {formatServicePrice(post.priceCents)}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900">
                        {post.title}
                      </h3>
                      {post.availability ? (
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800">
                          <CalendarClock
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{post.availability}</span>
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {isEditingThis ? (
                    <form
                      onSubmit={handleSaveEdit}
                      className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <select
                        aria-label="Categoria"
                        value={editing.category}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            category: e.target.value as ServiceCategory,
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        {SERVICE_CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={120}
                        value={editing.title}
                        onChange={(e) =>
                          setEditing({ ...editing, title: e.target.value })
                        }
                        placeholder="Título"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        maxLength={1500}
                        value={editing.description}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            description: e.target.value,
                          })
                        }
                        placeholder="Descrição"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <input
                        type="text"
                        maxLength={120}
                        value={editing.availability}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            availability: e.target.value,
                          })
                        }
                        placeholder="Dias e horários (opcional)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editing.priceBrl}
                        onChange={(e) =>
                          setEditing({ ...editing, priceBrl: e.target.value })
                        }
                        placeholder="Valor R$ (vazio = A combinar)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="flex-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                        >
                          {isBusy ? "Salvando..." : "Salvar alterações"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setEditing(null)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {isConfirmingClose ? (
                    <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-2.5">
                      <p className="text-center text-[11px] font-medium text-rose-800">
                        Deseja encerrar esta publicação? Ela sairá do mural.
                      </p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleClosePost(post)}
                          className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isBusy ? "Encerrando..." : "Confirmar encerramento"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmCloseId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                        >
                          Manter
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setEditing(
                            isEditingThis
                              ? null
                              : {
                                  id: post.id,
                                  category: post.category,
                                  title: post.title,
                                  description: post.description,
                                  availability: post.availability ?? "",
                                  priceBrl:
                                    post.priceCents && post.priceCents > 0
                                      ? (post.priceCents / 100)
                                          .toFixed(2)
                                          .replace(".", ",")
                                      : "",
                                },
                          )
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmCloseId(post.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Encerrar</span>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Serviços do condomínio ({visibleNeighborPosts.length})
          </h2>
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

          <fieldset
            aria-label="Filtrar por tipo de publicação"
            className="grid grid-cols-3 gap-1 rounded-xl border-0 bg-slate-100 p-1"
          >
            {(
              [
                { key: "ALL", label: "Todos" },
                { key: "OFFER", label: "Ofertas" },
                { key: "REQUEST", label: "Pedidos" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={directionFilter === tab.key}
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
          </fieldset>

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

        {visibleNeighborPosts.length === 0 ? (
          <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <Wrench
              className="mx-auto h-7 w-7 text-slate-400"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-slate-700">
              Nenhum serviço de vizinhos encontrado
            </p>
            <p className="text-xs text-slate-500">
              Divulgue seu trabalho ou peça uma indicação usando os botões
              acima.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleNeighborPosts.map((post) => (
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

                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {post.title}
                    </h3>
                    <span className="shrink-0 text-sm font-bold text-teal-800">
                      {formatServicePrice(post.priceCents)}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {post.description}
                  </p>
                  {post.availability ? (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50/80 px-2.5 py-1 text-xs font-semibold text-teal-900">
                      <CalendarClock
                        className="h-3.5 w-3.5 shrink-0 text-teal-700"
                        aria-hidden="true"
                      />
                      <span>{post.availability}</span>
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span className="min-w-0 truncate">
                    Por{" "}
                    <strong className="text-slate-900">
                      {post.author.firstName}
                    </strong>{" "}
                    ({post.author.block} • {post.author.unit})
                  </span>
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
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Contato</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CreateServicePostDialog
        open={dialogOpen}
        initialDirection={dialogDirection}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => {
          setPosts((prev) => [created, ...prev]);
          setFeedback(
            created.direction === "REQUEST"
              ? `Solicitação "${created.title}" publicada! Os vizinhos serão notificados.`
              : `Serviço "${created.title}" publicado.`,
          );
        }}
      />

      <WhatsAppContactSheet
        target={contactTarget}
        onClose={() => setContactTarget(null)}
      />

      <ToastBanner
        kind={errorMessage ? "error" : "success"}
        message={errorMessage ?? feedback}
        onDismiss={() => {
          setErrorMessage(null);
          setFeedback(null);
        }}
      />
    </div>
  );
}
