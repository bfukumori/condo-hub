"use client";

import { Bell, BellOff, BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { SwitchInput } from "@/components/ui/switch-input";
import {
  getCurrentPushSubscription,
  isWebPushSupported,
  subscribeToWebPush,
  unsubscribeFromWebPush,
} from "@/lib/client/push-notifications";
import type { NotificationsListDto } from "@/modules/notifications/schema";

export function NotificationSettingsCard({
  initialNotifyGarageRequests,
  initialNotifyServiceRequests,
}: {
  initialNotifyGarageRequests: boolean;
  initialNotifyServiceRequests: boolean;
}) {
  const [notifyGarageRequests, setNotifyGarageRequests] = useState(
    initialNotifyGarageRequests,
  );
  const [notifyServiceRequests, setNotifyServiceRequests] = useState(
    initialNotifyServiceRequests,
  );
  const [pushConfigured, setPushConfigured] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [prefBusy, setPrefBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setPushSupported(isWebPushSupported());

    void fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: NotificationsListDto | null) => {
        if (!data) return;
        setNotifyGarageRequests(data.notifyGarageRequests);
        setNotifyServiceRequests(data.notifyServiceRequests);
        setPushConfigured(data.pushConfigured);
        setVapidPublicKey(data.vapidPublicKey);
      })
      .catch(() => undefined);

    if (isWebPushSupported()) {
      void getCurrentPushSubscription().then((sub) => {
        setPushSubscribed(Boolean(sub));
      });
    }
  }, []);

  async function handleTogglePreference(
    field: "notifyGarageRequests" | "notifyServiceRequests",
    nextValue: boolean,
  ) {
    setPrefBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    if (field === "notifyGarageRequests") {
      setNotifyGarageRequests(nextValue);
    } else {
      setNotifyServiceRequests(nextValue);
    }

    try {
      const response = await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextValue }),
      });

      if (!response.ok) {
        if (field === "notifyGarageRequests") {
          setNotifyGarageRequests(!nextValue);
        } else {
          setNotifyServiceRequests(!nextValue);
        }
        setErrorMessage("Não foi possível atualizar sua preferência.");
        return;
      }

      if (field === "notifyGarageRequests") {
        setFeedback(
          nextValue
            ? "Você receberá alertas quando vizinhos precisarem de vaga."
            : "Alertas de pedidos de vaga desativados.",
        );
      } else {
        setFeedback(
          nextValue
            ? "Você receberá alertas quando vizinhos solicitarem serviços."
            : "Alertas de solicitações de serviços desativados.",
        );
      }
    } catch {
      if (field === "notifyGarageRequests") {
        setNotifyGarageRequests(!nextValue);
      } else {
        setNotifyServiceRequests(!nextValue);
      }
      setErrorMessage("Erro de conexão ao salvar preferência.");
    } finally {
      setPrefBusy(false);
    }
  }

  async function handleTogglePush() {
    if (!vapidPublicKey && !pushSubscribed) {
      return;
    }
    setPushBusy(true);
    setErrorMessage(null);
    setFeedback(null);

    try {
      if (pushSubscribed) {
        await unsubscribeFromWebPush();
        setPushSubscribed(false);
        setFeedback("Alertas push removidos deste dispositivo.");
      } else if (vapidPublicKey) {
        await subscribeToWebPush(vapidPublicKey);
        setPushSubscribed(true);
        setFeedback("Alertas push ativados neste dispositivo.");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível alterar os alertas push.",
      );
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Bell className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <span>Notificações</span>
      </h2>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <label
            htmlFor="profile-garage-notif-switch"
            className="space-y-0.5 pr-2"
          >
            <span className="block text-xs font-semibold text-slate-900">
              Alertas de empréstimo de vaga
            </span>
            <span className="block text-[11px] text-slate-500">
              Receber aviso quando um vizinho pedir vaga emprestada.
            </span>
          </label>
          <SwitchInput
            id="profile-garage-notif-switch"
            checked={notifyGarageRequests}
            disabled={prefBusy}
            onChange={(checked) => {
              void handleTogglePreference("notifyGarageRequests", checked);
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <label
            htmlFor="profile-service-notif-switch"
            className="space-y-0.5 pr-2"
          >
            <span className="block text-xs font-semibold text-slate-900">
              Alertas de solicitações de serviços
            </span>
            <span className="block text-[11px] text-slate-500">
              Receber aviso quando um vizinho pedir um serviço no condomínio.
            </span>
          </label>
          <SwitchInput
            id="profile-service-notif-switch"
            checked={notifyServiceRequests}
            disabled={prefBusy}
            onChange={(checked) => {
              void handleTogglePreference("notifyServiceRequests", checked);
            }}
          />
        </div>

        {pushSupported && pushConfigured && vapidPublicKey ? (
          <button
            type="button"
            disabled={pushBusy}
            onClick={handleTogglePush}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
              pushSubscribed
                ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100"
            }`}
          >
            {pushSubscribed ? (
              <>
                <BellOff className="h-4 w-4" aria-hidden="true" />
                <span>
                  {pushBusy
                    ? "Desativando..."
                    : "Desativar notificações push neste celular"}
                </span>
              </>
            ) : (
              <>
                <BellRing className="h-4 w-4" aria-hidden="true" />
                <span>
                  {pushBusy
                    ? "Ativando..."
                    : "Ativar notificações push neste celular"}
                </span>
              </>
            )}
          </button>
        ) : null}

        {feedback ? (
          <p role="status" className="text-xs font-medium text-teal-800">
            {feedback}
          </p>
        ) : null}

        {errorMessage ? (
          <p role="alert" className="text-xs font-medium text-rose-700">
            {errorMessage}
          </p>
        ) : null}
      </div>
    </section>
  );
}
