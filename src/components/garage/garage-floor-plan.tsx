"use client";

import { MapPin } from "lucide-react";
import Image from "next/image";
import type { MouseEvent } from "react";
import {
  computeNormalizedPinCoordinates,
  type PinCoordinates,
} from "@/lib/client/floor-plan";
import type { GarageListingDto } from "@/modules/garage/schema";

interface SelectModeProps {
  mode: "select";
  imageUrl: string;
  floorName: string;
  selectedPin: PinCoordinates | null;
  onSelectPin: (coords: PinCoordinates) => void;
}

interface ViewModeProps {
  mode: "view";
  imageUrl: string;
  floorName: string;
  listings: GarageListingDto[];
  selectedListingId: string | null;
  onSelectListing: (listing: GarageListingDto) => void;
}

export type GarageFloorPlanProps = SelectModeProps | ViewModeProps;

export function GarageFloorPlan(props: GarageFloorPlanProps) {
  function handleImageClick(event: MouseEvent<HTMLButtonElement>) {
    if (props.mode !== "select") {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const coords = computeNormalizedPinCoordinates({
      clientX: event.clientX,
      clientY: event.clientY,
      rect,
    });
    props.onSelectPin(coords);
  }

  if (props.mode === "select") {
    return (
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={handleImageClick}
          aria-label={`Selecionar posição da vaga na planta ${props.floorName}`}
          className="relative block w-full cursor-crosshair overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-0 text-left"
        >
          <Image
            src={props.imageUrl}
            alt={`Planta do pavimento ${props.floorName}`}
            width={1200}
            height={800}
            unoptimized
            className="block h-auto w-full select-none"
          />

          {props.selectedPin ? (
            <span
              style={{
                left: `${props.selectedPin.pinX * 100}%`,
                top: `${props.selectedPin.pinY * 100}%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-teal-700 text-white shadow-md">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
          ) : null}
        </button>

        <p className="text-[11px] text-slate-500">
          Toque ou clique sobre a planta para posicionar o pino da vaga.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        <Image
          src={props.imageUrl}
          alt={`Planta do pavimento ${props.floorName}`}
          width={1200}
          height={800}
          unoptimized
          className="block h-auto w-full select-none"
        />

        {props.listings.map((listing) => {
          if (listing.pinX === null || listing.pinY === null) {
            return null;
          }
          const isSelected = props.selectedListingId === listing.id;
          const isReserved = listing.status === "RESERVED";

          return (
            <button
              key={listing.id}
              type="button"
              onClick={() => props.onSelectListing(listing)}
              aria-label={`Vaga: ${listing.title}`}
              aria-pressed={isSelected}
              style={{
                left: `${listing.pinX * 100}%`,
                top: `${listing.pinY * 100}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-full transition-transform ${
                isSelected ? "z-20 scale-125" : "z-10 hover:scale-110"
              }`}
            >
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-md ${
                  isSelected
                    ? "bg-slate-900 text-white"
                    : isReserved
                      ? "bg-amber-500 text-white"
                      : "bg-teal-700 text-white"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500">
        Toque em um pino no mapa para visualizar os detalhes da vaga.
      </p>
    </div>
  );
}
