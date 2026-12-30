"use client";

import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AuthShell,
  authInputBaseClass,
  authInputErrorClass,
  authLinkClass,
  authPrimaryButtonClass,
} from "@/components/auth-shell";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { login, resendVerification } from "@/lib/api";
import { storeOnboardingChallenge, storeSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const REMEMBERED_EMAIL_KEY = "rememberedEmail";

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // Ignore blocked storage in restricted browser modes.
    }
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setEmailError(null);
    setPasswordError(null);
    setNeedsVerification(false);

    const trimmedIdentifier = email.trim();
    let hasError = false;
    if (trimmedIdentifier.length < 3) {
      setEmailError("Inserisci email o username (almeno 3 caratteri).");
      hasError = true;
    }
    if (password.length < 8) {
      setPasswordError("La password deve contenere almeno 8 caratteri.");
      hasError = true;
    }
    if (hasError) return;

    setLoading(true);
    try {
      const response = await login(trimmedIdentifier, password);
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedIdentifier);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Ignore blocked storage.
      }
      if ("requiresOnboarding" in response && response.requiresOnboarding) {
        storeOnboardingChallenge(response);
        router.push("/complete-registration");
        return;
      }
      storeSession(response);
      notify(`Bentornato, ${response.user.firstName}!`, "success");
      router.push("/dashboard");
      router.refresh();
    } catch (loginError) {
      const message = loginError instanceof Error ? loginError.message : "";
      if (message.toLowerCase().includes("email not verified")) {
        setNeedsVerification(true);
        setError("Email non verificata. Controlla la tua casella o richiedi un nuovo link.");
      } else {
        setError("Email/username o password non corretti.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      await resendVerification(email.trim());
      const message = "Link di verifica inviato. Controlla la tua casella email.";
      setNotice(message);
      notify(message, "success");
    } catch {
      const message = "Non riesco a inviare il link di verifica. Riprova tra qualche minuto.";
      setError(message);
      notify(message, "error");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-7 space-y-1.5">
        <h1 className="text-[24px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
          Accedi a Court Vision
        </h1>
        <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
          Inserisci le tue credenziali per entrare nella tua società.
        </p>
      </div>

      <form className="space-y-5" onSubmit={submit} noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="login-identifier"
            className="block text-sm font-medium text-[#172033] dark:text-slate-200"
          >
            Email o username
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
            <Input
              id="login-identifier"
              name="identifier"
              type="text"
              autoFocus
              autoComplete="username"
              placeholder="nome@societa.it oppure mario.rossi"
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "login-identifier-error" : undefined}
              className={cn(authInputBaseClass, emailError && authInputErrorClass)}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (emailError) setEmailError(null);
              }}
              required
            />
          </div>
          {emailError && (
            <p id="login-identifier-error" role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
              {emailError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-[#172033] dark:text-slate-200"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6475] dark:text-slate-400" />
            <Input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? "login-password-error" : undefined}
              className={cn(authInputBaseClass, "pr-12", passwordError && authInputErrorClass)}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (passwordError) setPasswordError(null);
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
          {passwordError && (
            <p id="login-password-error" role="alert" className="text-[13px] font-medium text-[#B42318] dark:text-red-400">
              {passwordError}
            </p>
          )}
          <div className="flex justify-end pt-0.5">
            <Link
              href="/forgot-password"
              className="rounded text-[13px] font-medium text-[#C9341F] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25 dark:text-[#FF7A66]"
            >
              Password dimenticata?
            </Link>
          </div>
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2.5">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(event) => setRememberMe(event.target.checked)}
            className="h-4 w-4 rounded border-[#D0D5DD] accent-[#1D4ED8] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25"
          />
          <span className="text-[14px] text-[#5B6475] dark:text-slate-300">
            Ricordami su questo dispositivo
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[8px] border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-sm text-[#B42318] dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{notice}</p>
          </div>
        )}

        {needsVerification && (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-[8px]"
            disabled={resending || !email.trim()}
            onClick={() => void resend()}
          >
            {resending ? "Invio in corso..." : "Reinvia email di verifica"}
          </Button>
        )}

        <Button type="submit" className={authPrimaryButtonClass} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Accesso in corso...
            </>
          ) : (
            <>
              <LogIn className="mr-2 h-4 w-4" />
              Accedi
            </>
          )}
        </Button>
      </form>

      <div className="mt-7 space-y-2.5 border-t border-[#E2E5EA] pt-5 text-center dark:border-border">
        <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
          Non hai ancora un account?{" "}
          <Link href="/register" className={authLinkClass}>
            Registrati
          </Link>
        </p>
        <p className="text-[13.5px] leading-snug text-[#5B6475] dark:text-slate-300">
          Società, allenatori e giocatori possono registrarsi direttamente. Sei un genitore? Chiedi l&apos;accesso alla tua società.
        </p>
      </div>
    </AuthShell>
  );
}
