"use client";

import { useEffect } from "react";

export function SwitchInput({
  id,
  checked,
  disabled = false,
  onChange,
  "aria-label": ariaLabel,
}: {
  id?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  "aria-label"?: string;
}) {
  useEffect(() => {
    if (!("switch" in HTMLInputElement.prototype)) {
      void import("input-switch-polyfill");
    }
  }, []);

  return (
    <input
      id={id}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.checked)}
      {...({ switch: "" } as Record<string, string>)}
      className="h-5 w-9 shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}
