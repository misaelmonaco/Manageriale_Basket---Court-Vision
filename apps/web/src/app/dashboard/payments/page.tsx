"use client";

import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import {
  fromCents,
  isoDate,
  toCents,
  useResourceOptions,
} from "@/components/resource-manager";
import { TableSkeleton } from "@/components/skeleton";
import {
  PaymentStatusBadge,
  paymentStatusLabel,
} from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  clientAuth,
  createResource,
  deleteResource,
  type ApiPage,
} from "@/lib/api";
import { downloadCsv } from "@/lib/csv";
import { readToken } from "@/lib/session";

type PaymentStatus = "DUE" | "PAID" | "OVERDUE" | "CANCELLED";
type Player = {
  id: string;
  user: { firstName: string; lastName: string; email: string } | null;
};
type Payment = {
  id: string;
  description: string;
  amountCents: number;
  dueDate: string;
  paidAt: string | null;
  status: PaymentStatus;
  player: Player;
};

function canManagePayments() {
  return ["SUPER_ADMIN", "DIRECTOR"].includes(readToken("role") ?? "");
}

function playerLabel(player: Player) {
  return player.user
    ? `${player.user.firstName} ${player.user.lastName}`
    : player.id;
}

export default function PaymentsPage() {
  const { notify } = useToast();
  const players = useResourceOptions<Player>("/players", (player) => ({
    value: player.id,
    label: playerLabel(player),
  }));
  const playerOptions = useMemo(() => players, [players]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filterPlayerId, setFilterPlayerId] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    playerId: "",
    description: "",
    amount: "",
    dueDate: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Payment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canManage = canManagePayments();

  async function load(targetPage = page) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      params.set("pageSize", String(pageSize));
      if (filterPlayerId) params.set("playerId", filterPlayerId);
      const response = await apiFetch<ApiPage<Payment>>(
        `/payments?${params.toString()}`,
        clientAuth(),
      );
      if (response.data.length === 0 && targetPage > 1 && response.total > 0) {
        setPage(targetPage - 1);
        return;
      }
      setPayments(response.data);
      setTotal(response.total);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossibile caricare i pagamenti.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(page);
  }, [filterPlayerId, page]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createResource("/payments", {
        playerId: form.playerId,
        description: form.description,
        amountCents: toCents(form.amount),
        dueDate: new Date(form.dueDate).toISOString(),
      });
      setForm({ playerId: "", description: "", amount: "", dueDate: "" });
      setOpen(false);
      notify("Pagamento creato con successo.", "success");
      await load(page);
    } catch (saveError) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "Impossibile creare il pagamento.";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(payment: Payment, status: "DUE" | "PAID") {
    setUpdatingId(payment.id);
    setError(null);
    try {
      await apiFetch(`/payments/${payment.id}/status`, {
        ...clientAuth(),
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      notify(
        status === "PAID"
          ? "Pagamento segnato come pagato."
          : "Pagamento segnato come da pagare.",
        "success",
      );
      await load(page);
    } catch (updateError) {
      const message =
        updateError instanceof Error
          ? updateError.message
          : "Impossibile aggiornare lo stato del pagamento.";
      setError(message);
      notify(message, "error");
    } finally {
      setUpdatingId(null);
    }
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteResource(`/payments/${pendingDelete.id}`);
      setPendingDelete(null);
      notify("Pagamento eliminato.", "success");
      await load(page);
    } catch (deleteError) {
      const message =
        deleteError instanceof Error
          ? deleteError.message
          : "Impossibile eliminare il pagamento.";
      setError(message);
      notify(message, "error");
    } finally {
      setDeleting(false);
    }
  }

  const action = (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
      <Button
        variant="outline"
        disabled={payments.length === 0}
        onClick={() =>
          downloadCsv(
            "pagamenti.csv",
            payments.map((payment) => ({
              Giocatore: playerLabel(payment.player),
              Descrizione: payment.description,
              Importo: fromCents(payment.amountCents),
              Scadenza: isoDate(payment.dueDate),
              Stato: paymentStatusLabel(payment.status, payment.dueDate),
            })),
          )
        }
      >
        <Download className="mr-2 h-4 w-4" />
        CSV
      </Button>
      {canManage && (
        <Button onClick={() => setOpen((current) => !current)}>
          <Plus className="mr-2 h-4 w-4" />
          {open ? "Chiudi" : "Nuovo pagamento"}
        </Button>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Pagamenti"
        description="Monitora quote atleti, scadenze e stato degli incassi."
        action={action}
      />

      <Card className="mb-6 p-4">
        <label className="block max-w-md space-y-2">
          <span className="text-sm font-medium">Filtra per giocatore</span>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
            value={filterPlayerId}
            onChange={(event) => {
              setPage(1);
              setFilterPlayerId(event.target.value);
            }}
          >
            <option value="">Tutti i giocatori</option>
            {playerOptions.map((player) => (
              <option key={player.value} value={player.value}>
                {player.label}
              </option>
            ))}
          </select>
        </label>
      </Card>

      {open && canManage && (
        <Card className="mb-6 p-4">
          <form
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-5"
            onSubmit={submit}
          >
            <label className="block space-y-2">
              <span className="text-sm font-medium">Giocatore</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                value={form.playerId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    playerId: event.target.value,
                  }))
                }
                required
              >
                <option value="">Seleziona...</option>
                {playerOptions.map((player) => (
                  <option key={player.value} value={player.value}>
                    {player.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Descrizione</span>
              <Input
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Importo (€)</span>
              <Input
                type="number"
                min={0.01}
                step={0.01}
                value={form.amount}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    amount: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Scadenza</span>
              <Input
                type="date"
                value={form.dueDate}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    dueDate: event.target.value,
                  }))
                }
                required
              />
            </label>
            <div className="flex items-end">
              <Button className="w-full" disabled={saving}>
                {saving ? "Salvataggio..." : "Crea pagamento"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {error && <p className="mb-4 text-sm text-primary">{error}</p>}
      {loading ? (
        <TableSkeleton />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Giocatore</th>
                    <th className="px-4 py-3 font-medium">Descrizione</th>
                    <th className="px-4 py-3 font-medium">Importo</th>
                    <th className="px-4 py-3 font-medium">Scadenza</th>
                    <th className="px-4 py-3 font-medium">Stato</th>
                    <th className="px-4 py-3 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 && (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-muted-foreground"
                        colSpan={6}
                      >
                        Nessun pagamento presente
                      </td>
                    </tr>
                  )}
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-t border-border">
                      <td className="px-4 py-3 font-medium">
                        {playerLabel(payment.player)}
                      </td>
                      <td className="px-4 py-3">{payment.description}</td>
                      <td className="px-4 py-3">
                        {fromCents(payment.amountCents)}
                      </td>
                      <td className="px-4 py-3">{isoDate(payment.dueDate)}</td>
                      <td className="px-4 py-3">
                        <PaymentStatusBadge
                          status={payment.status}
                          dueDate={payment.dueDate}
                        />
                      </td>
                      <td className="px-4 py-3">
                        {canManage && (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant={
                                payment.status === "DUE" ? "default" : "outline"
                              }
                              size="sm"
                              disabled={updatingId === payment.id}
                              onClick={() => void updateStatus(payment, "DUE")}
                            >
                              Da pagare
                            </Button>
                            <Button
                              variant={
                                payment.status === "PAID"
                                  ? "default"
                                  : "outline"
                              }
                              size="sm"
                              disabled={updatingId === payment.id}
                              onClick={() => void updateStatus(payment, "PAID")}
                            >
                              Pagato
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Elimina pagamento"
                              onClick={() => setPendingDelete(payment)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {total > pageSize && (
            <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
              <p className="text-sm text-muted-foreground">
                Pagina {page} di {totalPages} ({total} totali)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Precedente
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                >
                  Successiva
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Eliminare questo pagamento?"
        description={
          pendingDelete
            ? `Vuoi eliminare "${pendingDelete.description}" (${fromCents(pendingDelete.amountCents)})?`
            : "Questa operazione non può essere annullata."
        }
        confirmLabel="Elimina"
        loading={deleting}
        onConfirm={() => void confirmRemove()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />
    </>
  );
}
