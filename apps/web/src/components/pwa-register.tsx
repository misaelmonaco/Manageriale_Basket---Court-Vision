"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "pwaInstallDismissed";

export function PwaRegister() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "production") {
      // Development files keep the same name when they change, so a cached copy
      // would hide every edit. Remove a worker installed earlier, too.
      void navigator.serviceWorker
        .getRegistrations()
        .then((items) => Promise.all(items.map((item) => item.unregister())));
    } else if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Ignore registration errors in restricted browser environments.
        });
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    try {
      if (localStorage.getItem(DISMISS_KEY) === "true") return;
    } catch {
      // Ignore blocked storage.
    }

    function handleBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setInstallPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function install() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  }

  function dismiss() {
    setInstallPrompt(null);
    try {
      localStorage.setItem(DISMISS_KEY, "true");
    } catch {
      // Ignore blocked storage.
    }
  }

  if (!installPrompt) return null;

  return (
    <div
      role="region"
      aria-label="Installa Court Vision"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-[10px] border border-border bg-card px-3.5 py-2.5 text-sm text-foreground"
    >
      <img
        src="/icons/icon-192.png"
        alt=""
        className="h-8 w-8 shrink-0 rounded-lg border border-border bg-white object-contain"
      />
      <span className="font-medium">Installa Court Vision</span>
      <Button
        type="button"
        size="sm"
        className="h-8 px-3 text-xs"
        onClick={() => void install()}
      >
        <Download className="mr-1.5 h-3.5 w-3.5" />
        Installa
      </Button>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={dismiss}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
