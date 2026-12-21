"use client";

import type { CompleteOnboardingResponse, OnboardingChallenge, Role } from "@basket/contracts";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AuthShell,
  authInputBaseClass,
  authInputErrorClass,
  authPrimaryButtonClass,
} from "@/components/auth-shell";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { completeOnboarding } from "@/lib/api";
import {
  clearOnboardingChallenge,
  readOnboardingChallenge,
} from "@/lib/session";
import { cn } from "@/lib/utils";

function roleItalianLabel(role: Role) {
  if (role === "COACH") return "Allenatore";
  if (role === "PLAYER") return "Giocatore";
  if (role === "PARENT") return "Genitore";
  if (role === "DIRECTOR") return "Dirigente";
  return "Utente";
}

export default function CompleteRegistrationPage() {
  const { notify } = useToast();
  const [challenge, setChallenge] = useState<OnboardingChallenge | null>(null);
  const [checked, setChecked] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState<CompleteOnboardingResponse | null>(null);

  useEffect(() => {
    const stored = readOnboardingChallenge();
    if (stored) {
      setChallenge(stored);
      setUsername(stored.user.username ?? "");
    }
    setChecked(true);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return;

    setError(null);
    const errors: Record<string, string> = {};
    const trimmedUsername = username.trim().toLowerCase();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedConfirmEmail = confirmEmail.trim().toLowerCase();

    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(trimmedUsername)) {
      errors.username = "Usa 3-40 caratteri: lettere, numeri, punto, trattino o underscore.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Inserisci un indirizzo email valido.";
    }
    if (trimmedEmail !== trimmedConfirmEmail) {
      errors.confirmEmail = "Le due email non coincidono.";
    }
    if (password.length < 8) {
      errors.password = "La nuova password deve contenere almeno 8 caratteri.";
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = "Le due password non coincidono.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const response = await completeOnboarding({
        onboardingToken: challenge.onboardingToken,
        username: trimmedUsername,
        email: trimmedEmail,
        password,
      });
      clearOnboardingChallenge();
      setCompleted(response);
      notify("Iscrizione completata! Controlla la tua email per confermarla.", "success");
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Impossibile completare l'iscrizione. Riprova.";
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell
      maxWidthClass="max-w-[460px]"
      heroTitle="Completa il tuo account."
      heroSubtitle="Conferma username, inserisci la tua email e scegli la nuova password."
    >
      {!checked ? (
        <div className="flex items-center justify-center py-8 text-sm text-[#5B6475] dark:text-slate-300">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Caricamento...
        </div>
      ) : completed ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
          <h1 className="text-[22px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
            Iscrizione completata
          </h1>
          <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
            {completed.requiresEmailVerification
              ? "Abbiamo inviato un link di conferma a "
              : "Il tuo account è attivo con l'indirizzo "}
            <strong className="text-[#172033] dark:text-slate-100">{completed.email}</strong>.
            {completed.requiresEmailVerification
              ? " Aprirlo è necessario prima di effettuare l'accesso."
              : " Ora puoi accedere con le tue nuove credenziali."}
          </p>
          <div className="space-y-2.5 pt-2">
            {completed.demoVerifyToken && (
              <Button asChild variant="outline" className="h-11 w-full rounded-[8px]">
                <Link href={`/verify-email?token=${encodeURIComponent(completed.demoVerifyToken)}`}>
                  Conferma email ora (Demo)
                </Link>
              </Button>
            )}
            <Button asChild className={authPrimaryButtonClass}>
              <Link href="/login">Torna al login</Link>
            </Button>
          </div>
        </div>
      ) : !challenge ? (
        <div className="space-y-4 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[#C9341F]" />
          <h1 className="text-[22px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
            Sessione di primo accesso non trovata
          </h1>
          <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
            Accedi con username e password temporanea forniti dal tuo Dirigente per completare l&apos;iscrizione.
          </p>
          <Button asChild className={cn(authPrimaryButtonClass, "mt-2")}>
            <Link href="/login">Vai al login</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-6 space-y-1.5">
            <h1 className="text-[24px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
              Completa la tua iscrizione
            </h1>
            <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
              Ciao{" "}
              <strong className="text-[#172033] dark:text-slate-100">
                {challenge.user.firstName} {challenge.user.lastName}
              </strong>{" "}
              ({roleItalianLabel(challenge.user.role)}). Conferma il tuo username, inserisci la tua email e scegli una nuova password personale.
            </p>
          </div>

          <form className="space-y-4" onSubmit={submit} noValidate>
            <div className="space-y-1.5">
              <label htmlFor="onb-username" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
                <Input
                  id="onb-username"
                  type="text"
                  autoComplete="username"
                  aria-invalid={Boolean(fieldErrors.username)}
                  className={cn(authInputBaseClass, fieldErrors.username && authInputErrorClass)}
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (fieldErrors.username) {
                      setFieldErrors((current) => ({ ...current, username: "" }));
                    }
                  }}
                  required
                />
              </div>
              {fieldErrors.username && (
                <p role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="onb-email" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
                <Input
                  id="onb-email"
                  type="email"
                  autoComplete="email"
                  placeholder="tuo.nome@email.it"
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={cn(authInputBaseClass, fieldErrors.email && authInputErrorClass)}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((current) => ({ ...current, email: "" }));
                    }
                  }}
                  required
                />
              </div>
              {fieldErrors.email && (
                <p role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="onb-confirm-email" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
                Conferma email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
                <Input
                  id="onb-confirm-email"
                  type="email"
                  autoComplete="email"
                  placeholder="Ripeti la tua email"
                  aria-invalid={Boolean(fieldErrors.confirmEmail)}
                  className={cn(authInputBaseClass, fieldErrors.confirmEmail && authInputErrorClass)}
                  value={confirmEmail}
                  onChange={(event) => {
                    setConfirmEmail(event.target.value);
                    if (fieldErrors.confirmEmail) {
                      setFieldErrors((current) => ({ ...current, confirmEmail: "" }));
                    }
                  }}
                  required
                />
              </div>
              {fieldErrors.confirmEmail && (
                <p role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
                  {fieldErrors.confirmEmail}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="onb-password" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
                Nuova password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
                <Input
                  id="onb-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={cn(authInputBaseClass, "pr-12", fieldErrors.password && authInputErrorClass)}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((current) => ({ ...current, password: "" }));
                    }
                  }}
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
              {fieldErrors.password && (
                <p role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="onb-confirm-password" className="block text-sm font-medium text-[#172033] dark:text-slate-200">
                Conferma nuova password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
                <Input
                  id="onb-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  className={cn(authInputBaseClass, "pr-12", fieldErrors.confirmPassword && authInputErrorClass)}
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((current) => ({ ...current, confirmPassword: "" }));
                    }
                  }}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  aria-label={showConfirmPassword ? "Nascondi conferma password" : "Mostra conferma password"}
                  className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[#5B6475] transition hover:bg-muted hover:text-[#172033] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
                  {fieldErrors.confirmPassword}
                </p>
              )}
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

            <Button type="submit" className={authPrimaryButtonClass} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Salvataggio in corso...
                </>
              ) : (
                "Completa iscrizione"
              )}
            </Button>
          </form>

          <div className="mt-5 text-center">
            <Link
              href="/login"
              className="text-[13px] font-medium text-[#5B6475] underline-offset-4 transition hover:text-[#172033] hover:underline dark:text-slate-400 dark:hover:text-slate-200"
            >
              Annulla e torna al login
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
