"use client";

import {
  Car,
  Clock,
  HandHelping,
  LayoutList,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Plus,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import { ToastBanner } from "@/components/ui/toast-banner";
import {
  emitNotificationsUpdated,
  GARAGE_UPDATED_EVENT,
} from "@/lib/client/live-events";
import type { GarageListingDto, GarageMapDto } from "@/modules/garage/schema";
import { CreateGarageListingDialog } from "./create-garage-listing-dialog";
import { GarageFloorPlan } from "./garage-floor-plan";
import {
  OfferGarageSpotDialog,
  type OfferGarageSpotTarget,
} from "./offer-garage-spot-dialog";

type ViewMode = "list" | "map";

const LIVE_POLL_INTERVAL_MS = 8000;

export function GarageBoard({
  currentUserId,
  initialMaps,
  initialListings,
  initialViewMode = "list",
  initialSelectedListingId = null,
}: {
  currentUserId: string;
  initialMaps: GarageMapDto[];
  initialListings: GarageListingDto[];
  initialViewMode?: ViewMode;
  initialSelectedListingId?: string | null;
}) {
  const [listings, setListings] = useState<GarageListingDto[]>(initialListings);
  const initialSelectedListing = initialSelectedListingId
    ? initialListings.find((item) => item.id === initialSelectedListingId)
    : undefined;
  const [viewMode, setViewMode] = useState<ViewMode>(
    initialViewMode === "map" && initialMaps.length > 0 ? "map" : "list",
  );
  const [selectedMapId, setSelectedMapId] = useState<string>(
    initialSelectedListing?.mapId ?? initialMaps[0]?.id ?? "",
  );
  const [selectedPinListingId, setSelectedPinListingId] = useState<
    string | null
  >(initialSelectedListing?.id ?? null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [offerTarget, setOfferTarget] = useState<OfferGarageSpotTarget | null>(
    null,
  );
  const [offerError, setOfferError] = useState<string | null>(null);
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialViewMode === "map" && initialMaps.length > 0) {
      setViewMode("map");
    } else if (initialViewMode === "list") {
      setViewMode("list");
    }
    if (initialSelectedListingId) {
      const target = listings.find((l) => l.id === initialSelectedListingId);
      if (target?.mapId) {
        setSelectedMapId(target.mapId);
      }
      setSelectedPinListingId(initialSelectedListingId);
    }
  }, [initialViewMode, initialSelectedListingId, initialMaps.length, listings]);

  const refreshListings = useCallback(async () => {
    try {
      const response = await fetch("/api/garage-listings", {
        cache: "no-store",
      });
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as {
        listings?: GarageListingDto[];
      };
      if (data.listings) {
        setListings(data.listings);
      }
    } catch {
      // Ignore transient network errors during background sync.
    }
  }, []);

  useEffect(() => {
    const triggerRefreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshListings();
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
        void refreshListings();
      }
    };

    document.addEventListener("visibilitychange", triggerRefreshIfVisible);
    window.addEventListener("focus", triggerRefreshIfVisible);
    window.addEventListener("online", triggerRefreshIfVisible);
    window.addEventListener(GARAGE_UPDATED_EVENT, refreshListings);
    navigator.serviceWorker?.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", triggerRefreshIfVisible);
      window.removeEventListener("focus", triggerRefreshIfVisible);
      window.removeEventListener("online", triggerRefreshIfVisible);
      window.removeEventListener(GARAGE_UPDATED_EVENT, refreshListings);
      navigator.serviceWorker?.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
    };
  }, [refreshListings]);

  const confirmedLoans = listings.filter((item) => item.status === "ACCEPTED");
  const openRequests = listings.filter((item) => item.status === "OPEN");

  const activeMap =
    initialMaps.find((m) => m.id === selectedMapId) ?? initialMaps[0] ?? null;

  const mapListings = confirmedLoans.filter(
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

  async function handleConfirmAccept(
    target: OfferGarageSpotTarget,
    pin: {
      spotLabel: string;
      mapId: string | null;
      pinX: number | null;
      pinY: number | null;
    },
  ) {
    setBusyId(target.id);
    setOfferError(null);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/garage-listings/${target.id}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spotLabel: pin.spotLabel,
          mapId: pin.mapId,
          pinX: pin.pinX,
          pinY: pin.pinY,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        listing?: GarageListingDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.listing) {
        setOfferError(
          body.error?.message ?? "Não foi possível aceitar este pedido.",
        );
        return;
      }

      setOfferTarget(null);
      setFeedback(
        `Você emprestou sua vaga para ${target.requesterName}. Combine os detalhes pelo WhatsApp!`,
      );
      emitNotificationsUpdated();
      await refreshListings();
    } catch {
      setOfferError("Erro de conexão ao aceitar empréstimo.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelLoan(listing: GarageListingDto) {
    setBusyId(listing.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/garage-listings/${listing.id}/cancel`,
        {
          method: "POST",
        },
      );

      const body = (await response.json().catch(() => ({}))) as {
        listing?: GarageListingDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.listing) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível cancelar o empréstimo.",
        );
        return;
      }

      setConfirmCancelId(null);
      if (listing.requesterId === currentUserId) {
        setFeedback(
          listing.status === "OPEN"
            ? `Solicitação "${listing.title}" cancelada.`
            : `Solicitação "${listing.title}" cancelada. ${listing.lender?.firstName ?? "O vizinho"} foi avisado.`,
        );
      } else {
        setFeedback(
          `Empréstimo cancelado. ${listing.requester.firstName} recebeu um aviso e o pedido voltou a ficar em aberto.`,
        );
      }
      emitNotificationsUpdated();
      await refreshListings();
    } catch {
      setErrorMessage("Erro de conexão ao cancelar empréstimo.");
    } finally {
      setBusyId(null);
    }
  }

  function renderMapButton(listing: GarageListingDto) {
    if (
      viewMode !== "list" ||
      !listing.mapId ||
      listing.pinX === null ||
      listing.pinY === null
    ) {
      return null;
    }

    return (
      <button
        type="button"
        onClick={() => {
          if (listing.mapId) {
            setSelectedMapId(listing.mapId);
          }
          setSelectedPinListingId(listing.id);
          setViewMode("map");
        }}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-50"
      >
        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Ver vaga na planta
          {listing.floorName ? ` (${listing.floorName})` : ""}
        </span>
      </button>
    );
  }

  function renderConfirmedCard(listing: GarageListingDto) {
    const isRequester = listing.requesterId === currentUserId;
    const isLender = listing.lenderId === currentUserId;
    const lender = listing.lender;
    const isBusy = busyId === listing.id;
    const isConfirmingCancel = confirmCancelId === listing.id;

    if (!isRequester && !isLender) {
      return null;
    }

    const otherParticipant = isRequester ? lender : listing.requester;

    return (
      <div className="space-y-3 rounded-2xl border border-emerald-300 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            {isRequester ? "Pedido confirmado" : "Você emprestou sua vaga"}
          </span>

          {listing.floorName ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {listing.floorName}
            </span>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-slate-900">
            {listing.title}
          </h2>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-800">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{listing.availabilityText}</span>
          </p>
          {listing.notes ? (
            <p className="text-sm leading-relaxed text-slate-600">
              {listing.notes}
            </p>
          ) : null}
        </div>

        <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
          <div className="rounded-xl border border-emerald-200 bg-white px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
              {isRequester ? "Vaga liberada para você" : "Vaga emprestada"}
            </p>
            <p className="text-sm font-bold text-slate-900">
              {listing.spotLabel ??
                listing.floorName ??
                "Consulte o número da vaga pelo WhatsApp"}
            </p>
            {listing.spotLabel && listing.floorName ? (
              <p className="text-[11px] text-slate-600">{listing.floorName}</p>
            ) : null}
          </div>

          {otherParticipant ? (
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-emerald-950">
                {isRequester
                  ? `Vaga emprestada por ${otherParticipant.firstName} (${otherParticipant.block} • ${otherParticipant.unit})`
                  : `Emprestada para ${otherParticipant.firstName} (${otherParticipant.block} • ${otherParticipant.unit})`}
              </p>
              <p className="text-[11px] text-emerald-800">
                Conclui automaticamente ao fim do horário. Combine os detalhes
                pelo WhatsApp.
              </p>
            </div>
          ) : null}

          {renderMapButton(listing)}

          {otherParticipant ? (
            <button
              type="button"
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Falar com {otherParticipant.firstName} no WhatsApp</span>
            </button>
          ) : null}

          {isConfirmingCancel ? (
            <div className="space-y-2 rounded-xl border border-rose-200 bg-white p-2.5">
              <p className="text-center text-[11px] font-medium text-rose-800">
                {isLender
                  ? `Ao cancelar, ${listing.requester.firstName} será avisado e o pedido voltará a ficar em aberto.`
                  : `Ao cancelar, ${otherParticipant?.firstName ?? "o vizinho"} será avisado e sua solicitação será encerrada.`}
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleCancelLoan(listing)}
                  className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {isBusy ? "Cancelando..." : "Confirmar cancelamento"}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmCancelId(null)}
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
              onClick={() => setConfirmCancelId(listing.id)}
              className="flex w-full items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isRequester ? "Cancelar solicitação" : "Cancelar empréstimo"}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  function renderOpenCard(listing: GarageListingDto) {
    const isRequester = listing.requesterId === currentUserId;
    const isBusy = busyId === listing.id;

    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
            {isRequester ? "Seu pedido" : "Em aberto"}
          </span>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-slate-900">
            {listing.title}
          </h2>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-800">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{listing.availabilityText}</span>
          </p>
          {listing.notes ? (
            <p className="text-sm leading-relaxed text-slate-600">
              {listing.notes}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span>
            Pedido por{" "}
            <strong className="text-slate-900">
              {listing.requester.firstName}
            </strong>{" "}
            ({listing.requester.block} • {listing.requester.unit})
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            {listing.requester.whatsappMasked}
          </span>
        </div>

        {isRequester ? (
          <div className="space-y-2">
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-center text-xs font-medium text-slate-600">
              Aguardando algum vizinho aceitar emprestar uma vaga...
            </p>
            {confirmCancelId === listing.id ? (
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-2.5">
                <p className="text-center text-[11px] font-medium text-rose-800">
                  Deseja cancelar esta solicitação de vaga?
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleCancelLoan(listing)}
                    className="flex-1 rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {isBusy ? "Cancelando..." : "Confirmar cancelamento"}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmCancelId(null)}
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
                onClick={() => setConfirmCancelId(listing.id)}
                className="flex w-full items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancelar solicitação</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setOfferError(null);
                setOfferTarget({
                  id: listing.id,
                  title: listing.title,
                  availabilityText: listing.availabilityText,
                  requesterName: listing.requester.firstName,
                  requesterUnit: `${listing.requester.block} • ${listing.requester.unit}`,
                });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              <HandHelping className="h-4 w-4" aria-hidden="true" />
              <span>Posso emprestar minha vaga</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setContactTarget({
                  targetType: "GARAGE",
                  targetId: listing.id,
                  title: listing.title,
                  authorFirstName: listing.requester.firstName,
                  block: listing.requester.block,
                  unit: listing.requester.unit,
                  whatsappMasked: listing.requester.whatsappMasked,
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tirar dúvida no WhatsApp</span>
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
          <h1 className="text-lg font-bold text-slate-900">
            Empréstimo de Vagas
          </h1>
          <p className="text-xs text-slate-500">
            Solicitações casuais entre vizinhos • Atualização automática
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Pedir vaga</span>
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
              renderConfirmedCard(selectedPinListing)
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                Nenhuma vaga emprestada para você marcada na planta de{" "}
                {activeMap.floorName}.
              </p>
            )}
          </div>
        )
      ) : (
        <div className="space-y-5">
          {confirmedLoans.length > 0 ? (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                Meus empréstimos confirmados ({confirmedLoans.length})
              </h2>
              <ul className="space-y-3">
                {confirmedLoans.map((listing) => (
                  <li key={listing.id}>{renderConfirmedCard(listing)}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="space-y-2.5">
            {confirmedLoans.length > 0 ? (
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Solicitações em aberto ({openRequests.length})
              </h2>
            ) : null}

            {openRequests.length === 0 ? (
              <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
                <Car
                  className="mx-auto h-7 w-7 text-slate-400"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum pedido de vaga em aberto no momento
                </p>
                <p className="text-xs text-slate-500">
                  Precisa de uma vaga emprestada? Toque em &ldquo;Pedir
                  vaga&rdquo; acima.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {openRequests.map((listing) => (
                  <li key={listing.id}>{renderOpenCard(listing)}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <CreateGarageListingDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(created) => {
          setListings((prev) => [created, ...prev]);
          setFeedback(
            `Pedido "${created.title}" publicado! Os vizinhos serão notificados.`,
          );
          emitNotificationsUpdated();
        }}
      />

      <OfferGarageSpotDialog
        open={Boolean(offerTarget)}
        target={offerTarget}
        maps={initialMaps}
        submitting={Boolean(busyId)}
        errorMessage={offerError}
        onClose={() => {
          setOfferTarget(null);
          setOfferError(null);
        }}
        onConfirm={(pin) => {
          if (offerTarget) {
            void handleConfirmAccept(offerTarget, pin);
          }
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
