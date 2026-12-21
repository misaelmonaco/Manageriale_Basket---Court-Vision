"use client";

import { usePathname } from "next/navigation";

const AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/complete-registration",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
]);

export function SiteFooter() {
  const pathname = usePathname();
  if (AUTH_PATHS.has(pathname)) return null;

  return (
    <footer className="border-t border-[#E2E5EA] bg-[#F0F2F6] px-4 py-3 text-muted-foreground dark:border-border dark:bg-[#060a18]">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/logo/logo_court_vision.svg"
            alt="Court Vision logo"
            className="h-7 w-7 shrink-0 rounded object-contain"
          />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
            <span className="font-semibold text-foreground">Court Vision</span>
            <span
              aria-hidden="true"
              className="hidden text-muted-foreground/50 sm:inline"
            >
              •
            </span>
            <span className="truncate text-muted-foreground">
              Gestionale per società di basket
            </span>
          </div>
        </div>
        <p className="shrink-0 text-[12px] text-[#5B6475] dark:text-slate-400">
          Creato da Misael Monaco
        </p>
      </div>
    </footer>
  );
}
