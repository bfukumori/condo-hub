"use client";

import { Building2, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SafeMembership } from "@/shared/security/guards";

export function CondominiumSwitcher({
  activeCondominiumId,
  approvedMemberships,
}: {
  activeCondominiumId: string;
  approvedMemberships: SafeMembership[];
}) {
  const router = useRouter();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (approvedMemberships.length < 2) {
    return null;
  }

  async function handleSwitch(condominiumId: string) {
    if (condominiumId === activeCondominiumId) {
      return;
    }

    setSwitchingId(condominiumId);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/memberships/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ condominiumId }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setErrorMessage(
          body.error?.message ?? "Não foi possível trocar de condomínio.",
        );
        return;
      }

      router.refresh();
    } catch {
      setErrorMessage("Erro de conexão ao trocar de condomínio.");
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Building2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Trocar condomínio ativo
        </h2>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <ul className="space-y-2">
        {approvedMemberships.map((m) => {
          const isActive = m.condominiumId === activeCondominiumId;
          const isBusy = switchingId === m.condominiumId;
          return (
            <li key={m.id}>
              <button
                type="button"
                disabled={isActive || isBusy}
                onClick={() => handleSwitch(m.condominiumId)}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                  isActive
                    ? "border-teal-700 bg-teal-50 text-teal-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                } disabled:opacity-75`}
              >
                <div>
                  <p className="font-bold">{m.condominiumName}</p>
                  <p className="text-[11px] opacity-80">
                    {m.block} • {m.unit}
                  </p>
                </div>
                {isActive ? (
                  <Check className="h-4 w-4 text-teal-700" aria-hidden="true" />
                ) : (
                  <span className="font-semibold text-teal-700">
                    {isBusy ? "Trocando..." : "Selecionar"}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
