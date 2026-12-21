"use client";

import type { Role } from "@basket/contracts";
import { LogOut, Menu, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { apiFetch, clientAuth, logout } from "@/lib/api";
import { accessToken, clearSession, readToken, refreshTokenValue } from "@/lib/session";
import { cn } from "@/lib/utils";
import { navForRole } from "@/lib/navigation";

type BrandingSettings = {
  logoUrl?: string;
  primaryRgb?: string;
  accentRgb?: string;
};

type OrganizationBranding = {
  id: string;
  name: string;
  settings?: { branding?: BrandingSettings };
};

const defaultTheme = {
  primary: "7 73% 45%",
  accent: "218 16% 90%",
};

function roleLabel(role: Role) {
  const labels: Record<Role, string> = {
    SUPER_ADMIN: "Super admin",
    DIRECTOR: "Dirigente",
    COACH: "Allenatore",
    PLAYER: "Giocatore",
    PARENT: "Genitore",
  };
  return labels[role];
}

function rgbToHsl(value?: string) {
  if (!value) return undefined;
  const parts = value.match(/\d+/g)?.map(Number).slice(0, 3);
  if (!parts || parts.length !== 3 || parts.some((part) => part < 0 || part > 255)) return undefined;

  const [r, g, b] = parts.map((part) => part / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const delta = max - min;
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === r) h = (g - b) / delta + (g < b ? 6 : 0);
    if (max === g) h = (b - r) / delta + 2;
    if (max === b) h = (r - g) / delta + 4;
    h /= 6;
  }

  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function applyBranding(settings?: BrandingSettings) {
  const root = document.documentElement;
  const primary = rgbToHsl(settings?.primaryRgb);
  const accent = rgbToHsl(settings?.accentRgb);
  root.style.setProperty("--primary", primary ?? defaultTheme.primary);
  root.style.setProperty("--ring", primary ?? defaultTheme.primary);
  root.style.setProperty("--accent", accent ?? defaultTheme.accent);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  const [userLabel, setUserLabel] = useState("Accesso effettuato");
  const [organizationName, setOrganizationName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [loggingOut, setLoggingOut] = useState(false);
  const items = useMemo(() => navForRole(role ?? "DIRECTOR"), [role]);

  useEffect(() => {
    const token = accessToken();
    const storedRole = readToken("role") as Role | null;

    if (!token || !storedRole) {
      router.replace("/login");
      return;
    }

    setRole(storedRole);
    const firstName = readToken("firstName");
    const lastName = readToken("lastName");
    const email = readToken("email");
    setUserLabel([firstName, lastName].filter(Boolean).join(" ") || email || storedRole.replace("_", " "));
  }, [router]);

  useEffect(() => {
    try {
      const storedTheme = localStorage.getItem("theme") === "dark" ? "dark" : "light";
      setTheme(storedTheme);
      document.documentElement.classList.toggle("dark", storedTheme === "dark");
    } catch {
      // Ignore blocked storage in restricted browser modes.
    }
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try {
      localStorage.setItem("theme", nextTheme);
    } catch {
      // Keep the visual switch working even if persistence is blocked.
    }
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
  }

  useEffect(() => {
    async function loadBranding() {
      if (!role) return;
      const organizationId =
        role === "SUPER_ADMIN"
          ? readToken("selectedOrganizationId") || readToken("organizationId")
          : readToken("organizationId");
      if (!organizationId) return;

      try {
        const organization = await apiFetch<OrganizationBranding>(`/organizations/${organizationId}/branding`, clientAuth());
        const branding = organization.settings?.branding;
        setOrganizationName(organization.name);
        setLogoUrl(branding?.logoUrl ?? "");
        applyBranding(branding);
      } catch {
        setOrganizationName("");
        setLogoUrl("");
        applyBranding();
      }
    }

    void loadBranding();
    window.addEventListener("branding-updated", loadBranding);
    return () => window.removeEventListener("branding-updated", loadBranding);
  }, [role]);

  async function handleLogout() {
    const token = accessToken();
    const refreshToken = refreshTokenValue();
    setLoggingOut(true);

    try {
      if (token && refreshToken) await logout(refreshToken, token);
    } catch {
      // Local sign-out should still complete if the server token was already invalid.
    } finally {
      clearSession();
      router.replace("/login");
      router.refresh();
    }
  }

  if (!role) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Caricamento...</main>;
  }

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[260px_1fr]">
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-[#0B1120]/50 lg:hidden"
          aria-label="Chiudi navigazione"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[min(18rem,82vw)] flex-col border-r border-white/[0.08] bg-[#0B1120] p-4 text-white transition lg:static lg:w-auto",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="mb-6 flex items-center gap-3 border-b border-white/[0.08] pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white p-1.5">
            <img
              src={logoUrl || "/logo/logo_court_vision.svg"}
              alt={organizationName || "Court Vision"}
              className="h-7 w-7 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-white">
              {organizationName || "Court Vision"}
            </p>
            <p className="truncate text-[11px] text-slate-400">Gestionale</p>
          </div>
        </div>
        <nav className="space-y-0.5 overflow-y-auto">
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex h-10 items-center gap-3 rounded-[8px] px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/40",
                  active
                    ? "bg-white/[0.10] text-white"
                    : "text-slate-300/80 hover:bg-white/[0.06] hover:text-white",
                )}
                onClick={() => setOpen(false)}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r bg-primary"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col bg-background">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4 text-foreground lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="text-foreground hover:bg-muted lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Apri navigazione"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-foreground">{userLabel}</p>
              <span className="inline-flex items-center rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {roleLabel(role)}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-border bg-card text-foreground transition hover:bg-muted focus-visible:border-[#1D4ED8] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Passa al tema chiaro" : "Passa al tema scuro"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Button
              variant="outline"
              size="sm"
              className="h-10 rounded-[8px] px-3"
              onClick={handleLogout}
              disabled={loggingOut}
              aria-label="Esci"
            >
              <LogOut className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">{loggingOut ? "Uscita..." : "Esci"}</span>
            </Button>
          </div>
        </header>
        <main className="flex-1 bg-background p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
