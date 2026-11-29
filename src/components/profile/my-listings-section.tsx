"use client";

import { Check, CheckCircle2, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import type {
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

export function MyListingsSection({
  initialClassifieds,
  initialGarageListings,
  initialServicePosts,
  initialIncomingReservations,
  initialOutgoingReservations,
}: {
  initialClassifieds: ClassifiedItemDto[];
  initialGarageListings: GarageListingDto[];
  initialServicePosts: ServicePostDto[];
  initialIncomingReservations: ReservationDetailDto[];
  initialOutgoingReservations: ReservationDetailDto[];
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
  const [outgoing] = useState<ReservationDetailDto[]>(
    initialOutgoingReservations,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

      if (updated.targetType === "CLASSIFIED") {
        setMyClassifieds((prev) =>
          prev.map((item) =>
            item.id === updated.targetId
              ? { ...item, status: updated.targetStatus }
              : item,
          ),
        );
      } else {
        setMyGarageListings((prev) =>
          prev.map((item) =>
            item.id === updated.targetId
              ? { ...item, status: updated.targetStatus }
              : item,
          ),
        );
      }
    } catch {
      setErrorMessage("Erro de conexão ao atualizar reserva.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleGarageStatusChange(
    listingId: string,
    status: ListingStatus,
  ) {
    setBusyId(listingId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/garage-listings/${listingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        listing?: GarageListingDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.listing) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível atualizar o status da vaga.",
        );
        return;
      }

      const updated = body.listing;
      setMyGarageListings((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao atualizar vaga.");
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

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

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
                        {res.targetType === "GARAGE"
                          ? "Garagem"
                          : "Classificados"}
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
                      {res.status === "CONFIRMED" ? "Confirmada" : "Aguardando"}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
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

      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Minhas Vagas de Garagem ({myGarageListings.length})
        </h2>

        {myGarageListings.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
            Você ainda não publicou vagas ou pedidos na Garagem.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {myGarageListings.map((listing) => {
              const isBusy = busyId === listing.id;
              return (
                <li
                  key={listing.id}
                  className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {listing.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {listing.floorName ? `${listing.floorName} • ` : ""}
                        {listing.availabilityText}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {STATUS_LABELS[listing.status]}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(["AVAILABLE", "RESERVED", "CLOSED"] as const).map(
                      (statusOption) => (
                        <button
                          key={statusOption}
                          type="button"
                          disabled={isBusy || listing.status === statusOption}
                          onClick={() =>
                            handleGarageStatusChange(listing.id, statusOption)
                          }
                          className={`rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                            listing.status === statusOption
                              ? "border-teal-700 bg-teal-50 text-teal-800"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          } disabled:opacity-60`}
                        >
                          {STATUS_LABELS[statusOption]}
                        </button>
                      ),
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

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
                    <div className="flex gap-1">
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

                  {item.status !== "CLOSED" ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRenew(item.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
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
                        {post.direction === "OFFER" ? "Oferta" : "Solicitação"}
                      </p>
                    </div>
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

      {outgoing.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Minhas Reservas ({outgoing.length})
          </h2>
          <ul className="space-y-2">
            {outgoing.map((res) => (
              <li
                key={res.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs"
              >
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                    {res.targetType === "GARAGE" ? "Garagem" : "Classificados"}
                  </span>
                  <p className="font-bold text-slate-900">{res.targetTitle}</p>
                  <p className="text-slate-500">
                    Anunciante: {res.owner.firstName} ({res.owner.block} •{" "}
                    {res.owner.unit})
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  {res.status === "CONFIRMED"
                    ? "Confirmada"
                    : res.status === "CANCELLED"
                      ? "Cancelada"
                      : "Pendente"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
