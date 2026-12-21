"use client";

import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  AuthShell,
  authInputBaseClass,
  authPrimaryButtonClass,
} from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resetPassword } from "@/lib/api";
import { cn } from "@/lib/utils";

function ResetPasswordContent() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("Le due password non coincidono.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await resetPassword(token, password);
      setDone(true);
      setTimeout(() => router.push("/login"), 3000);
    } catch {
      setError("Il link non è valido o è scaduto. Richiedine uno nuovo.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="space-y-4 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-[#C9341F]" />
        <h1 className="text-[22px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
          Link non valido
        </h1>
        <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
          Apri il link che ti abbiamo inviato via email, oppure richiedine uno nuovo.
        </p>
        <Button asChild className={authPrimaryButtonClass}>
          <Link href="/forgot-password">Richiedi un nuovo link</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
        <h1 className="text-[22px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
          Password aggiornata
        </h1>
        <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
          Password aggiornata. Ti stiamo portando alla schermata di accesso.
        </p>
        <Button asChild className={authPrimaryButtonClass}>
          <Link href="/login">Vai al login</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 space-y-1.5">
        <h1 className="text-[24px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
          Nuova password
        </h1>
        <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
          Scegli una nuova password personale di almeno 8 caratteri.
        </p>
      </div>

      <form className="space-y-5" onSubmit={submit}>
        <div className="space-y-1.5">
          <label htmlFor="reset-password" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
            Nuova password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
            <Input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              autoFocus
              autoComplete="new-password"
              className={cn(authInputBaseClass, "pr-12")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Nascondi password" : "Mostra password"}
              className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[#5B6475] transition hover:bg-muted hover:text-[#172033] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reset-confirm" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
            Conferma password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
            <Input
              id="reset-confirm"
              type={showConfirmation ? "text" : "password"}
              autoComplete="new-password"
              className={cn(authInputBaseClass, "pr-12")}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowConfirmation((current) => !current)}
              aria-label={showConfirmation ? "Nascondi conferma password" : "Mostra conferma password"}
              className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[#5B6475] transition hover:bg-muted hover:text-[#172033] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {showConfirmation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[8px] border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-sm text-[#B42318] dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <Button type="submit" className={authPrimaryButtonClass} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Salvataggio in corso...
            </>
          ) : (
            <>
              <KeyRound className="mr-2 h-4 w-4" />
              Imposta la password
            </>
          )}
        </Button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      heroTitle="Imposta una nuova password."
      heroSubtitle="Scegli una password personale di almeno 8 caratteri."
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-8 text-sm text-[#5B6475] dark:text-slate-300">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Caricamento...
          </div>
        }
      >
        <ResetPasswordContent />
      </Suspense>
    </AuthShell>
  );
}
