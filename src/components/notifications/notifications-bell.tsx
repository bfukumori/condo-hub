"use client";

import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  HandHelping,
  MapPin,
  MessageCircle,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  WhatsAppContactSheet,
  type WhatsAppContactTarget,
} from "@/components/contacts/whatsapp-contact-sheet";
import { OfferGarageSpotDialog } from "@/components/garage/offer-garage-spot-dialog";
import {
  emitClassifiedsUpdated,
  emitGarageUpdated,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/client/live-events";
import type {
  NotificationItemDto,
  NotificationsListDto,
} from "@/modules/notifications/schema";

export function NotificationsBell() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItemDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [acceptingNotif, setAcceptingNotif] =
    useState<NotificationItemDto | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [contactTarget, setContactTarget] =
    useState<WhatsAppContactTarget | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as NotificationsListDto;
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Ignore transient network errors when polling unread count.
    }
  }, []);

  useEffect(() => {
    void loadNotifications();

    const triggerRefreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    };

    const intervalId = window.setInterval(triggerRefreshIfVisible, 10000);

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (
        typeof event.data === "object" &&
        event.data !== null &&
        "type" in event.data &&
        event.data.type === "CONDOHUB_PUSH_RECEIVED"
      ) {
        void loadNotifications();
      }
    };

    document.addEventListener("visibilitychange", triggerRefreshIfVisible);
    window.addEventListener("focus", triggerRefreshIfVisible);
    window.addEventListener("online", triggerRefreshIfVisible);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, loadNotifications);
    navigator.serviceWorker?.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", triggerRefreshIfVisible);
      window.removeEventListener("focus", triggerRefreshIfVisible);
      window.removeEventListener("online", triggerRefreshIfVisible);
      window.removeEventListener(
        NOTIFICATIONS_UPDATED_EVENT,
        loadNotifications,
      );
      navigator.serviceWorker?.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
    };
  }, [loadNotifications]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    dialog.setAttribute("closedby", "any");

    if (open && !dialog.open) {
      setErrorMessage(null);
      dialog.showModal();
      void loadNotifications();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, loadNotifications]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleClose = () => setOpen(false);
    dialog.addEventListener("close", handleClose);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => dialog.removeEventListener("close", handleClose);
    }

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  async function handleRespond(
    notification: NotificationItemDto,
    action: "ACCEPT" | "DECLINE" | "READ",
    pin?: {
      spotLabel: string;
      mapId: string | null;
      pinX: number | null;
      pinY: number | null;
    },
  ) {
    setBusyId(notification.id);
    setErrorMessage(null);
    if (action === "ACCEPT") {
      setAcceptError(null);
    }

    try {
      const response = await fetch(`/api/notifications/${notification.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(pin
            ? {
                spotLabel: pin.spotLabel,
                mapId: pin.mapId,
                pinX: pin.pinX,
                pinY: pin.pinY,
              }
            : {}),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        notification?: NotificationItemDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.notification) {
        const msg =
          body.error?.message ?? "Não foi possível responder à notificação.";
        if (action === "ACCEPT") {
          setAcceptError(msg);
        } else {
          setErrorMessage(msg);
        }
        return;
      }

      const updated = body.notification;
      setNotifications((prev) =>
        prev.map((item) => {
          if (item.id === updated.id) {
            return updated;
          }
          if (
            action === "ACCEPT" &&
            updated.targetId &&
            item.targetId === updated.targetId &&
            item.target
          ) {
            return {
              ...item,
              target: {
                ...item.target,
                status: "ACCEPTED",
                lenderId: updated.userId,
              },
            };
          }
          return item;
        }),
      );
      if (!notification.readAt) {
        setUnreadCount((count) => Math.max(0, count - 1));
      }
      if (action === "ACCEPT") {
        setAcceptingNotif(null);
        emitGarageUpdated();
      }
    } catch {
      if (action === "ACCEPT") {
        setAcceptError("Erro de conexão ao confirmar empréstimo.");
      } else {
        setErrorMessage("Erro de conexão ao responder.");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewReservation(
    notification: NotificationItemDto,
    action: "CONFIRM" | "CANCEL",
    completeListing = false,
  ) {
    const resTarget = notification.reservationTarget;
    if (!resTarget) {
      return;
    }

    setBusyId(notification.id);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/reservations/${resTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, completeListing }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível atualizar a reserva.",
        );
        return;
      }

      if (!notification.readAt) {
        await handleRespond(notification, "READ");
      }
      await loadNotifications();
      emitClassifiedsUpdated();
    } catch {
      setErrorMessage("Erro de conexão ao atualizar reserva.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
      });
      if (!response.ok) {
        return;
      }
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })),
      );
      setUnreadCount(0);
    } catch {
      // Ignore transient errors.
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          unreadCount > 0
            ? `Notificações (${unreadCount} não lidas)`
            : "Notificações"
        }
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 inline-flex min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="notifications-sheet-title"
        className="mt-auto mb-0 mx-auto w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-0 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h1
              id="notifications-sheet-title"
              className="text-base font-bold text-slate-900"
            >
              Notificações
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
              >
                Marcar lidas
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[75dvh] space-y-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {notifications.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              Nenhuma notificação por enquanto.
            </p>
          ) : (
            <ul className="space-y-3">
              {notifications.map((item) => {
                const isBusy = busyId === item.id;
                const isLoanRequest = item.type === "GARAGE_LOAN_REQUEST";
                const isOpen = item.target?.status === "OPEN";
                const canRespond =
                  isLoanRequest && item.responseStatus === "PENDING" && isOpen;
                const isUserLender =
                  Boolean(item.target?.lenderId) &&
                  item.target?.lenderId === item.userId;

                const isCancelledNotice =
                  item.type === "GARAGE_LOAN_CANCELLED" ||
                  item.type === "CLASSIFIED_RESERVATION_CANCELLED";

                return (
                  <li
                    key={item.id}
                    className={`space-y-2.5 rounded-2xl border p-3.5 ${
                      isCancelledNotice
                        ? "border-amber-300 bg-amber-50/70"
                        : item.readAt
                          ? "border-slate-200 bg-white"
                          : "border-teal-200 bg-teal-50/40"
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="flex items-start gap-1.5 text-xs font-bold text-slate-900">
                        {isCancelledNotice ? (
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span>{item.title}</span>
                      </p>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {item.body}
                      </p>
                    </div>

                    {isLoanRequest ? (
                      canRespond ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setAcceptError(null);
                              setAcceptingNotif(item);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
                          >
                            <HandHelping
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Aceitar empréstimo</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRespond(item, "DECLINE")}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                          >
                            Não posso
                          </button>
                        </div>
                      ) : isUserLender && item.target?.status === "ACCEPTED" ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                            <CheckCircle2
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Você emprestou sua vaga
                              {item.target?.spotLabel
                                ? ` (${item.target.spotLabel})`
                                : ""}
                            </span>
                          </div>
                          {item.target ? (
                            <button
                              type="button"
                              onClick={() => {
                                const target = item.target;
                                if (!target) return;
                                setContactTarget({
                                  targetType: "GARAGE",
                                  targetId: target.id,
                                  title: target.title,
                                  authorFirstName: target.requesterFirstName,
                                  block: target.requesterBlock,
                                  unit: target.requesterUnit,
                                  whatsappMasked:
                                    target.requesterWhatsappMasked,
                                });
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <MessageCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Chamar no WhatsApp</span>
                            </button>
                          ) : null}
                        </div>
                      ) : isUserLender &&
                        item.target?.status === "COMPLETED" ? (
                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-teal-700"
                            aria-hidden="true"
                          />
                          <span>Empréstimo concluído</span>
                        </div>
                      ) : item.responseStatus === "DECLINED" ? (
                        <p className="text-[11px] font-medium text-slate-500">
                          Você optou por não responder a este pedido.
                        </p>
                      ) : item.target?.status === "ACCEPTED" ? (
                        <p className="rounded-xl bg-slate-100 px-3 py-2 text-center text-[11px] font-medium text-slate-600">
                          Outro morador já emprestou uma vaga para este pedido.
                        </p>
                      ) : item.target?.status === "CANCELLED" ? (
                        <p className="rounded-xl bg-slate-100 px-3 py-2 text-center text-[11px] font-medium text-slate-600">
                          Esta solicitação de vaga foi cancelada.
                        </p>
                      ) : (
                        <p className="rounded-xl bg-slate-100 px-3 py-2 text-center text-[11px] font-medium text-slate-600">
                          Este pedido de vaga foi encerrado.
                        </p>
                      )
                    ) : item.type === "SERVICE_REQUEST" ? (
                      <div className="space-y-2">
                        {item.serviceTarget ? (
                          <button
                            type="button"
                            onClick={() => {
                              const target = item.serviceTarget;
                              if (!target) return;
                              if (!item.readAt) {
                                void handleRespond(item, "READ");
                              }
                              setContactTarget({
                                targetType: "SERVICE",
                                targetId: target.id,
                                title: target.title,
                                authorFirstName: target.authorFirstName,
                                block: target.authorBlock,
                                unit: target.authorUnit,
                                whatsappMasked: target.authorWhatsappMasked,
                              });
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Chamar no WhatsApp</span>
                          </button>
                        ) : null}
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href="/services"
                            onClick={() => dialogRef.current?.close()}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2"
                          >
                            <span>Ver em Serviços</span>
                          </Link>
                          {!item.readAt ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespond(item, "READ")}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Lida</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : item.type === "SERVICE_OFFER_CONTACT" ? (
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href="/services"
                          onClick={() => dialogRef.current?.close()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2"
                        >
                          <span>Ver em Serviços</span>
                        </Link>
                        {!item.readAt ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRespond(item, "READ")}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Lida</span>
                          </button>
                        ) : null}
                      </div>
                    ) : item.type === "CLASSIFIED_RESERVATION_CREATED" ? (
                      item.reservationTarget?.status === "CANCELLED" ||
                      !item.reservationTarget ? (
                        <p className="rounded-xl bg-slate-100 px-3 py-2 text-center text-[11px] font-medium text-slate-600">
                          Esta reserva foi cancelada.
                        </p>
                      ) : item.reservationTarget.targetStatus === "CLOSED" ? (
                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-teal-700"
                            aria-hidden="true"
                          />
                          <span>Anúncio concluído</span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              const target = item.reservationTarget;
                              if (!target) return;
                              if (!item.readAt) {
                                void handleRespond(item, "READ");
                              }
                              setContactTarget({
                                targetType: "RESERVATION",
                                targetId: target.id,
                                title: target.targetTitle,
                                authorFirstName: target.requesterFirstName,
                                block: target.requesterBlock,
                                unit: target.requesterUnit,
                                whatsappMasked: target.requesterWhatsappMasked,
                              });
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Chamar no WhatsApp</span>
                          </button>

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleReviewReservation(
                                  item,
                                  "CONFIRM",
                                  true,
                                )
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                            >
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Marcar como entregue</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleReviewReservation(
                                  item,
                                  "CANCEL",
                                  false,
                                )
                              }
                              className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Cancelar reserva</span>
                            </button>
                          </div>
                        </div>
                      )
                    ) : item.type === "CLASSIFIED_RESERVATION_CONFIRMED" ? (
                      <div className="space-y-2">
                        {item.reservationTarget?.status === "CONFIRMED" &&
                        item.reservationTarget.targetStatus !== "CLOSED" ? (
                          <button
                            type="button"
                            onClick={() => {
                              const target = item.reservationTarget;
                              if (!target) return;
                              if (!item.readAt) {
                                void handleRespond(item, "READ");
                              }
                              setContactTarget({
                                targetType: "RESERVATION",
                                targetId: target.id,
                                title: target.targetTitle,
                                authorFirstName: target.ownerFirstName,
                                block: target.ownerBlock,
                                unit: target.ownerUnit,
                                whatsappMasked: target.ownerWhatsappMasked,
                              });
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Chamar no WhatsApp</span>
                          </button>
                        ) : null}
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href="/classifieds"
                            onClick={() => dialogRef.current?.close()}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2"
                          >
                            <span>Ver em Classificados</span>
                          </Link>
                          {!item.readAt ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespond(item, "READ")}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Lida</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : isCancelledNotice ? (
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={
                            item.type === "CLASSIFIED_RESERVATION_CANCELLED"
                              ? "/classifieds"
                              : "/garage"
                          }
                          onClick={() => dialogRef.current?.close()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 underline underline-offset-2"
                        >
                          <span>
                            {item.type === "CLASSIFIED_RESERVATION_CANCELLED"
                              ? "Ver em Classificados"
                              : "Ver na Garagem"}
                          </span>
                        </Link>
                        {!item.readAt ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRespond(item, "READ")}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white/80"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Lida</span>
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {item.target?.spotLabel || item.target?.floorName ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                            <span className="font-semibold">Vaga: </span>
                            <span className="font-bold">
                              {item.target.spotLabel ?? item.target.floorName}
                            </span>
                            {item.target.spotLabel && item.target.floorName ? (
                              <span className="text-emerald-800">
                                {" "}
                                • {item.target.floorName}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        {item.target?.status === "ACCEPTED" &&
                        item.target.lenderId &&
                        item.target.lenderFirstName ? (
                          <button
                            type="button"
                            onClick={() => {
                              const target = item.target;
                              if (!target?.lenderFirstName) return;
                              if (!item.readAt) {
                                void handleRespond(item, "READ");
                              }
                              setContactTarget({
                                targetType: "GARAGE",
                                targetId: target.id,
                                title: target.title,
                                authorFirstName: target.lenderFirstName,
                                block: target.lenderBlock ?? "-",
                                unit: target.lenderUnit ?? "-",
                                whatsappMasked:
                                  target.lenderWhatsappMasked ?? "",
                              });
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Chamar no WhatsApp</span>
                          </button>
                        ) : null}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            {item.target?.mapId && item.targetId ? (
                              <Link
                                href={`/garage?view=map&listingId=${item.targetId}`}
                                onClick={() => dialogRef.current?.close()}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2"
                              >
                                <MapPin
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Ver vaga na planta</span>
                              </Link>
                            ) : null}
                            <Link
                              href="/garage"
                              onClick={() => dialogRef.current?.close()}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2"
                            >
                              <span>Ver na Garagem</span>
                            </Link>
                          </div>
                          {!item.readAt ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespond(item, "READ")}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Lida</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </dialog>

      <OfferGarageSpotDialog
        open={Boolean(acceptingNotif)}
        target={
          acceptingNotif
            ? {
                id: acceptingNotif.targetId ?? acceptingNotif.id,
                title: acceptingNotif.target?.title ?? acceptingNotif.title,
                availabilityText:
                  acceptingNotif.target?.availabilityText ??
                  acceptingNotif.body,
                requesterName:
                  acceptingNotif.target?.requesterFirstName ?? "Morador",
                requesterUnit: acceptingNotif.target
                  ? `${acceptingNotif.target.requesterBlock} • ${acceptingNotif.target.requesterUnit}`
                  : "",
              }
            : null
        }
        submitting={Boolean(busyId)}
        errorMessage={acceptError}
        onClose={() => {
          setAcceptingNotif(null);
          setAcceptError(null);
        }}
        onConfirm={(pin) => {
          if (acceptingNotif) {
            void handleRespond(acceptingNotif, "ACCEPT", pin);
          }
        }}
      />

      <WhatsAppContactSheet
        target={contactTarget}
        onClose={() => setContactTarget(null)}
      />
    </>
  );
}
