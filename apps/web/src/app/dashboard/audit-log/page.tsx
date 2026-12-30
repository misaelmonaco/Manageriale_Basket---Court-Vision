"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { isoDateTime } from "@/components/resource-manager";
import { TableSkeleton } from "@/components/skeleton";
import { Button } from "@/components/ui/button";
import { listResource } from "@/lib/api";

type Entry = {
  id: string;
  /** Null once the account has been deleted. */
  userName: string | null;
  role: string;
  method: string;
  path: string;
  createdAt: string;
};

const PAGE_SIZE = 25;

const roles: Record<string, string> = {
  SUPER_ADMIN: "Amministratore",
  DIRECTOR: "Dirigente",
  COACH: "Allenatore",
  PLAYER: "Giocatore",
  PARENT: "Genitore",
};

const resources: Record<string, string> = {
  organizations: "società",
  teams: "squadra",
  players: "giocatore",
  coaches: "allenatore",
  trainings: "allenamento",
  matches: "partita",
  payments: "pagamento",
  expenses: "spesa",
  documents: "documento",
  notifications: "notifica",
};

const verbs: Record<string, string> = {
  POST: "Creazione",
  PATCH: "Modifica",
  PUT: "Modifica",
  DELETE: "Eliminazione",
};

/** Turns "PATCH /api/v1/players/<id>" into something a director can read. */
function describe({ method, path }: Entry) {
  const [route = ""] = path.replace(/^\/api\/v1\//, "").split("#");
  const [resource = "", , action] = route.split("/");

  if (resource === "auth") return route.endsWith("password") ? "Cambio di una password" : "Operazione sull'account";
  if (resource === "unassigned") return "Assegnazione di uno svincolato";
  if (action === "parents") return method === "DELETE" ? "Genitore scollegato" : "Genitore collegato";
  if (action === "attendance") return "Risposta di presenza";
  if (action === "status") return "Cambio di stato: " + (resources[resource] ?? resource);
  return `${verbs[method] ?? method}: ${resources[resource] ?? resource}`;
}

export default function AuditLogPage() {
  const [page, setPage] = useState(1);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    listResource<Entry>(`/audit-log?page=${page}&pageSize=${PAGE_SIZE}`)
      .then((response) => {
        if (!current) return;
        setEntries(response.data);
        setTotal(response.total);
      })
      .catch((loadError) => {
        if (!current) return;
        setError(loadError instanceof Error ? loadError.message : "Impossibile caricare il registro.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [page]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader title="Registro" description="Chi ha modificato cosa nella società, dal più recente." />
      {error && <p className="mb-4 text-sm text-primary">{error}</p>}
      {loading ? (
        <TableSkeleton rows={6} />
      ) : (
        !error && (
          <DataTable
            columns={["Quando", "Chi", "Ruolo", "Operazione"]}
            rows={entries.map((entry) => [
              isoDateTime(entry.createdAt),
              entry.userName ?? "Account eliminato",
              roles[entry.role] ?? entry.role,
              describe(entry),
            ])}
          />
        )
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Pagina precedente"
            disabled={loading || page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p aria-live="polite" className="text-sm tabular-nums">
            Pagina {page} di {pages}
          </p>
          <Button
            variant="outline"
            size="icon"
            aria-label="Pagina successiva"
            disabled={loading || page >= pages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </>
  );
}
