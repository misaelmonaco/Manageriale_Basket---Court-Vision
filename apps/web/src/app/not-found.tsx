import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center p-4">
      <Card className="w-full max-w-md p-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">
          Errore 404
        </p>
        <h1 className="mt-2 text-2xl font-semibold">Pagina non trovata</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          L&apos;indirizzo richiesto non esiste o è stato spostato.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <Link href="/dashboard">Torna alla dashboard</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/login">Vai al login</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
