"use client";

import { AlertCircle, Loader2, Mail, MailCheck, Send } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  AuthShell,
  authInputBaseClass,
  authLinkClass,
  authPrimaryButtonClass,
} from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestPasswordReset } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch {
      setError("Non riesco a inviare il link. Riprova tra qualche minuto.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      heroTitle="Recupera l'accesso."
      heroSubtitle="Inserisci la tua email per ricevere il link di reimpostazione."
    >
      <div className="mb-6 space-y-1.5">
        <h1 className="text-[24px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
          Password dimenticata
        </h1>
        <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
          Inserisci la tua email: se è associata a un account, ti invieremo un link per reimpostare la password.
        </p>
      </div>

      {sent ? (
        <div className="space-y-4 text-center">
          <MailCheck className="mx-auto h-11 w-11 text-emerald-600" />
          <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
            Se l&apos;indirizzo è registrato, il link è in arrivo. Controlla anche la posta indesiderata.
          </p>
          <Button asChild className={authPrimaryButtonClass}>
            <Link href="/login">Torna al login</Link>
          </Button>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={submit}>
          <div className="space-y-1.5">
            <label
              htmlFor="forgot-email"
              className="block text-sm font-medium text-[#172033] dark:text-slate-200"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
              <Input
                id="forgot-email"
                type="email"
                autoFocus
                autoComplete="email"
                placeholder="nome@societa.it"
                className={authInputBaseClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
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
                Invio in corso...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Invia il link
              </>
            )}
          </Button>
        </form>
      )}

      {!sent && (
        <div className="mt-6 border-t border-[#E2E5EA] pt-5 text-center dark:border-border">
          <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
            Ti sei ricordato la password?{" "}
            <Link href="/login" className={authLinkClass}>
              Torna al login
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}
