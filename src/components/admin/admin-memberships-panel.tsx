"use client";

import { Check, Copy, Shield, UserCheck, UserX, X } from "lucide-react";
import { useState } from "react";
import type { MembershipDetailDto } from "@/modules/memberships/schema";

type FilterStatus = "PENDING" | "APPROVED" | "REJECTED";

const STATUS_LABELS: Record<FilterStatus, string> = {
  PENDING: "Pendentes",
  APPROVED: "Aprovados",
  REJECTED: "Recusados",
};

export function AdminMembershipsPanel({
  condominiumName,
  condominiumSlug,
  currentMembershipId,
  initialMemberships,
}: {
  condominiumName: string;
  condominiumSlug: string;
  currentMembershipId: string;
  initialMemberships: MembershipDetailDto[];
}) {
  const [memberships, setMemberships] =
    useState<MembershipDetailDto[]>(initialMemberships);
  const [activeTab, setActiveTab] = useState<FilterStatus>("PENDING");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const filtered = memberships.filter((item) => item.status === activeTab);

  async function handleReview(
    membershipId: string,
    action: "APPROVE" | "REJECT",
  ) {
    setBusyId(membershipId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/admin/memberships/${membershipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setErrorMessage(
          err.error?.message ?? "Não foi possível atualizar a solicitação.",
        );
        return;
      }

      const data = (await response.json()) as {
        membership: MembershipDetailDto;
      };
      setMemberships((prev) =>
        prev.map((m) => (m.id === data.membership.id ? data.membership : m)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao atualizar morador.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyInvite() {
    const inviteUrl = `${window.location.origin}/join/${condominiumSlug}`;
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              Administração
            </p>
            <h1 className="text-lg font-bold text-slate-900">
              {condominiumName}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              Aprove moradores somente após confirmar bloco, unidade e nome.
            </p>
          </div>
          <Shield
            className="h-5 w-5 shrink-0 text-teal-700"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={handleCopyInvite}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
        >
          {copiedInvite ? (
            <>
              <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span>Link de convite copiado!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copiar link /join/{condominiumSlug}</span>
            </>
          )}
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Filtrar solicitações"
        className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
      >
        {(["PENDING", "APPROVED", "REJECTED"] as const).map((status) => {
          const count = memberships.filter((m) => m.status === status).length;
          const active = activeTab === status;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(status)}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                active
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {STATUS_LABELS[status]} ({count})
            </button>
          );
        })}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            Nenhum registro em {STATUS_LABELS[activeTab].toLowerCase()}.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((item) => {
            const isSelf = item.id === currentMembershipId;
            const isBusy = busyId === item.id;
            return (
              <li
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.user.fullName}
                    </p>
                    <p className="text-xs text-slate-500">{item.user.email}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {item.role === "ADMIN" ? "Admin" : "Morador"}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700">
                  <div>
                    <span className="text-slate-500">Unidade: </span>
                    <span className="font-semibold">
                      {item.block} • {item.unit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">WhatsApp: </span>
                    <span className="font-mono font-semibold">
                      {item.user.whatsappMasked || "Não informado"}
                    </span>
                  </div>
                </div>

                {!isSelf ? (
                  <div className="mt-3 flex gap-2">
                    {item.status !== "APPROVED" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(item.id, "APPROVE")}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                      >
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                        <span>{isBusy ? "Salvando..." : "Aprovar"}</span>
                      </button>
                    ) : null}

                    {item.status !== "REJECTED" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(item.id, "REJECT")}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                      >
                        {item.status === "PENDING" ? (
                          <UserX className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <X className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{isBusy ? "Salvando..." : "Recusar"}</span>
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2.5 text-[11px] font-medium text-slate-400">
                    Sua própria conta de administração.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
