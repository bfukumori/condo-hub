"use client";

import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  MessageCircle,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import { ToastBanner } from "@/components/ui/toast-banner";
import type { ReservationStatus } from "@/generated/prisma/client";
import type { ClassifiedItemDto } from "@/modules/classifieds/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import { CreateClassifiedDialog } from "./create-classified-dialog";

type KindFilter = "ALL" | "SALE" | "DONATION";

function formatPriceBrl(priceCents: number): string {
  return (priceCents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function getDaysRemaining(expiresAtIso: string): number {
  const diff = new Date(expiresAtIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function PhotoCarousel({ photos, title }: { photos: string[]; title: string }) {
  const [index, setIndex] = useState(0);
  const currentUrl = photos[index];
  if (!currentUrl) {
    return null;
  }

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100">
      <Image
        src={currentUrl}
        alt={`${title} — foto ${index + 1}`}
        fill
        unoptimized
        className="object-cover"
      />
      {photos.length > 1 ? (
        <>
          <button
            type="button"
            onClick={() =>
              setIndex((prev) => (prev - 1 + photos.length) % photos.length)
            }
            aria-label="Foto anterior"
            className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-slate-900/65 p-1.5 text-white hover:bg-slate-900"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev + 1) % photos.length)}
            aria-label="Próxima foto"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-slate-900/65 p-1.5 text-white hover:bg-slate-900"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="absolute right-2 bottom-2 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-semibold text-white">
            {index + 1}/{photos.length}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ClassifiedsBoard({
  currentUserId,
  initialItems,
  initialOutgoingReservations,
}: {
  currentUserId: string;
  initialItems: ClassifiedItemDto[];
  initialOutgoingReservations: ReservationDetailDto[];
}) {
  const [items, setItems] = useState<ClassifiedItemDto[]>(initialItems);
  const [myReservationsByTargetId, setMyReservationsByTargetId] = useState<
    Map<string, { id: string; status: ReservationStatus }>
  >(
    () =>
      new Map(
        initialOutgoingReservations
          .filter(
            (r) => r.targetType === "CLASSIFIED" && r.status !== "CANCELLED",
          )
          .map((r) => [r.targetId, { id: r.id, status: r.status }]),
      ),
  );
  const [kindFilter, setKindFilter] = useState<KindFilter>("ALL");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const normalizedSearch = search.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    if (kindFilter !== "ALL" && item.kind !== kindFilter) {
      return false;
    }
    if (
      normalizedSearch.length > 0 &&
      !item.title.toLowerCase().includes(normalizedSearch)
    ) {
      return false;
    }
    return true;
  });

  async function handleReserve(item: ClassifiedItemDto) {
    setReservingId(item.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "CLASSIFIED",
          targetId: item.id,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        reservation?: ReservationDetailDto;
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível reservar este item.",
        );
        return;
      }

      setItems((prev) =>
        prev.map((current) =>
          current.id === item.id ? { ...current, status: "RESERVED" } : current,
        ),
      );
      if (body.reservation) {
        const createdReservation = body.reservation;
        setMyReservationsByTargetId((prev) => {
          const next = new Map(prev);
          next.set(item.id, {
            id: createdReservation.id,
            status: createdReservation.status,
          });
          return next;
        });
      }
      setFeedback(
        `Interesse registrado em "${item.title}". Acompanhe em Perfil > Minhas Reservas.`,
      );
    } catch {
      setErrorMessage("Erro de conexão ao registrar interesse.");
    } finally {
      setReservingId(null);
    }
  }

  async function handleCancelReservation(item: ClassifiedItemDto) {
    const myReservation = myReservationsByTargetId.get(item.id);
    if (!myReservation) {
      return;
    }

    setCancellingId(item.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/reservations/${myReservation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        reservation?: ReservationDetailDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.reservation) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível cancelar a reserva.",
        );
        return;
      }

      const nextStatus = body.reservation.targetStatus;
      setItems((prev) =>
        prev.map((current) =>
          current.id === item.id ? { ...current, status: nextStatus } : current,
        ),
      );
      setMyReservationsByTargetId((prev) => {
        const next = new Map(prev);
        next.delete(item.id);
        return next;
      });
      setFeedback(`Reserva de "${item.title}" cancelada.`);
    } catch {
      setErrorMessage("Erro de conexão ao cancelar reserva.");
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Classificados</h1>
          <p className="text-xs text-slate-500">
            Venda e doação entre moradores (expira em 15 dias)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Anunciar</span>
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
            aria-label="Buscar anúncios por título"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filtrar por tipo de anúncio"
          className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
        >
          {(
            [
              { key: "ALL", label: "Todos" },
              { key: "SALE", label: "Venda" },
              { key: "DONATION", label: "Doação" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={kindFilter === tab.key}
              onClick={() => setKindFilter(tab.key)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                kindFilter === tab.key
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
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

      {visibleItems.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
          <ShoppingBag
            className="mx-auto h-7 w-7 text-slate-400"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-slate-700">
            Nenhum anúncio ativo encontrado
          </p>
          <p className="text-xs text-slate-500">
            Publique um item para venda ou doação usando o botão acima.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {visibleItems.map((item) => {
            const isOwner = item.authorId === currentUserId;
            const myReservation = myReservationsByTargetId.get(item.id);
            const daysRemaining = getDaysRemaining(item.expiresAt);

            return (
              <li
                key={item.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <PhotoCarousel photos={item.photos} title={item.title} />

                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.status === "AVAILABLE"
                        ? "bg-teal-50 text-teal-800"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {item.status === "AVAILABLE" ? "Disponível" : "Reservado"}
                  </span>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.kind === "DONATION"
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {item.kind === "DONATION" ? "Doação" : "Venda"}
                  </span>

                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {item.condition === "NEW" ? "Novo" : "Usado"}
                  </span>

                  <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                    <span>{daysRemaining}d</span>
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {item.title}
                    </h2>
                    <span className="shrink-0 text-sm font-bold text-teal-800">
                      {item.kind === "DONATION"
                        ? "Grátis"
                        : formatPriceBrl(item.priceCents)}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span>
                    Por{" "}
                    <strong className="text-slate-900">
                      {item.author.firstName}
                    </strong>{" "}
                    ({item.author.block} • {item.author.unit})
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {item.author.whatsappMasked}
                  </span>
                </div>

                {isOwner ? (
                  <p className="text-center text-xs font-medium text-slate-500">
                    Seu anúncio • Gerencie em Perfil
                  </p>
                ) : (
                  <div className="space-y-2">
                    {item.status === "AVAILABLE" ? (
                      <button
                        type="button"
                        disabled={reservingId === item.id}
                        onClick={() => handleReserve(item)}
                        className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
                      >
                        {reservingId === item.id
                          ? "Reservando..."
                          : "Tenho interesse / Reservar"}
                      </button>
                    ) : myReservation ? (
                      <div className="space-y-2">
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                          {myReservation.status === "CONFIRMED"
                            ? "Você reservou este item (confirmado pelo anunciante)"
                            : "Você reservou este item (aguardando anunciante)"}
                        </div>
                        <button
                          type="button"
                          disabled={cancellingId === item.id}
                          onClick={() => handleCancelReservation(item)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {cancellingId === item.id
                              ? "Cancelando..."
                              : "Cancelar reserva"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                        Item reservado por outro morador
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setContactTarget({
                          targetType: "CLASSIFIED",
                          targetId: item.id,
                          title: item.title,
                          authorFirstName: item.author.firstName,
                          block: item.author.block,
                          unit: item.author.unit,
                          whatsappMasked: item.author.whatsappMasked,
                        })
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                    >
                      <MessageCircle
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Chamar no WhatsApp</span>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <CreateClassifiedDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => {
          setItems((prev) => [created, ...prev]);
          setFeedback(`Anúncio "${created.title}" publicado por 15 dias.`);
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
