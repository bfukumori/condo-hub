"use client";

import { MapPin, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import Image from "next/image";
import { type MouseEvent, useState } from "react";
import {
  computeNormalizedPinCoordinates,
  type PinCoordinates,
} from "@/lib/client/floor-plan";
import type { GarageListingDto } from "@/modules/garage/schema";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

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
  const [zoom, setZoom] = useState(MIN_ZOOM);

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

  const zoomToolbar = (
    <div className="flex items-center justify-between gap-2">
      <p className="text-[11px] text-slate-500">
        {props.mode === "select"
          ? "Toque na planta para marcar sua vaga"
          : "Toque no pino para ver a vaga emprestada"}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Diminuir zoom"
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(MIN_ZOOM)}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Resetar zoom"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <span>{Math.round(zoom * 100)}%</span>
          {zoom > MIN_ZOOM ? (
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Aumentar zoom"
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  if (props.mode === "select") {
    return (
      <div className="space-y-1.5">
        {zoomToolbar}

        <div
          className={`w-full overflow-auto rounded-2xl border border-slate-200 bg-slate-100 ${
            zoom > MIN_ZOOM ? "max-h-[60vh]" : ""
          }`}
        >
          <button
            type="button"
            onClick={handleImageClick}
            aria-label={`Selecionar posição da vaga na planta ${props.floorName}`}
            style={{ width: `${zoom * 100}%` }}
            className="relative block cursor-crosshair p-0 text-left"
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
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {zoomToolbar}

      <div
        className={`w-full overflow-auto rounded-2xl border border-slate-200 bg-slate-100 ${
          zoom > MIN_ZOOM ? "max-h-[60vh]" : ""
        }`}
      >
        <div style={{ width: `${zoom * 100}%` }} className="relative">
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
            const isAccepted = listing.status === "ACCEPTED";

            return (
              <button
                key={listing.id}
                type="button"
                onClick={() => props.onSelectListing(listing)}
                aria-label={
                  listing.spotLabel
                    ? `Empréstimo: ${listing.title} (${listing.spotLabel})`
                    : `Empréstimo: ${listing.title}`
                }
                aria-pressed={isSelected}
                style={{
                  left: `${listing.pinX * 100}%`,
                  top: `${listing.pinY * 100}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-full transition-transform ${
                  isSelected ? "z-20 scale-125" : "z-10 hover:scale-110"
                }`}
              >
                {isSelected && listing.spotLabel ? (
                  <span className="mb-1 block -translate-x-1/2 left-1/2 relative whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
                    {listing.spotLabel}
                  </span>
                ) : null}
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-md ${
                    isSelected
                      ? "bg-slate-900 text-white"
                      : isAccepted
                        ? "bg-emerald-600 text-white"
                        : "bg-teal-700 text-white"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
