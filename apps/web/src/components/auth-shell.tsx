"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export const authInputBaseClass =
  "h-12 rounded-[8px] border-[#D0D5DD] bg-white pl-10 text-[15px] text-[#161E31] placeholder:text-[#667085] transition focus-visible:border-[#1D4ED8] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:border-input dark:bg-background dark:text-slate-100 dark:placeholder:text-slate-400";

export const authInputNoIconClass =
  "h-12 rounded-[8px] border-[#D0D5DD] bg-white px-3.5 text-[15px] text-[#161E31] placeholder:text-[#667085] transition focus-visible:border-[#1D4ED8] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:border-input dark:bg-background dark:text-slate-100 dark:placeholder:text-slate-400";

export const authInputErrorClass =
  "border-[#B42318] focus-visible:border-[#B42318] focus-visible:ring-[#B42318]/25 dark:border-red-500";

export const authPrimaryButtonClass =
  "h-12 w-full rounded-[8px] bg-[#C9341F] text-[15px] font-semibold text-white transition hover:bg-[#A82917] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/35 disabled:opacity-70";

export const authLinkClass =
  "rounded font-semibold text-[#C9341F] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-[#FF7A66]";

function HeroCourtSvg() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none mx-auto mt-auto block max-h-[52vh] w-full max-w-[780px] shrink-0 text-white"
      viewBox="0 0 800 540"
      preserveAspectRatio="xMidYMax meet"
      fill="none"
    >
      <g className="opacity-[0.16]" stroke="currentColor">
        {/* Baseline & open sidelines (15m wide @ 50u/m) */}
        <path d="M 25 60 V 520 H 775 V 60" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />

        {/* 3-point line (r = 6.75m from rim, corners 0.90m from sidelines) */}
        <path
          d="M 70 520 V 370.5 A 337.5 337.5 0 0 1 730 370.5 V 520"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />

        {/* Paint / key (4.90m x 5.80m) */}
        <rect x="277.5" y="230" width="245" height="290" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />

        {/* FIBA rebound lane hash marks */}
        <path
          d="M 269 432.5 H 277.5 M 522.5 432.5 H 531 M 269 327.5 H 277.5 M 522.5 327.5 H 531 M 269 285 H 277.5 M 522.5 285 H 531"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />
        <rect x="270" y="370" width="7.5" height="20" fill="currentColor" stroke="none" />
        <rect x="522.5" y="370" width="7.5" height="20" fill="currentColor" stroke="none" />

        {/* Free-throw circle (r = 1.80m): solid outside, dashed inside */}
        <path d="M 310 230 A 90 90 0 0 1 490 230" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path
          d="M 310 230 A 90 90 0 0 0 490 230"
          strokeWidth="1.25"
          strokeDasharray="6 6"
          vectorEffect="non-scaling-stroke"
        />

        {/* Restricted area semicircle (r = 1.25m) */}
        <path
          d="M 337.5 460 V 441.25 A 62.5 62.5 0 0 1 462.5 441.25 V 460"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />

        {/* Backboard & support */}
        <line x1="355" y1="460" x2="445" y2="460" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <line x1="400" y1="460" x2="400" y2="452.5" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </g>

      {/* Signature coral rim accent */}
      <circle
        cx="400"
        cy="441.25"
        r="11.25"
        stroke="#EF4B35"
        strokeOpacity="0.65"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

type AuthShellProps = {
  children: React.ReactNode;
  heroTitle?: string;
  heroSubtitle?: string;
  maxWidthClass?: string;
};

export function AuthShell({
  children,
  heroTitle = "Tutta la tua società di basket, in un unico campo.",
  heroSubtitle = "Squadre, atleti, allenamenti e pagamenti, gestiti da un solo posto.",
  maxWidthClass = "max-w-[430px]",
}: AuthShellProps) {
  const [theme, setTheme] = useState<"light" | "dark">("light");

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

  return (
    <main className="grid min-h-[100dvh] w-full grid-cols-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Left Hero Panel (desktop only) */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#0B1120] px-12 pt-10 text-white lg:flex lg:border-r lg:border-white/[0.08] xl:px-16 xl:pt-12">
        <div className="relative z-10">
          <div className="inline-flex items-center rounded-xl border border-white/10 bg-white px-3.5 py-2">
            <img
              src="/logo/logo_court_vision.svg"
              alt="Court Vision"
              className="h-14 w-14 object-contain"
            />
          </div>
        </div>

        <div className="relative z-10 mt-10 max-w-xl pb-4 xl:mt-14">
          <h2 className="max-w-[16ch] text-[40px] font-bold leading-[1.12] tracking-tight text-white [text-wrap:balance] xl:text-[44px]">
            {heroTitle}
          </h2>
          <p className="mt-5 max-w-[45ch] text-[18px] leading-relaxed text-[#C5CADB]">
            {heroSubtitle}
          </p>
        </div>

        <HeroCourtSvg />
      </section>

      {/* Right Auth Column */}
      <section className="relative flex min-h-[100dvh] flex-col items-center justify-between bg-[#F4F5F7] px-4 py-6 dark:bg-[#0B1120] sm:px-8">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Passa al tema chiaro" : "Passa al tema scuro"}
          className="absolute right-6 top-6 z-20 inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#DDE1E7] bg-white text-[#161E31] transition hover:bg-muted focus-visible:border-[#1D4ED8] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:border-border dark:bg-card dark:text-slate-100"
        >
          {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <div className={cn("flex w-full justify-center pt-12 lg:hidden", maxWidthClass)}>
          <img
            src="/logo/logo_court_vision.svg"
            alt="Court Vision"
            className="h-16 w-16 rounded-xl border border-[#DDE1E7] bg-white p-1.5 object-contain"
          />
        </div>

        <div className={cn("my-auto w-full py-8", maxWidthClass)}>
          <div className="rounded-[10px] border border-[#E2E5EA] bg-white p-6 shadow-[0_1px_2px_rgba(11,17,32,0.04)] dark:border-border dark:bg-card sm:p-8">
            {children}
          </div>
        </div>

        <p className="pt-2 text-center text-[13px] text-[#5B6475] dark:text-slate-400">
          Creato da Misael Monaco
        </p>
      </section>
    </main>
  );
}
