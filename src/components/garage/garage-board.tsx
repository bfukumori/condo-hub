"use client";

import {
  Car,
  LayoutList,
  Map as MapIcon,
  MessageCircle,
  Plus,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import { ToastBanner } from "@/components/ui/toast-banner";
import type {
  GarageListingType,
  ReservationStatus,
} from "@/generated/prisma/client";
import type { GarageListingDto, GarageMapDto } from "@/modules/garage/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import { CreateGarageListingDialog } from "./create-garage-listing-dialog";
import { GarageFloorPlan } from "./garage-floor-plan";

type TypeFilter = "ALL" | GarageListingType;
type ViewMode = "list" | "map";

const TYPE_LABELS: Record<GarageListingType, string> = {
  MONTHLY: "Mensal",
  DAILY: "Diária",
  LOAN: "Empréstimo",
  REQUEST: "Pedido de Vaga",
};

const FILTER_TABS: Array<{ key: TypeFilter; label: string }> = [
  { key: "ALL", label: "Todas" },
  { key: "MONTHLY", label: "Mensal" },
  { key: "DAILY", label: "Diária" },
  { key: "LOAN", label: "Empréstimo" },
  { key: "REQUEST", label: "Pedidos" },
];

function formatGaragePrice(listing: GarageListingDto): string {
  if (listing.type === "LOAN") {
    return "Gratuito";
  }
  if (!listing.priceCents || listing.priceCents <= 0) {
    return listing.type === "REQUEST" ? "A combinar" : "Grátis";
  }
  const formatted = (listing.priceCents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  if (listing.type === "MONTHLY") return `${formatted}/mês`;
  if (listing.type === "DAILY") return `${formatted}/dia`;
  return formatted;
}

export function GarageBoard({
  currentUserId,
  initialMaps,
  initialListings,
  initialOutgoingReservations,
}: {
  currentUserId: string;
  initialMaps: GarageMapDto[];
  initialListings: GarageListingDto[];
  initialOutgoingReservations: ReservationDetailDto[];
}) {
  const [listings, setListings] = useState<GarageListingDto[]>(initialListings);
  const [myReservationsByTargetId, setMyReservationsByTargetId] = useState<
    Map<string, { id: string; status: ReservationStatus }>
  >(
    () =>
      new Map(
        initialOutgoingReservations
          .filter((r) => r.targetType === "GARAGE" && r.status !== "CANCELLED")
          .map((r) => [r.targetId, { id: r.id, status: r.status }]),
      ),
  );
  const [viewMode, setViewMode] = useState<ViewMode>(
    initialMaps.length > 0 ? "list" : "list",
  );
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [selectedMapId, setSelectedMapId] = useState<string>(
    initialMaps[0]?.id ?? "",
  );
  const [selectedPinListingId, setSelectedPinListingId] = useState<
    string | null
  >(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const filteredListings = listings.filter((item) =>
    typeFilter === "ALL" ? true : item.type === typeFilter,
  );

  const activeMap =
    initialMaps.find((m) => m.id === selectedMapId) ?? initialMaps[0] ?? null;

  const mapListings = filteredListings.filter(
    (item) =>
      activeMap &&
      item.mapId === activeMap.id &&
      item.pinX !== null &&
      item.pinY !== null,
  );

  const selectedPinListing =
    mapListings.find((item) => item.id === selectedPinListingId) ??
    mapListings[0] ??
    null;

  async function handleReserve(listing: GarageListingDto) {
    setReservingId(listing.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "GARAGE",
          targetId: listing.id,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        reservation?: ReservationDetailDto;
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível reservar esta vaga.",
        );
        return;
      }

      setListings((prev) =>
        prev.map((item) =>
          item.id === listing.id ? { ...item, status: "RESERVED" } : item,
        ),
      );
      if (body.reservation) {
        const createdReservation = body.reservation;
        setMyReservationsByTargetId((prev) => {
          const next = new Map(prev);
          next.set(listing.id, {
            id: createdReservation.id,
            status: createdReservation.status,
          });
          return next;
        });
      }
      setFeedback(
        `Interesse registrado em "${listing.title}". Acompanhe em Perfil.`,
      );
    } catch {
      setErrorMessage("Erro de conexão ao registrar reserva.");
    } finally {
      setReservingId(null);
    }
  }

  async function handleCancelReservation(listing: GarageListingDto) {
    const myReservation = myReservationsByTargetId.get(listing.id);
    if (!myReservation) {
      return;
    }

    setCancellingId(listing.id);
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
      setListings((prev) =>
        prev.map((item) =>
          item.id === listing.id ? { ...item, status: nextStatus } : item,
        ),
      );
      setMyReservationsByTargetId((prev) => {
        const next = new Map(prev);
        next.delete(listing.id);
        return next;
      });
      setFeedback(`Reserva de "${listing.title}" cancelada.`);
    } catch {
      setErrorMessage("Erro de conexão ao cancelar reserva.");
    } finally {
      setCancellingId(null);
    }
  }

  function renderListingCard(listing: GarageListingDto) {
    const isOwner = listing.authorId === currentUserId;
    const myReservation = myReservationsByTargetId.get(listing.id);
    const isRequest = listing.type === "REQUEST";

    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              listing.status === "AVAILABLE"
                ? "bg-teal-50 text-teal-800"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {listing.status === "AVAILABLE" ? "Disponível" : "Reservada"}
          </span>

          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
            {TYPE_LABELS[listing.type]}
          </span>

          {listing.floorName ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {listing.floorName}
            </span>
          ) : null}
        </div>

        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              {listing.title}
            </h2>
            <span className="shrink-0 text-sm font-bold text-teal-800">
              {formatGaragePrice(listing)}
            </span>
          </div>
          <p className="text-xs font-medium text-slate-600">
            Disponibilidade: {listing.availabilityText}
          </p>
          {listing.notes ? (
            <p className="text-sm leading-relaxed text-slate-600">
              {listing.notes}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span>
            Por{" "}
            <strong className="text-slate-900">
              {listing.author.firstName}
            </strong>{" "}
            ({listing.author.block} • {listing.author.unit})
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            {listing.author.whatsappMasked}
          </span>
        </div>

        {isOwner ? (
          <p className="text-center text-xs font-medium text-slate-500">
            Seu anúncio • Gerencie em Perfil
          </p>
        ) : isRequest ? (
          <button
            type="button"
            onClick={() =>
              setContactTarget({
                targetType: "GARAGE",
                targetId: listing.id,
                title: listing.title,
                authorFirstName: listing.author.firstName,
                block: listing.author.block,
                unit: listing.author.unit,
                whatsappMasked: listing.author.whatsappMasked,
              })
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Chamar no WhatsApp</span>
          </button>
        ) : (
          <div className="space-y-2">
            {listing.status === "AVAILABLE" ? (
              <button
                type="button"
                disabled={reservingId === listing.id}
                onClick={() => handleReserve(listing)}
                className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
              >
                {reservingId === listing.id
                  ? "Reservando..."
                  : "Tenho interesse / Reservar"}
              </button>
            ) : myReservation ? (
              <div className="space-y-2">
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                  {myReservation.status === "CONFIRMED"
                    ? "Você reservou esta vaga (confirmada pelo anunciante)"
                    : "Você reservou esta vaga (aguardando anunciante)"}
                </div>
                <button
                  type="button"
                  disabled={cancellingId === listing.id}
                  onClick={() => handleCancelReservation(listing)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {cancellingId === listing.id
                      ? "Cancelando..."
                      : "Cancelar reserva"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                Vaga reservada por outro morador
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                setContactTarget({
                  targetType: "GARAGE",
                  targetId: listing.id,
                  title: listing.title,
                  authorFirstName: listing.author.firstName,
                  block: listing.author.block,
                  unit: listing.author.unit,
                  whatsappMasked: listing.author.whatsappMasked,
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chamar no WhatsApp</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Mural de Garagem</h1>
          <p className="text-xs text-slate-500">
            Vagas e pedidos no condomínio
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

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setViewMode("list")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
            viewMode === "list"
              ? "bg-white text-slate-900 shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <LayoutList className="h-4 w-4" aria-hidden="true" />
          <span>Lista</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode("map")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
            viewMode === "map"
              ? "bg-white text-slate-900 shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>Planta</span>
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Filtrar por modalidade"
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={typeFilter === tab.key}
            onClick={() => setTypeFilter(tab.key)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              typeFilter === tab.key
                ? "bg-teal-700 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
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

      {viewMode === "map" ? (
        !activeMap ? (
          <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <MapIcon
              className="mx-auto h-7 w-7 text-slate-400"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-slate-700">
              Nenhuma planta cadastrada ainda
            </p>
            <p className="text-xs text-slate-500">
              A administração pode cadastrar plantas de pavimento no painel
              Admin.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {initialMaps.length > 1 ? (
              <div className="flex gap-1.5 overflow-x-auto">
                {initialMaps.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMapId(m.id);
                      setSelectedPinListingId(null);
                    }}
                    className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      activeMap.id === m.id
                        ? "border-teal-700 bg-teal-50 text-teal-800"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {m.floorName}
                  </button>
                ))}
              </div>
            ) : null}

            <GarageFloorPlan
              mode="view"
              imageUrl={activeMap.imageUrl}
              floorName={activeMap.floorName}
              listings={mapListings}
              selectedListingId={selectedPinListing?.id ?? null}
              onSelectListing={(listing) => setSelectedPinListingId(listing.id)}
            />

            {selectedPinListing ? (
              renderListingCard(selectedPinListing)
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                Nenhuma vaga marcada na planta de {activeMap.floorName}.
              </p>
            )}
          </div>
        )
      ) : filteredListings.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
          <Car className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-700">
            Nenhuma vaga ou pedido encontrado
          </p>
          <p className="text-xs text-slate-500">
            Publique uma oferta ou pedido usando o botão acima.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredListings.map((listing) => (
            <li key={listing.id}>{renderListingCard(listing)}</li>
          ))}
        </ul>
      )}

      <CreateGarageListingDialog
        open={dialogOpen}
        maps={initialMaps}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => {
          setListings((prev) => [created, ...prev]);
          setFeedback(`Anúncio "${created.title}" publicado na Garagem.`);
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
