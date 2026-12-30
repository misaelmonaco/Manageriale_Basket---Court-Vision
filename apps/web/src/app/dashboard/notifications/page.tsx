"use client";

import { Send, Trash2 } from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { isoDateTime } from "@/components/resource-manager";
import { TableSkeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createResource,
  deleteResource,
  listAllResource,
  listArrayResource,
} from "@/lib/api";
import { readToken } from "@/lib/session";

type NotificationType = "INFO" | "PAYMENT" | "TRAINING" | "MATCH" | "DOCUMENT";
type NotificationItem = {
  id: string;
  userId: string | null;
  /** Set on training notices, which only that training's team receives. */
  trainingId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  createdAt: string;
};
type Player = {
  user: { id: string; firstName: string; lastName: string } | null;
};

const types: { value: NotificationType; label: string }[] = [
  { value: "INFO", label: "Informazione" },
  { value: "TRAINING", label: "Allenamento" },
  { value: "MATCH", label: "Partita" },
  { value: "PAYMENT", label: "Pagamento" },
  { value: "DOCUMENT", label: "Documento" },
];

const emptyForm = { userId: "", type: "INFO" as NotificationType, title: "", body: "" };
const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function NotificationsPage() {
  const { notify } = useToast();
  const canManage = ["SUPER_ADMIN", "DIRECTOR", "COACH"].includes(readToken("role") ?? "");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [recipients, setRecipients] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<NotificationItem | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await listArrayResource<NotificationItem>("/notifications"));
    } catch (loadError) {
      setError(errorMessage(loadError, "Impossibile caricare le notifiche."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!canManage) return;
    listAllResource<Player>("/players")
      .then((players) =>
        setRecipients(
          players.flatMap(({ user }) =>
            user ? [{ id: user.id, name: `${user.firstName} ${user.lastName}`.trim() }] : [],
          ),
        ),
      )
      .catch(() => {
        // Sending to the whole club still works without the list.
      });
  }, [canManage]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await createResource("/notifications", { ...form, userId: form.userId || undefined });
      setForm(emptyForm);
      notify("Notifica pubblicata.", "success");
      await load();
    } catch (saveError) {
      notify(errorMessage(saveError, "Impossibile pubblicare la notifica."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    setSaving(true);
    try {
      await deleteResource(`/notifications/${pendingDelete.id}`);
      setPendingDelete(null);
      notify("Notifica eliminata.", "success");
      await load();
    } catch (deleteError) {
      notify(errorMessage(deleteError, "Impossibile eliminare la notifica."), "error");
    } finally {
      setSaving(false);
    }
  }

  function recipientLabel(item: NotificationItem) {
    if (item.trainingId) return "Squadra dell'allenamento";
    if (!item.userId) return "Tutta la società";
    return recipients.find((recipient) => recipient.id === item.userId)?.name ?? "Personale";
  }

  return (
    <>
      <PageHeader
        title="Notifiche"
        description={
          canManage
            ? "Pubblica avvisi per tutta la società o per un singolo giocatore."
            : "Avvisi pubblicati dalla società."
        }
      />

      {canManage && (
        <Card className="mb-6 p-4">
          <form className="grid gap-4 md:grid-cols-3" onSubmit={submit}>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Destinatario</span>
              <select
                className={selectClass}
                value={form.userId}
                onChange={(event) => setForm((c) => ({ ...c, userId: event.target.value }))}
              >
                <option value="">Tutta la società</option>
                {recipients.map((recipient) => (
                  <option key={recipient.id} value={recipient.id}>
                    {recipient.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Tipo</span>
              <select
                className={selectClass}
                value={form.type}
                onChange={(event) =>
                  setForm((c) => ({ ...c, type: event.target.value as NotificationType }))
                }
              >
                {types.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Titolo</span>
              <Input
                value={form.title}
                maxLength={150}
                onChange={(event) => setForm((c) => ({ ...c, title: event.target.value }))}
                required
              />
            </label>
            <label className="block space-y-2 md:col-span-3">
              <span className="text-sm font-medium">Messaggio</span>
              <textarea
                className="min-h-24 w-full rounded-[8px] border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                value={form.body}
                maxLength={2000}
                onChange={(event) => setForm((c) => ({ ...c, body: event.target.value }))}
                required
              />
            </label>
            <div>
              <Button disabled={saving}>
                <Send className="mr-2 h-4 w-4" />
                {saving ? "Salvataggio..." : "Pubblica"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {error && <p className="mb-4 text-sm text-primary">{error}</p>}
      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="grid gap-3">
          {items.length === 0 && !error && (
            <Card className="p-6 text-sm text-muted-foreground">Nessuna notifica</Card>
          )}
          {items.map((item) => (
            <Card key={item.id} className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <p className="text-xs text-muted-foreground">
                  {types.find((type) => type.value === item.type)?.label} · {isoDateTime(item.createdAt)}
                  {canManage && ` · ${recipientLabel(item)}`}
                </p>
                <h3 className="break-words font-medium">{item.title}</h3>
                <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{item.body}</p>
              </div>
              {canManage && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Elimina notifica"
                  onClick={() => setPendingDelete(item)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Eliminare questa notifica?"
        description={pendingDelete ? `"${pendingDelete.title}" non sarà più visibile a nessuno.` : ""}
        confirmLabel="Elimina"
        loading={saving}
        onConfirm={() => void confirmRemove()}
        onCancel={() => {
          if (!saving) setPendingDelete(null);
        }}
      />
    </>
  );
}
