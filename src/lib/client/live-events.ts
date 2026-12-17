export const GARAGE_UPDATED_EVENT = "condohub:garage-updated";
export const CLASSIFIEDS_UPDATED_EVENT = "condohub:classifieds-updated";
export const SERVICES_UPDATED_EVENT = "condohub:services-updated";
export const NOTIFICATIONS_UPDATED_EVENT = "condohub:notifications-updated";

export function emitGarageUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GARAGE_UPDATED_EVENT));
  }
}

export function emitClassifiedsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CLASSIFIEDS_UPDATED_EVENT));
  }
}

export function emitServicesUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SERVICES_UPDATED_EVENT));
  }
}

export function emitNotificationsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}
