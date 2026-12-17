"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import Image from "next/image";
import { type SubmitEvent, useCallback, useEffect, useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import { ToastBanner } from "@/components/ui/toast-banner";
import {
  CLASSIFIEDS_UPDATED_EVENT,
  emitNotificationsUpdated,
} from "@/lib/client/live-events";
import type { ClassifiedItemDto } from "@/modules/classifieds/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import { CreateClassifiedDialog } from "./create-classified-dialog";

type KindFilter = "ALL" | "SALE" | "DONATION" | "MINE";

const LIVE_POLL_INTERVAL_MS = 8000;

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
    <div className="relative aspect-4/3 w-full overflow-hidden rounded-xl bg-slate-100">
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

interface EditingItemState {
  id: string;
  title: string;
  description: string;
  priceBrl: string;
}

export function ClassifiedsBoard({
  currentUserId,
  initialItems,
  initialIncomingReservations,
  initialOutgoingReservations,
}: {
  currentUserId: string;
  initialItems: ClassifiedItemDto[];
  initialIncomingReservations: ReservationDetailDto[];
  initialOutgoingReservations: ReservationDetailDto[];
}) {
  const [items, setItems] = useState<ClassifiedItemDto[]>(initialItems);
  const [incomingReservations, setIncomingReservations] = useState<
    ReservationDetailDto[]
  >(initialIncomingReservations);
  const [outgoingReservations, setOutgoingReservations] = useState<
    ReservationDetailDto[]
  >(initialOutgoingReservations);
  const [kindFilter, setKindFilter] = useState<KindFilter>("ALL");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancelResId, setConfirmCancelResId] = useState<string | null>(
    null,
  );
  const [confirmCloseItemId, setConfirmCloseItemId] = useState<string | null>(
    null,
  );
  const [editing, setEditing] = useState<EditingItemState | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshBoard = useCallback(async () => {
    try {
      const [itemsRes, reservationsRes] = await Promise.all([
        fetch("/api/classifieds", { cache: "no-store" }),
        fetch("/api/reservations", { cache: "no-store" }),
      ]);

      if (itemsRes.ok) {
        const itemsData = (await itemsRes.json()) as {
          items?: ClassifiedItemDto[];
        };
        if (itemsData.items) {
          setItems(itemsData.items);
        }
      }

      if (reservationsRes.ok) {
        const resData = (await reservationsRes.json()) as {
          incoming?: ReservationDetailDto[];
          outgoing?: ReservationDetailDto[];
        };
        if (resData.incoming) {
          setIncomingReservations(resData.incoming);
        }
        if (resData.outgoing) {
          setOutgoingReservations(resData.outgoing);
        }
      }
    } catch {
      // Ignore transient network errors during background sync.
    }
  }, []);

  useEffect(() => {
    const triggerRefreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshBoard();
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
        void refreshBoard();
      }
    };

    document.addEventListener("visibilitychange", triggerRefreshIfVisible);
    window.addEventListener("focus", triggerRefreshIfVisible);
    window.addEventListener("online", triggerRefreshIfVisible);
    window.addEventListener(CLASSIFIEDS_UPDATED_EVENT, refreshBoard);
    navigator.serviceWorker?.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", triggerRefreshIfVisible);
      window.removeEventListener("focus", triggerRefreshIfVisible);
      window.removeEventListener("online", triggerRefreshIfVisible);
      window.removeEventListener(CLASSIFIEDS_UPDATED_EVENT, refreshBoard);
      navigator.serviceWorker?.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
    };
  }, [refreshBoard]);

  const activeIncoming = incomingReservations.filter(
    (r) =>
      r.targetType === "CLASSIFIED" &&
      r.status !== "CANCELLED" &&
      r.targetStatus !== "CLOSED",
  );
  const activeOutgoing = outgoingReservations.filter(
    (r) =>
      r.targetType === "CLASSIFIED" &&
      r.status !== "CANCELLED" &&
      r.targetStatus !== "CLOSED",
  );

  const incomingByTargetId = new Map(
    activeIncoming.map((r) => [r.targetId, r]),
  );
  const outgoingByTargetId = new Map(
    activeOutgoing.map((r) => [r.targetId, r]),
  );

  const activeReservations = [
    ...activeIncoming.map((res) => ({ kind: "incoming" as const, res })),
    ...activeOutgoing.map((res) => ({ kind: "outgoing" as const, res })),
  ];

  const itemById = new Map(items.map((item) => [item.id, item]));
  const inProgressTargetIds = new Set(
    activeReservations.map((entry) => entry.res.targetId),
  );

  const normalizedSearch = search.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    if (kindFilter === "MINE") {
      if (item.authorId !== currentUserId) {
        return false;
      }
    } else {
      if (inProgressTargetIds.has(item.id)) {
        return false;
      }
      if (
        (kindFilter === "SALE" || kindFilter === "DONATION") &&
        item.kind !== kindFilter
      ) {
        return false;
      }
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
    setBusyId(item.id);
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

      setFeedback(
        `Reserva registrada em "${item.title}". ${item.author.firstName} foi notificado!`,
      );
      emitNotificationsUpdated();
      await refreshBoard();
    } catch {
      setErrorMessage("Erro de conexão ao registrar interesse.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewReservation(
    reservation: ReservationDetailDto,
    action: "CONFIRM" | "CANCEL",
    completeListing = false,
  ) {
    setBusyId(reservation.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/reservations/${reservation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, completeListing }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        reservation?: ReservationDetailDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.reservation) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível atualizar a reserva.",
        );
        return;
      }

      setConfirmCancelResId(null);
      if (action === "CANCEL") {
        setFeedback(`Reserva de "${reservation.targetTitle}" cancelada.`);
      } else {
        setFeedback(
          `Anúncio "${reservation.targetTitle}" marcado como entregue e encerrado.`,
        );
      }
      emitNotificationsUpdated();
      await refreshBoard();
    } catch {
      setErrorMessage("Erro de conexão ao atualizar reserva.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRenew(item: ClassifiedItemDto) {
    setBusyId(item.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/classifieds/${item.id}/renew`, {
        method: "POST",
      });

      const body = (await response.json().catch(() => ({}))) as {
        item?: ClassifiedItemDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.item) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível renovar o anúncio.",
        );
        return;
      }

      setFeedback(`Anúncio "${item.title}" renovado por mais 15 dias.`);
      await refreshBoard();
    } catch {
      setErrorMessage("Erro de conexão ao renovar anúncio.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCloseItem(item: ClassifiedItemDto) {
    setBusyId(item.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/classifieds/${item.id}/close`, {
        method: "POST",
      });

      const body = (await response.json().catch(() => ({}))) as {
        item?: ClassifiedItemDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.item) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível encerrar o anúncio.",
        );
        return;
      }

      setConfirmCloseItemId(null);
      setFeedback(`Anúncio "${item.title}" encerrado.`);
      emitNotificationsUpdated();
      await refreshBoard();
    } catch {
      setErrorMessage("Erro de conexão ao encerrar anúncio.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEdit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) {
      return;
    }

    const target = items.find((c) => c.id === editing.id);
    if (!target) {
      return;
    }

    let priceCents = 0;
    if (target.kind === "SALE") {
      const parsed = Number.parseFloat(editing.priceBrl.replace(",", "."));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMessage("Informe um preço válido maior que zero.");
        return;
      }
      priceCents = Math.round(parsed * 100);
    }

    setBusyId(editing.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/classifieds/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editing.title,
          description: editing.description,
          ...(target.kind === "SALE" ? { priceCents } : {}),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        item?: ClassifiedItemDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.item) {
        setErrorMessage(body.error?.message ?? "Erro ao salvar edição.");
        return;
      }

      setEditing(null);
      setFeedback(`Anúncio "${body.item.title}" atualizado.`);
      await refreshBoard();
    } catch {
      setErrorMessage("Erro de conexão ao salvar edição.");
    } finally {
      setBusyId(null);
    }
  }

  function renderReservationControls(
    reservation: ReservationDetailDto,
    isOwner: boolean,
  ) {
    const isBusy = busyId === reservation.id;
    const isConfirmingCancel = confirmCancelResId === reservation.id;
    const otherParticipant = isOwner
      ? reservation.requester
      : reservation.owner;

    return (
      <div className="space-y-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            setContactTarget({
              targetType: "RESERVATION",
              targetId: reservation.id,
              title: reservation.targetTitle,
              authorFirstName: otherParticipant.firstName,
              block: otherParticipant.block,
              unit: otherParticipant.unit,
              whatsappMasked: otherParticipant.whatsappMasked,
            })
          }
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>Falar com {otherParticipant.firstName} no WhatsApp</span>
        </button>

        {isConfirmingCancel ? (
          <div className="space-y-2 rounded-xl border border-rose-200 bg-white p-2.5">
            <p className="text-center text-[11px] font-medium text-rose-800">
              {isOwner
                ? `Ao cancelar, ${reservation.requester.firstName} será avisado e o item voltará a ficar disponível.`
                : `Ao cancelar, ${reservation.owner.firstName} será avisado e o item voltará a ficar disponível.`}
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void handleReviewReservation(reservation, "CANCEL", false)
                }
                className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isBusy ? "Cancelando..." : "Confirmar cancelamento"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmCancelResId(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Manter
              </button>
            </div>
          </div>
        ) : isOwner ? (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void handleReviewReservation(reservation, "CONFIRM", true)
              }
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Marcar como entregue</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmCancelResId(reservation.id)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancelar reserva</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmCancelResId(reservation.id)}
            className="flex w-full items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancelar reserva</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Classificados</h1>
          <p className="text-xs text-slate-500">
            Venda e doação entre moradores • Atualização automática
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

      {activeReservations.length > 0 ? (
        <section className="space-y-2.5 rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-teal-900">
              Em andamento para você
            </h2>
            <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-bold text-white">
              {activeReservations.length}
            </span>
          </div>
          <ul className="space-y-2.5">
            {activeReservations.map(({ kind, res }) => {
              const isOwner = kind === "incoming";
              const other = isOwner ? res.requester : res.owner;
              const targetItem = itemById.get(res.targetId);
              const thumbUrl = targetItem?.photos[0];

              return (
                <li
                  key={res.id}
                  className="space-y-2.5 rounded-2xl border border-teal-200 bg-white p-3 shadow-2xs"
                >
                  <div className="flex items-center gap-3">
                    {thumbUrl ? (
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        <Image
                          src={thumbUrl}
                          alt={res.targetTitle}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isOwner
                              ? "bg-amber-100 text-amber-900"
                              : "bg-teal-100 text-teal-900"
                          }`}
                        >
                          {isOwner ? "Reserva recebida" : "Sua reserva"}
                        </span>
                        {targetItem ? (
                          <span className="shrink-0 text-xs font-bold text-teal-800">
                            {targetItem.kind === "DONATION"
                              ? "Grátis"
                              : formatPriceBrl(targetItem.priceCents)}
                          </span>
                        ) : null}
                      </div>

                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {res.targetTitle}
                      </h3>
                      <p className="truncate text-xs text-slate-600">
                        {isOwner ? "Interessado: " : "Anunciante: "}
                        <strong className="text-slate-900">
                          {other.firstName}
                        </strong>{" "}
                        ({other.block} • {other.unit})
                      </p>
                    </div>
                  </div>

                  {renderReservationControls(res, isOwner)}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {kindFilter === "MINE"
              ? `Meus anúncios (${visibleItems.length})`
              : `Anúncios do condomínio (${visibleItems.length})`}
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
              aria-label="Buscar anúncios por título"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <fieldset
            aria-label="Filtrar por tipo de anúncio"
            className="grid grid-cols-4 gap-1 rounded-xl border-0 bg-slate-100 p-1"
          >
            {(
              [
                { key: "ALL", label: "Todos" },
                { key: "SALE", label: "Venda" },
                { key: "DONATION", label: "Doação" },
                { key: "MINE", label: "Meus" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={kindFilter === tab.key}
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
          </fieldset>
        </div>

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
              const incomingRes = incomingByTargetId.get(item.id);
              const myReservation = outgoingByTargetId.get(item.id);
              const daysRemaining = getDaysRemaining(item.expiresAt);
              const isBusy = busyId === item.id;
              const isEditingThis = editing?.id === item.id;
              const isConfirmingClose = confirmCloseItemId === item.id;

              return (
                <li
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <PhotoCarousel photos={item.photos} title={item.title} />

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isOwner ? (
                      <span className="rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Seu anúncio
                      </span>
                    ) : null}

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
                    <div className="space-y-2.5">
                      {incomingRes ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                          Reserva ativa com{" "}
                          <strong>{incomingRes.requester.firstName}</strong> —
                          gerencie em &ldquo;Em andamento para você&rdquo;
                          acima.
                        </div>
                      ) : null}

                      {isEditingThis ? (
                        <form
                          onSubmit={handleSaveEdit}
                          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3"
                        >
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
                          {item.kind === "SALE" ? (
                            <input
                              type="text"
                              inputMode="decimal"
                              required
                              value={editing.priceBrl}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  priceBrl: e.target.value,
                                })
                              }
                              placeholder="Valor (R$)"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                            />
                          ) : null}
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
                            Deseja encerrar este anúncio? Ele sairá do mural.
                          </p>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCloseItem(item)}
                              className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {isBusy
                                ? "Encerrando..."
                                : "Confirmar encerramento"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmCloseItemId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                            >
                              Manter
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setEditing(
                                isEditingThis
                                  ? null
                                  : {
                                      id: item.id,
                                      title: item.title,
                                      description: item.description,
                                      priceBrl:
                                        item.kind === "SALE"
                                          ? (item.priceCents / 100)
                                              .toFixed(2)
                                              .replace(".", ",")
                                          : "",
                                    },
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Pencil
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRenew(item)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                          >
                            <RefreshCw
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Renovar (+15d)</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCloseItemId(item.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Encerrar</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {item.status === "AVAILABLE" ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReserve(item)}
                            className="flex-1 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
                          >
                            {isBusy
                              ? "Reservando..."
                              : "Tenho interesse / Reservar"}
                          </button>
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
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                          >
                            <MessageCircle
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            <span>Dúvida</span>
                          </button>
                        </div>
                      ) : myReservation ? (
                        <div className="space-y-2">
                          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                            Você reservou este item • Combine a retirada pelo
                            WhatsApp
                          </div>
                          {renderReservationControls(myReservation, false)}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                          Item reservado por outro morador
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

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
