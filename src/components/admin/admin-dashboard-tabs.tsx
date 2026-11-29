"use client";

import { Map as MapIcon, Users } from "lucide-react";
import { useState } from "react";
import type { GarageMapDto } from "@/modules/garage/schema";
import type { MembershipDetailDto } from "@/modules/memberships/schema";
import { AdminGarageMapsPanel } from "./admin-garage-maps-panel";
import { AdminMembershipsPanel } from "./admin-memberships-panel";

export function AdminDashboardTabs({
  condominiumName,
  condominiumSlug,
  currentMembershipId,
  initialMemberships,
  initialGarageMaps,
}: {
  condominiumName: string;
  condominiumSlug: string;
  currentMembershipId: string;
  initialMemberships: MembershipDetailDto[];
  initialGarageMaps: GarageMapDto[];
}) {
  const [section, setSection] = useState<"memberships" | "garage-maps">(
    "memberships",
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setSection("memberships")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
            section === "memberships"
              ? "bg-white text-slate-900 shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Moradores</span>
        </button>
        <button
          type="button"
          onClick={() => setSection("garage-maps")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
            section === "garage-maps"
              ? "bg-white text-slate-900 shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>Plantas de Garagem</span>
        </button>
      </div>

      {section === "memberships" ? (
        <AdminMembershipsPanel
          condominiumName={condominiumName}
          condominiumSlug={condominiumSlug}
          currentMembershipId={currentMembershipId}
          initialMemberships={initialMemberships}
        />
      ) : (
        <AdminGarageMapsPanel initialMaps={initialGarageMaps} />
      )}
    </div>
  );
}
