"use client";

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  AuthShell,
  authInputBaseClass,
  authInputNoIconClass,
  authLinkClass,
  authPrimaryButtonClass,
} from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { register, type RegisterPayload } from "@/lib/api";
import { cn } from "@/lib/utils";

const registrationRoles = [
  {
    value: "DIRECTOR",
    label: "Società",
    description: "Crea e gestisci una nuova società come dirigente.",
    icon: Building2,
  },
  {
    value: "PLAYER",
    label: "Giocatore",
    description: "Registrati come atleta: sarà il dirigente ad assegnarti.",
    icon: UserPlus,
  },
  {
    value: "COACH",
    label: "Allenatore",
    description: "Registrati come coach: sarà il dirigente ad assegnarti.",
    icon: Dumbbell,
  },
] satisfies {
  value: RegisterPayload["role"];
  label: string;
  description: string;
  icon: typeof Building2;
}[];

export default function RegisterPage() {
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    firstName: "",
    lastName: "",
    birthDate: "",
    role: "DIRECTOR" as RegisterPayload["role"],
    organizationName: "",
    organizationSlug: "",
    jerseyNumber: "",
    licenseNumber: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (form.password !== form.confirmPassword) {
      setError("La conferma password non coincide.");
      return;
    }

    setLoading(true);
    try {
      const response = await register({
        username: form.username,
        email: form.email,
        password: form.password,
        firstName: form.firstName || undefined,
        lastName: form.lastName || undefined,
        birthDate: form.birthDate,
        role: form.role,
        organizationName:
          form.role === "DIRECTOR" ? form.organizationName || undefined : undefined,
        organizationSlug:
          form.role === "DIRECTOR" ? form.organizationSlug || undefined : undefined,
        jerseyNumber:
          form.role === "PLAYER" && form.jerseyNumber !== ""
            ? Number(form.jerseyNumber)
            : undefined,
        licenseNumber:
          form.role === "COACH" ? form.licenseNumber || undefined : undefined,
      });
      setForm((current) => ({
        ...current,
        username: "",
        email: "",
        password: "",
        confirmPassword: "",
        firstName: "",
        lastName: "",
        birthDate: "",
        organizationName: "",
        organizationSlug: "",
        jerseyNumber: "",
        licenseNumber: "",
      }));
      const successMessage = !response.requiresEmailVerification
        ? "Account creato. Ora puoi accedere."
        : response.emailVerificationSent
          ? "Account creato. Controlla la tua email e apri il link di verifica prima di accedere."
          : "Account creato, ma l'email di verifica non è stata inviata. Controlla la configurazione email.";
      setSuccess(successMessage);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Registrazione non riuscita. Controlla i dati inseriti.",
      );
    } finally {
      setLoading(false);
    }
  }

  const isDirector = form.role === "DIRECTOR";
  const isPlayer = form.role === "PLAYER";
  const isCoach = form.role === "COACH";

  return (
    <AuthShell
      maxWidthClass="max-w-[540px]"
      heroTitle="Crea il tuo account."
      heroSubtitle="Registrati come dirigente di società, allenatore o giocatore."
    >
      <div className="mb-6 space-y-1.5">
        <h1 className="text-[24px] font-bold tracking-tight text-[#161E31] dark:text-slate-100">
          Registrazione
        </h1>
        <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
          Scegli il tuo ruolo per creare un nuovo account Court Vision.
        </p>
      </div>

      <div className="mb-6 grid gap-2.5 sm:grid-cols-3">
        {registrationRoles.map((role) => {
          const Icon = role.icon;
          const active = form.role === role.value;
          return (
            <button
              key={role.value}
              type="button"
              aria-pressed={active}
              onClick={() => setForm((current) => ({ ...current, role: role.value }))}
              className={cn(
                "relative rounded-[8px] border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25",
                active
                  ? "border-[#161E31] bg-[#F4F5F7] dark:border-slate-200 dark:bg-muted"
                  : "border-[#E2E5EA] bg-white hover:bg-[#F7F8FA] dark:border-border dark:bg-card dark:hover:bg-muted/50",
              )}
            >
              <Icon
                className={cn(
                  "mb-2 h-4 w-4",
                  active
                    ? "text-[#C9341F] dark:text-[#FF7A66]"
                    : "text-[#5B6475] dark:text-slate-400",
                )}
              />
              <p className="text-sm font-semibold text-[#161E31] dark:text-slate-100">
                {role.label}
              </p>
              <p className="mt-1 text-xs leading-snug text-[#5B6475] dark:text-slate-400">
                {role.description}
              </p>
            </button>
          );
        })}
      </div>

      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="reg-first-name" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
              Nome
            </label>
            <Input
              id="reg-first-name"
              autoComplete="given-name"
              placeholder="Mario"
              className={authInputNoIconClass}
              value={form.firstName}
              onChange={(event) => setForm((c) => ({ ...c, firstName: event.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reg-last-name" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
              Cognome
            </label>
            <Input
              id="reg-last-name"
              autoComplete="family-name"
              placeholder="Rossi"
              className={authInputNoIconClass}
              value={form.lastName}
              onChange={(event) => setForm((c) => ({ ...c, lastName: event.target.value }))}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="reg-username" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
              <Input
                id="reg-username"
                autoComplete="username"
                placeholder="mario.rossi"
                className={authInputBaseClass}
                value={form.username}
                onChange={(event) => setForm((c) => ({ ...c, username: event.target.value }))}
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reg-birthdate" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
              Data di nascita
            </label>
            <Input
              id="reg-birthdate"
              type="date"
              className={authInputNoIconClass}
              value={form.birthDate}
              onChange={(event) => setForm((c) => ({ ...c, birthDate: event.target.value }))}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reg-email" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder={isDirector ? "dirigente@societa.it" : "nome@email.it"}
              className={authInputBaseClass}
              value={form.email}
              onChange={(event) => setForm((c) => ({ ...c, email: event.target.value }))}
              required
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="reg-password" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
              <Input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className={cn(authInputBaseClass, "pr-12")}
                value={form.password}
                onChange={(event) => setForm((c) => ({ ...c, password: event.target.value }))}
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Nascondi password" : "Mostra password"}
                className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[#5B6475] transition hover:bg-muted hover:text-[#161E31] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reg-confirm-password" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
              Conferma password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
              <Input
                id="reg-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                className={cn(authInputBaseClass, "pr-12")}
                value={form.confirmPassword}
                onChange={(event) => setForm((c) => ({ ...c, confirmPassword: event.target.value }))}
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((current) => !current)}
                aria-label={showConfirmPassword ? "Nascondi conferma password" : "Mostra conferma password"}
                className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[#5B6475] transition hover:bg-muted hover:text-[#161E31] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {isDirector && (
            <div className="space-y-1.5">
              <label htmlFor="reg-org-slug" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
                Slug società (opzionale)
              </label>
              <Input
                id="reg-org-slug"
                pattern="[a-z0-9-]+"
                placeholder="basket-roma"
                className={authInputNoIconClass}
                value={form.organizationSlug}
                onChange={(event) => setForm((c) => ({ ...c, organizationSlug: event.target.value }))}
              />
            </div>
          )}

          {isDirector && (
            <div className="space-y-1.5">
              <label htmlFor="reg-org-name" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
                Nome società
              </label>
              <Input
                id="reg-org-name"
                placeholder="Basket Roma"
                className={authInputNoIconClass}
                value={form.organizationName}
                onChange={(event) => setForm((c) => ({ ...c, organizationName: event.target.value }))}
              />
            </div>
          )}

          {isPlayer && (
            <div className="space-y-1.5">
              <label htmlFor="reg-jersey" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
                Numero maglia (opzionale)
              </label>
              <Input
                id="reg-jersey"
                type="number"
                min={0}
                placeholder="23"
                className={authInputNoIconClass}
                value={form.jerseyNumber}
                onChange={(event) => setForm((c) => ({ ...c, jerseyNumber: event.target.value }))}
              />
            </div>
          )}

          {isCoach && (
            <div className="space-y-1.5">
              <label htmlFor="reg-license" className="block text-sm font-medium text-[#161E31] dark:text-slate-200">
                Numero tessera (opzionale)
              </label>
              <Input
                id="reg-license"
                placeholder="FIP-12345"
                className={authInputNoIconClass}
                value={form.licenseNumber}
                onChange={(event) => setForm((c) => ({ ...c, licenseNumber: event.target.value }))}
              />
            </div>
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

        {success && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{success}</p>
          </div>
        )}

        <Button type="submit" className={authPrimaryButtonClass} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Registrazione in corso...
            </>
          ) : (
            <>
              <UserPlus className="mr-2 h-4 w-4" />
              {isDirector ? "Registra la società" : "Registrati"}
            </>
          )}
        </Button>
      </form>

      <div className="mt-6 border-t border-[#E2E5EA] pt-5 text-center dark:border-border">
        <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
          Hai già un account?{" "}
          <Link href="/login" className={authLinkClass}>
            Accedi
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
