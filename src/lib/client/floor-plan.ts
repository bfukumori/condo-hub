export interface PinCoordinates {
  pinX: number;
  pinY: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Computes normalized (0..1) coordinates relative to an image's bounding box.
 */
export function computeNormalizedPinCoordinates(params: {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
}): PinCoordinates {
  const { clientX, clientY, rect } = params;
  if (rect.width <= 0 || rect.height <= 0) {
    throw new Error("Dimensões da planta inválidas.");
  }

  const rawX = (clientX - rect.left) / rect.width;
  const rawY = (clientY - rect.top) / rect.height;

  return {
    pinX: round4(clamp01(rawX)),
    pinY: round4(clamp01(rawY)),
  };
}
