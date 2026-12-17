"use client";

import {
  Check,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Pencil,
  RefreshCw,
  X,
} from "lucide-react";
import Link from "next/link";
import { type SubmitEvent, useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import type {
  GarageLoanStatus,
  ListingStatus,
  ServicePostStatus,
} from "@/generated/prisma/client";
import type { ClassifiedItemDto } from "@/modules/classifieds/schema";
import type { GarageListingDto } from "@/modules/garage/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import type { ServicePostDto } from "@/modules/services/schema";

function formatPriceBrl(priceCents: number): string {
  return (priceCents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

const STATUS_LABELS: Record<ListingStatus, string> = {
  AVAILABLE: "Disponível",
  RESERVED: "Reservado",
  CLOSED: "Concluído",
};

const GARAGE_LOAN_STATUS_LABELS: Record<GarageLoanStatus, string> = {
  OPEN: "Em aberto",
  ACCEPTED: "Confirmado",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
};

export type ActivityFilter =
  "all" | "garage" | "reservations" | "classifieds" | "services";

type EditingState =
  | {
      kind: "classified";
      id: string;
      title: string;
      description: string;
      priceBrl: string;
    }
  | {
      kind: "garage";
      id: string;
      title: string;
      availabilityText: string;
      notes: string;
    }
  | {
      kind: "service";
      id: string;
      title: string;
      description: string;
      availability: string;
      priceBrl: string;
    }
  | null;

export function MyListingsSection({
  currentUserId,
  initialClassifieds,
  initialGarageListings,
  initialServicePosts,
  initialIncomingReservations,
  initialOutgoingReservations,
  initialFilter = "all",
  filterSignal = 0,
}: {
  currentUserId: string;
  initialClassifieds: ClassifiedItemDto[];
  initialGarageListings: GarageListingDto[];
  initialServicePosts: ServicePostDto[];
  initialIncomingReservations: ReservationDetailDto[];
  initialOutgoingReservations: ReservationDetailDto[];
  initialFilter?: ActivityFilter;
  filterSignal?: number;
}) {
  const [myClassifieds, setMyClassifieds] =
    useState<ClassifiedItemDto[]>(initialClassifieds);
  const [myGarageListings, setMyGarageListings] = useState<GarageListingDto[]>(
    initialGarageListings,
  );
  const [myServicePosts, setMyServicePosts] =
    useState<ServicePostDto[]>(initialServicePosts);
  const [incoming, setIncoming] = useState<ReservationDetailDto[]>(
    initialIncomingReservations,
  );
  const [outgoing, setOutgoing] = useState<ReservationDetailDto[]>(
    initialOutgoingReservations,
  );
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [editing, setEditing] = useState<EditingState>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancelGarageId, setConfirmCancelGarageId] = useState<
    string | null
  >(null);
  const [activeFilter, setActiveFilter] =
    useState<ActivityFilter>(initialFilter);
  const [lastSignal, setLastSignal] = useState(filterSignal);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (filterSignal !== lastSignal) {
    setLastSignal(filterSignal);
    setActiveFilter(initialFilter);
  }

  async function handleCancelOutgoingReservation(
    reservation: ReservationDetailDto,
  ) {
    setBusyId(reservation.id);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/reservations/${reservation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL", completeListing: false }),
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

      const updated = body.reservation;
      setOutgoing((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao cancelar reserva.");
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

      const updated = body.reservation;
      setIncoming((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r)),
      );

      setMyClassifieds((prev) =>
        prev.map((item) =>
          item.id === updated.targetId
            ? { ...item, status: updated.targetStatus }
            : item,
        ),
      );
    } catch {
      setErrorMessage("Erro de conexão ao atualizar reserva.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelGarageLoan(listingId: string) {
    setBusyId(listingId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/garage-listings/${listingId}/cancel`, {
        method: "POST",
      });

      const body = (await response.json().catch(() => ({}))) as {
        listing?: GarageListingDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.listing) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível cancelar a solicitação.",
        );
        return;
      }

      const updated = body.listing;
      setConfirmCancelGarageId(null);
      setMyGarageListings((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao cancelar solicitação.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleServiceStatusChange(
    postId: string,
    status: ServicePostStatus,
  ) {
    setBusyId(postId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/services/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        post?: ServicePostDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.post) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível atualizar o serviço.",
        );
        return;
      }

      const updated = body.post;
      setMyServicePosts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao atualizar serviço.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEdit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) {
      return;
    }

    setBusyId(editing.id);
    setErrorMessage(null);

    try {
      if (editing.kind === "classified") {
        const target = myClassifieds.find((c) => c.id === editing.id);
        const priceCents =
          target?.kind === "DONATION"
            ? 0
            : Math.round(
                Number.parseFloat(editing.priceBrl.replace(",", ".")) * 100,
              );

        const response = await fetch(`/api/classifieds/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editing.title,
            description: editing.description,
            ...(target?.kind === "SALE" ? { priceCents } : {}),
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
        const updated = body.item;
        setMyClassifieds((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)),
        );
      } else if (editing.kind === "garage") {
        const response = await fetch(`/api/garage-listings/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editing.title,
            availabilityText: editing.availabilityText,
            notes:
              editing.notes.trim().length > 0 ? editing.notes.trim() : null,
          }),
        });
        const body = (await response.json().catch(() => ({}))) as {
          listing?: GarageListingDto;
          error?: { message?: string };
        };
        if (!response.ok || !body.listing) {
          setErrorMessage(body.error?.message ?? "Erro ao salvar edição.");
          return;
        }
        const updated = body.listing;
        setMyGarageListings((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g)),
        );
      } else {
        const trimmedPrice = editing.priceBrl.trim();
        let priceCents: number | null = null;
        if (trimmedPrice.length > 0) {
          const parsed = Number.parseFloat(trimmedPrice.replace(",", "."));
          if (!Number.isFinite(parsed) || parsed <= 0) {
            setErrorMessage(
              "Informe um preço válido maior que zero ou deixe vazio.",
            );
            return;
          }
          priceCents = Math.round(parsed * 100);
        }

        const response = await fetch(`/api/services/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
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
        const updated = body.post;
        setMyServicePosts((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s)),
        );
      }

      setEditing(null);
    } catch {
      setErrorMessage("Erro de conexão ao salvar alterações.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRenew(itemId: string) {
    setBusyId(itemId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/classifieds/${itemId}/renew`, {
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

      const renewed = body.item;
      setMyClassifieds((prev) =>
        prev.map((item) => (item.id === renewed.id ? renewed : item)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao renovar anúncio.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleClose(itemId: string) {
    setBusyId(itemId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/classifieds/${itemId}/close`, {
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

      const closed = body.item;
      setMyClassifieds((prev) =>
        prev.map((item) => (item.id === closed.id ? closed : item)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao encerrar anúncio.");
    } finally {
      setBusyId(null);
    }
  }

  const activeIncoming = incoming.filter((r) => r.status !== "CANCELLED");
  const reservationsCount = activeIncoming.length + outgoing.length;

  const filterChips: Array<{
    key: ActivityFilter;
    label: string;
    count: number;
  }> = [
    {
      key: "all",
      label: "Todas",
      count:
        myGarageListings.length +
        reservationsCount +
        myClassifieds.length +
        myServicePosts.length,
    },
    { key: "garage", label: "Vagas", count: myGarageListings.length },
    { key: "reservations", label: "Reservas", count: reservationsCount },
    { key: "classifieds", label: "Classificados", count: myClassifieds.length },
    { key: "services", label: "Serviços", count: myServicePosts.length },
  ];

  const showReservations =
    activeFilter === "all" || activeFilter === "reservations";
  const showGarage = activeFilter === "all" || activeFilter === "garage";
  const showClassifieds =
    activeFilter === "all" || activeFilter === "classifieds";
  const showServices = activeFilter === "all" || activeFilter === "services";

  return (
    <div className="space-y-5">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {filterChips.map((chip) => {
          const selected = activeFilter === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setActiveFilter(chip.key)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                selected
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {chip.label} ({chip.count})
            </button>
          );
        })}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      {showReservations ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Reservas Pendentes ({activeIncoming.length})
          </h2>

          {activeIncoming.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              Nenhum morador reservou seus anúncios no momento.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {activeIncoming.map((res) => {
                const isBusy = busyId === res.id;
                return (
                  <li
                    key={res.id}
                    className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                          Classificados
                        </span>
                        <p className="text-sm font-bold text-slate-900">
                          {res.targetTitle}
                        </p>
                        <p className="text-xs text-slate-600">
                          Interessado:{" "}
                          <strong>
                            {res.requester.firstName} ({res.requester.block} •{" "}
                            {res.requester.unit})
                          </strong>
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {res.requester.whatsappMasked}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          res.status === "CONFIRMED"
                            ? "bg-teal-50 text-teal-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {res.status === "CONFIRMED"
                          ? "Confirmada"
                          : "Aguardando"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setContactTarget({
                            targetType: "RESERVATION",
                            targetId: res.id,
                            title: res.targetTitle,
                            authorFirstName: res.requester.firstName,
                            block: res.requester.block,
                            unit: res.requester.unit,
                            whatsappMasked: res.requester.whatsappMasked,
                          })
                        }
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <MessageCircle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Chamar no WhatsApp</span>
                      </button>

                      {res.status === "PENDING_OWNER" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleReviewReservation(res, "CONFIRM", false)
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Confirmar</span>
                        </button>
                      ) : null}

                      {res.targetStatus !== "CLOSED" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleReviewReservation(res, "CONFIRM", true)
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Concluir item</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleReviewReservation(res, "CANCEL", false)
                        }
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {showGarage ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Meus Empréstimos de Vaga ({myGarageListings.length})
          </h2>

          {myGarageListings.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              Você ainda não participou de nenhum empréstimo de vaga.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {myGarageListings.map((listing) => {
                const isBusy = busyId === listing.id;
                const isRequester = listing.requesterId === currentUserId;
                const isLender = listing.lenderId === currentUserId;
                const otherParticipant = isRequester
                  ? listing.lender
                  : listing.requester;
                const isEditingThis =
                  editing?.kind === "garage" && editing.id === listing.id;
                return (
                  <li
                    key={listing.id}
                    className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                          {isLender
                            ? "Vaga que emprestei"
                            : "Meu pedido de vaga"}
                        </span>
                        <p className="text-sm font-bold text-slate-900">
                          {listing.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {listing.floorName ? `${listing.floorName} • ` : ""}
                          {listing.availabilityText}
                        </p>
                        {otherParticipant ? (
                          <p className="mt-0.5 text-xs text-slate-600">
                            {isRequester ? "Emprestada por: " : "Para: "}
                            <strong>
                              {otherParticipant.firstName} (
                              {otherParticipant.block} • {otherParticipant.unit}
                              )
                            </strong>
                          </p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isRequester && listing.status === "OPEN" ? (
                          <button
                            type="button"
                            onClick={() =>
                              setEditing(
                                isEditingThis
                                  ? null
                                  : {
                                      kind: "garage",
                                      id: listing.id,
                                      title: listing.title,
                                      availabilityText:
                                        listing.availabilityText,
                                      notes: listing.notes ?? "",
                                    },
                              )
                            }
                            aria-label={`Editar ${listing.title}`}
                            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        ) : null}
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            listing.status === "ACCEPTED"
                              ? "bg-emerald-50 text-emerald-800"
                              : listing.status === "OPEN"
                                ? "bg-teal-50 text-teal-800"
                                : listing.status === "CANCELLED"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {GARAGE_LOAN_STATUS_LABELS[listing.status]}
                        </span>
                      </div>
                    </div>

                    {isEditingThis ? (
                      <form
                        onSubmit={handleSaveEdit}
                        className="space-y-2 pt-1"
                      >
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={editing.title}
                          onChange={(e) =>
                            setEditing({ ...editing, title: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={editing.availabilityText}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              availabilityText: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={editing.notes}
                          onChange={(e) =>
                            setEditing({ ...editing, notes: e.target.value })
                          }
                          placeholder="Observações (opcional)"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="flex-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : null}

                    {listing.status === "ACCEPTED" ||
                    listing.status === "COMPLETED" ? (
                      listing.spotLabel || listing.floorName ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950">
                          <span className="font-semibold">
                            {isRequester
                              ? "Vaga recebida: "
                              : "Vaga emprestada: "}
                          </span>
                          <span className="font-bold">
                            {listing.spotLabel ?? listing.floorName}
                          </span>
                          {listing.spotLabel && listing.floorName ? (
                            <span className="text-emerald-800">
                              {" "}
                              • {listing.floorName}
                            </span>
                          ) : null}
                        </div>
                      ) : null
                    ) : null}

                    {listing.status === "ACCEPTED" ? (
                      <div className="flex flex-wrap gap-2">
                        {listing.mapId &&
                        listing.pinX !== null &&
                        listing.pinY !== null ? (
                          <Link
                            href={`/garage?view=map&listingId=${listing.id}`}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100"
                          >
                            <MapPin
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              Ver vaga na planta
                              {listing.floorName
                                ? ` (${listing.floorName})`
                                : ""}
                            </span>
                          </Link>
                        ) : null}

                        {otherParticipant ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setContactTarget({
                                targetType: "GARAGE",
                                targetId: listing.id,
                                title: listing.title,
                                authorFirstName: otherParticipant.firstName,
                                block: otherParticipant.block,
                                unit: otherParticipant.unit,
                                whatsappMasked: otherParticipant.whatsappMasked,
                              })
                            }
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <MessageCircle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Chamar no WhatsApp</span>
                          </button>
                        ) : null}

                        {confirmCancelGarageId === listing.id ? (
                          <div className="w-full space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-2.5">
                            <p className="text-center text-[11px] font-medium text-rose-800">
                              {isLender
                                ? `Ao cancelar, ${listing.requester.firstName} será avisado e o pedido voltará a ficar em aberto.`
                                : `Ao cancelar, ${otherParticipant?.firstName ?? "o vizinho"} será avisado e sua solicitação será encerrada.`}
                            </p>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleCancelGarageLoan(listing.id)
                                }
                                className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {isBusy
                                  ? "Cancelando..."
                                  : "Confirmar cancelamento"}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmCancelGarageId(null)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Manter
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCancelGarageId(listing.id)}
                            className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isRequester
                                ? "Cancelar solicitação"
                                : "Cancelar empréstimo"}
                            </span>
                          </button>
                        )}
                      </div>
                    ) : listing.status === "OPEN" && isRequester ? (
                      confirmCancelGarageId === listing.id ? (
                        <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-2.5">
                          <p className="text-center text-[11px] font-medium text-rose-800">
                            Deseja cancelar esta solicitação de vaga?
                          </p>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleCancelGarageLoan(listing.id)
                              }
                              className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {isBusy
                                ? "Cancelando..."
                                : "Confirmar cancelamento"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmCancelGarageId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              Manter
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmCancelGarageId(listing.id)}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancelar solicitação</span>
                        </button>
                      )
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {showClassifieds ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Meus Anúncios nos Classificados ({myClassifieds.length})
          </h2>

          {myClassifieds.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              Você ainda não publicou anúncios nos Classificados.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {myClassifieds.map((item) => {
                const isBusy = busyId === item.id;
                const isEditingThis =
                  editing?.kind === "classified" && editing.id === item.id;
                return (
                  <li
                    key={item.id}
                    className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.kind === "DONATION"
                            ? "Doação"
                            : formatPriceBrl(item.priceCents)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditing(
                              isEditingThis
                                ? null
                                : {
                                    kind: "classified",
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
                          aria-label={`Editar ${item.title}`}
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {item.isExpired && item.status !== "CLOSED" ? (
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            Expirado
                          </span>
                        ) : null}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                    </div>

                    {isEditingThis ? (
                      <form
                        onSubmit={handleSaveEdit}
                        className="space-y-2 pt-1"
                      >
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={editing.title}
                          onChange={(e) =>
                            setEditing({ ...editing, title: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          required
                          minLength={5}
                          value={editing.description}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              description: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        {item.kind === "SALE" ? (
                          <input
                            type="text"
                            required
                            value={editing.priceBrl}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                priceBrl: e.target.value,
                              })
                            }
                            placeholder="Valor (R$)"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                          />
                        ) : null}
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="flex-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : null}

                    {item.status !== "CLOSED" ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRenew(item.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                        >
                          <RefreshCw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Renovar (+15 dias)</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleClose(item.id)}
                          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Encerrar
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {showServices ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Meus Serviços ({myServicePosts.length})
          </h2>

          {myServicePosts.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              Você ainda não publicou no Guia de Serviços.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {myServicePosts.map((post) => {
                const isBusy = busyId === post.id;
                const isActive = post.status === "ACTIVE";
                const isEditingThis =
                  editing?.kind === "service" && editing.id === post.id;
                return (
                  <li
                    key={post.id}
                    className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {post.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {post.direction === "OFFER"
                            ? "Oferta"
                            : "Solicitação"}{" "}
                          •{" "}
                          {post.priceCents && post.priceCents > 0
                            ? formatPriceBrl(post.priceCents)
                            : "A combinar"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditing(
                              isEditingThis
                                ? null
                                : {
                                    kind: "service",
                                    id: post.id,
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
                          aria-label={`Editar ${post.title}`}
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isActive
                              ? "bg-teal-50 text-teal-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {isActive ? "Ativo" : "Encerrado"}
                        </span>
                      </div>
                    </div>

                    {isEditingThis ? (
                      <form
                        onSubmit={handleSaveEdit}
                        className="space-y-2 pt-1"
                      >
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={editing.title}
                          onChange={(e) =>
                            setEditing({ ...editing, title: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          required
                          minLength={5}
                          value={editing.description}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              description: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={editing.availability}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              availability: e.target.value,
                            })
                          }
                          placeholder="Horários (opcional)"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editing.priceBrl}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              priceBrl: e.target.value,
                            })
                          }
                          placeholder="Preço R$ (vazio = A combinar)"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="flex-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleServiceStatusChange(
                          post.id,
                          isActive ? "CLOSED" : "ACTIVE",
                        )
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {isActive ? "Encerrar publicação" : "Reativar publicação"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {showReservations && outgoing.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Minhas Reservas ({outgoing.length})
          </h2>
          <ul className="space-y-2.5">
            {outgoing.map((res) => {
              const isBusy = busyId === res.id;
              return (
                <li
                  key={res.id}
                  className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                        Classificados
                      </span>
                      <p className="text-sm font-bold text-slate-900">
                        {res.targetTitle}
                      </p>
                      <p className="text-slate-600">
                        Anunciante:{" "}
                        <strong>
                          {res.owner.firstName} ({res.owner.block} •{" "}
                          {res.owner.unit})
                        </strong>
                      </p>
                      {res.owner.whatsappMasked ? (
                        <p className="font-mono text-[11px] text-slate-500">
                          {res.owner.whatsappMasked}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        res.status === "CONFIRMED"
                          ? "bg-teal-50 text-teal-800"
                          : res.status === "CANCELLED"
                            ? "bg-slate-100 text-slate-500"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {res.status === "CONFIRMED"
                        ? "Confirmada"
                        : res.status === "CANCELLED"
                          ? "Cancelada"
                          : "Pendente"}
                    </span>
                  </div>

                  {res.status !== "CANCELLED" ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setContactTarget({
                            targetType: "RESERVATION",
                            targetId: res.id,
                            title: res.targetTitle,
                            authorFirstName: res.owner.firstName,
                            block: res.owner.block,
                            unit: res.owner.unit,
                            whatsappMasked: res.owner.whatsappMasked,
                          })
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <MessageCircle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Chamar no WhatsApp</span>
                      </button>

                      {res.targetStatus !== "CLOSED" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancelOutgoingReservation(res)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isBusy ? "Cancelando..." : "Cancelar reserva"}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <WhatsAppContactSheet
        target={contactTarget}
        onClose={() => setContactTarget(null)}
      />
    </div>
  );
}
