"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center p-4">
      <Card className="w-full max-w-md p-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">
          Qualcosa è andato storto
        </p>
        <h1 className="mt-2 text-2xl font-semibold">
          Si è verificato un errore imprevisto
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Riprova a caricare la pagina oppure torna alla dashboard principale.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button onClick={reset}>Riprova</Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Torna alla dashboard</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
