export const GARAGE_UPDATED_EVENT = "condohub:garage-updated";
export const NOTIFICATIONS_UPDATED_EVENT = "condohub:notifications-updated";

export function emitGarageUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GARAGE_UPDATED_EVENT));
  }
}

export function emitNotificationsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}
