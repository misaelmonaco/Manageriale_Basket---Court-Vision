"use client";

import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthShell, authPrimaryButtonClass } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { verifyEmail } from "@/lib/api";

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");

  useEffect(() => {
    async function verify() {
      if (!token) {
        setStatus("error");
        return;
      }

      try {
        await verifyEmail(token);
        setStatus("success");
      } catch {
        setStatus("error");
      }
    }

    void verify();
  }, [token]);

  return (
    <div className="space-y-4 text-center">
      {status === "loading" && (
        <div className="flex flex-col items-center gap-3 py-4">
          <Loader2 className="h-8 w-8 animate-spin text-[#C9341F]" />
          <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
            Verifica email in corso...
          </p>
        </div>
      )}
      {status === "success" && (
        <>
          <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
          <h1 className="text-[22px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
            Email verificata
          </h1>
          <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
            Ora puoi accedere al tuo account.
          </p>
        </>
      )}
      {status === "error" && (
        <>
          <XCircle className="mx-auto h-11 w-11 text-[#B42318]" />
          <h1 className="text-[22px] font-bold tracking-tight text-[#172033] dark:text-slate-100">
            Link non valido
          </h1>
          <p className="text-[14px] leading-relaxed text-[#5B6475] dark:text-slate-300">
            Il link è scaduto o non è corretto. Puoi richiederne uno nuovo dalla schermata di accesso.
          </p>
        </>
      )}
      {status !== "loading" && (
        <Button asChild className={authPrimaryButtonClass}>
          <Link href="/login">Vai al login</Link>
        </Button>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthShell
      heroTitle="Verifica il tuo indirizzo email."
      heroSubtitle="Un ultimo passo per attivare definitivamente il tuo account Court Vision."
    >
      <Suspense
        fallback={
          <div className="flex flex-col items-center gap-3 py-4">
            <Loader2 className="h-8 w-8 animate-spin text-[#C9341F]" />
            <p className="text-[14px] text-[#5B6475] dark:text-slate-300">
              Verifica email in corso...
            </p>
          </div>
        }
      >
        <VerifyEmailContent />
      </Suspense>
    </AuthShell>
  );
}
