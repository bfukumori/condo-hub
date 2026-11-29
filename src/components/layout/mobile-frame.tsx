import type { ReactNode } from "react";

export function MobileFrame({
  children,
  withBottomPadding = false,
}: {
  children: ReactNode;
  withBottomPadding?: boolean;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white shadow-sm">
      <div
        className={
          withBottomPadding
            ? "flex flex-1 flex-col pb-24"
            : "flex flex-1 flex-col"
        }
      >
        {children}
      </div>
    </div>
  );
}
