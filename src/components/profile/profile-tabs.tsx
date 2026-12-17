"use client";

import {
  Building2,
  ClipboardList,
  Settings,
  Shield,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { CondominiumSwitcher } from "@/components/profile/condominium-switcher";
import {
  type ActivityFilter,
  MyListingsSection,
} from "@/components/profile/my-listings-section";
import { NotificationSettingsCard } from "@/components/profile/notification-settings-card";
import { WhatsappSettingsCard } from "@/components/profile/whatsapp-settings-card";
import { PwaInstallCard } from "@/components/pwa/pwa-install-card";
import type { ClassifiedItemDto } from "@/modules/classifieds/schema";
import type { GarageListingDto } from "@/modules/garage/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import type { ServicePostDto } from "@/modules/services/schema";
import type { SafeMembership } from "@/shared/security/guards";

export type ProfileTabKey = "profile" | "activity" | "settings";

const TABS: Array<{
  key: ProfileTabKey;
  id: string;
  label: string;
  icon: typeof UserRound;
}> = [
  {
    key: "profile",
    id: "profile-tab-profile",
    label: "Perfil",
    icon: UserRound,
  },
  {
    key: "activity",
    id: "profile-tab-activity",
    label: "Atividades",
    icon: ClipboardList,
  },
  {
    key: "settings",
    id: "profile-tab-settings",
    label: "Configurações",
    icon: Settings,
  },
];

export function ProfileTabs({
  initialTab,
  user,
  membership,
  isSuperAdmin,
  approvedMemberships,
  initialClassifieds,
  initialGarageListings,
  initialServicePosts,
  initialIncomingReservations,
  initialOutgoingReservations,
}: {
  initialTab: ProfileTabKey;
  user: {
    id: string;
    fullName: string;
    email: string;
    whatsappMasked: string;
  };
  membership: {
    condominiumId: string;
    condominiumName: string;
    block: string;
    unit: string;
    role: "RESIDENT" | "ADMIN";
    notifyGarageRequests: boolean;
    notifyServiceRequests: boolean;
  };
  isSuperAdmin: boolean;
  approvedMemberships: SafeMembership[];
  initialClassifieds: ClassifiedItemDto[];
  initialGarageListings: GarageListingDto[];
  initialServicePosts: ServicePostDto[];
  initialIncomingReservations: ReservationDetailDto[];
  initialOutgoingReservations: ReservationDetailDto[];
}) {
  const [activeTab, setActiveTab] = useState<ProfileTabKey>(initialTab);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [filterSignal, setFilterSignal] = useState(0);

  const tabRefs = useRef<Record<ProfileTabKey, HTMLButtonElement | null>>({
    profile: null,
    activity: null,
    settings: null,
  });
  const panelRefs = useRef<Record<ProfileTabKey, HTMLDivElement | null>>({
    profile: null,
    activity: null,
    settings: null,
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (window.location.hash === "#whatsapp") {
      setActiveTab("settings");
      requestAnimationFrame(() => {
        document.getElementById("whatsapp")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    }

    const cleanups: Array<() => void> = [];
    for (const tab of TABS) {
      const panel = panelRefs.current[tab.key];
      if (!panel) continue;
      const handleBeforeMatch = () => {
        setActiveTab(tab.key);
      };
      panel.addEventListener("beforematch", handleBeforeMatch);
      cleanups.push(() =>
        panel.removeEventListener("beforematch", handleBeforeMatch),
      );
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, []);

  function selectTab(next: ProfileTabKey, options?: { focusTab?: boolean }) {
    setActiveTab(next);
    if (options?.focusTab) {
      tabRefs.current[next]?.focus();
    }
    tabRefs.current[next]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }

  function openActivity(filter: ActivityFilter) {
    setActivityFilter(filter);
    setFilterSignal((s) => s + 1);
    selectTab("activity");
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (nextTab) {
      selectTab(nextTab.key, { focusTab: true });
    }
  }

  const activeGarageCount = initialGarageListings.filter(
    (item) => item.status === "OPEN" || item.status === "ACCEPTED",
  ).length;
  const pendingReservationsCount = initialIncomingReservations.filter(
    (item) => item.status !== "CANCELLED",
  ).length;
  const activeListingsCount =
    initialClassifieds.filter((item) => item.status !== "CLOSED").length +
    initialServicePosts.filter((item) => item.status === "ACTIVE").length;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white">
            <UserRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-slate-900">
              {user.fullName}
            </h1>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-teal-800">
              {membership.condominiumName} • {membership.block}{" "}
              {membership.unit}
            </p>
          </div>
        </div>

        {!user.whatsappMasked ? (
          <button
            type="button"
            onClick={() => selectTab("settings")}
            className="shrink-0 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
          >
            Cadastrar WhatsApp
          </button>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label="Seções do perfil"
        className="flex overflow-x-auto border-b border-slate-200"
      >
        {TABS.map((tab, index) => {
          const isSelected = activeTab === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              id={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectTab(tab.key)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                isSelected
                  ? "text-teal-800"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div
        ref={(el) => {
          panelRefs.current.profile = el;
        }}
        role="tabpanel"
        aria-labelledby="profile-tab-profile"
        tabIndex={activeTab === "profile" ? 0 : undefined}
        hidden={
          activeTab !== "profile"
            ? ("until-found" as unknown as boolean)
            : undefined
        }
      >
        <div className="space-y-4 pt-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Building2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <span>Dados do vínculo</span>
            </h2>

            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Condomínio</dt>
                <dd className="font-semibold text-slate-900">
                  {membership.condominiumName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Unidade</dt>
                <dd className="font-semibold text-slate-900">
                  {membership.block} • {membership.unit}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Papel</dt>
                <dd className="font-semibold text-slate-900">
                  {membership.role === "ADMIN" ? "Administração" : "Morador"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">WhatsApp</dt>
                <dd className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900">
                    {user.whatsappMasked || "Não informado"}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectTab("settings")}
                    className="text-xs font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
                  >
                    Alterar
                  </button>
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <ClipboardList
                  className="h-4 w-4 text-teal-700"
                  aria-hidden="true"
                />
                <span>Resumo das suas atividades</span>
              </h2>
              <button
                type="button"
                onClick={() => openActivity("all")}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900"
              >
                Ver tudo
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => openActivity("garage")}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:bg-teal-50/60"
              >
                <p className="text-lg font-bold text-slate-900">
                  {activeGarageCount}
                </p>
                <p className="text-[11px] font-medium text-slate-600">
                  Vagas ativas
                </p>
              </button>

              <button
                type="button"
                onClick={() => openActivity("reservations")}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:bg-teal-50/60"
              >
                <p className="text-lg font-bold text-slate-900">
                  {pendingReservationsCount}
                </p>
                <p className="text-[11px] font-medium text-slate-600">
                  Reservas
                </p>
              </button>

              <button
                type="button"
                onClick={() => openActivity("classifieds")}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:bg-teal-50/60"
              >
                <p className="text-lg font-bold text-slate-900">
                  {activeListingsCount}
                </p>
                <p className="text-[11px] font-medium text-slate-600">
                  Publicações
                </p>
              </button>
            </div>
          </div>

          {membership.role === "ADMIN" ? (
            <Link
              href="/admin"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Abrir painel de aprovações</span>
            </Link>
          ) : null}

          {isSuperAdmin ? (
            <Link
              href="/super-admin"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 transition-colors hover:bg-teal-100"
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Painel Super-Admin (Condomínios)</span>
            </Link>
          ) : null}

          <LogoutButton className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50" />
        </div>
      </div>

      <div
        ref={(el) => {
          panelRefs.current.activity = el;
        }}
        role="tabpanel"
        aria-labelledby="profile-tab-activity"
        tabIndex={activeTab === "activity" ? 0 : undefined}
        hidden={
          activeTab !== "activity"
            ? ("until-found" as unknown as boolean)
            : undefined
        }
      >
        <div className="pt-4">
          <MyListingsSection
            currentUserId={user.id}
            initialClassifieds={initialClassifieds}
            initialGarageListings={initialGarageListings}
            initialServicePosts={initialServicePosts}
            initialIncomingReservations={initialIncomingReservations}
            initialOutgoingReservations={initialOutgoingReservations}
            initialFilter={activityFilter}
            filterSignal={filterSignal}
          />
        </div>
      </div>

      <div
        ref={(el) => {
          panelRefs.current.settings = el;
        }}
        role="tabpanel"
        aria-labelledby="profile-tab-settings"
        tabIndex={activeTab === "settings" ? 0 : undefined}
        hidden={
          activeTab !== "settings"
            ? ("until-found" as unknown as boolean)
            : undefined
        }
      >
        <div className="space-y-4 pt-4">
          <WhatsappSettingsCard initialWhatsappMasked={user.whatsappMasked} />

          <NotificationSettingsCard
            initialNotifyGarageRequests={membership.notifyGarageRequests}
            initialNotifyServiceRequests={membership.notifyServiceRequests}
          />

          <CondominiumSwitcher
            activeCondominiumId={membership.condominiumId}
            approvedMemberships={approvedMemberships}
          />

          <PwaInstallCard />
        </div>
      </div>
    </div>
  );
}
