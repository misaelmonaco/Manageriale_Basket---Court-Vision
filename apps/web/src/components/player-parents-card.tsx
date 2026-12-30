"use client";

import { Unlink, UserPlus } from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createResource,
  deleteResource,
  listArrayResource,
} from "@/lib/api";
import { readToken } from "@/lib/session";

type Parent = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
};
export type PlayerParent = { parent: Parent };

const NEW_PARENT = "";
const emptyForm = { firstName: "", lastName: "", username: "", password: "" };

function fullName(parent: Parent) {
  return `${parent.firstName} ${parent.lastName}`.trim();
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function PlayerParentsCard({
  playerId,
  parents,
  onChanged,
}: {
  playerId: string;
  parents: PlayerParent[];
  onChanged: () => Promise<void>;
}) {
  const { notify } = useToast();
  const canManage = ["SUPER_ADMIN", "DIRECTOR"].includes(readToken("role") ?? "");
  const [open, setOpen] = useState(false);
  const [known, setKnown] = useState<Parent[]>([]);
  const [selected, setSelected] = useState(NEW_PARENT);
  const [form, setForm] = useState(emptyForm);
  const [credentials, setCredentials] = useState<{ username: string; password: string } | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<Parent | null>(null);
  const [saving, setSaving] = useState(false);

  const loadKnown = useCallback(async () => {
    try {
      setKnown(await listArrayResource<Parent>("/players/parents"));
    } catch {
      // A new parent can still be created without the list.
      setKnown([]);
    }
  }, []);

  useEffect(() => {
    if (open) void loadKnown();
  }, [open, loadKnown]);

  const linkable = known.filter(
    (parent) => !parents.some((link) => link.parent.id === parent.id),
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await createResource(
        `/players/${playerId}/parents`,
        selected === NEW_PARENT
          ? { ...form, lastName: form.lastName || undefined }
          : { parentId: selected },
      );
      setCredentials(
        selected === NEW_PARENT
          ? { username: form.username.trim().toLowerCase(), password: form.password }
          : null,
      );
      setForm(emptyForm);
      setSelected(NEW_PARENT);
      setOpen(false);
      notify("Genitore collegato.", "success");
      await onChanged();
    } catch (error) {
      notify(errorMessage(error, "Impossibile collegare il genitore."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemoval() {
    if (!pendingRemoval) return;
    setSaving(true);
    try {
      await deleteResource(`/players/${playerId}/parents/${pendingRemoval.id}`);
      setPendingRemoval(null);
      notify("Genitore scollegato.", "success");
      await onChanged();
    } catch (error) {
      notify(errorMessage(error, "Impossibile scollegare il genitore."), "error");
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    { name: "firstName", label: "Nome", type: "text" },
    { name: "lastName", label: "Cognome", type: "text" },
    { name: "username", label: "Username", type: "text" },
    { name: "password", label: "Password temporanea", type: "password" },
  ] as const;

  return (
    <Card className="p-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Genitori</h2>
        {canManage && (
          <Button variant="outline" size="sm" onClick={() => setOpen((current) => !current)}>
            <UserPlus className="mr-2 h-4 w-4" />
            {open ? "Annulla" : "Aggiungi"}
          </Button>
        )}
      </div>

      {credentials && (
        <div
          role="status"
          className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-100"
        >
          <p>
            Consegna queste credenziali: al primo accesso il genitore cambierà
            password e inserirà la propria email.
          </p>
          <p className="mt-2 font-mono text-xs">
            Username: <strong>{credentials.username}</strong>
            <br />
            Password: <strong>{credentials.password}</strong>
          </p>
        </div>
      )}

      {open && (
        <form className="mb-4 grid gap-3" onSubmit={submit}>
          {linkable.length > 0 && (
            <label className="block space-y-2">
              <span className="text-sm font-medium">Genitore</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                value={selected}
                onChange={(event) => setSelected(event.target.value)}
              >
                <option value={NEW_PARENT}>Nuovo genitore</option>
                {linkable.map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    {fullName(parent)}
                    {parent.email ? ` (${parent.email})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected === NEW_PARENT &&
            fields.map((field) => (
              <label key={field.name} className="block space-y-2">
                <span className="text-sm font-medium">{field.label}</span>
                <Input
                  type={field.type}
                  autoComplete={field.type === "password" ? "new-password" : "off"}
                  minLength={field.name === "password" ? 8 : undefined}
                  pattern={field.name === "username" ? "[a-zA-Z0-9._\\-]{3,40}" : undefined}
                  title={
                    field.name === "username"
                      ? "Da 3 a 40 caratteri: lettere, numeri, punto, trattino e underscore."
                      : undefined
                  }
                  required={field.name !== "lastName"}
                  value={form[field.name]}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                />
              </label>
            ))}
          <Button disabled={saving}>{saving ? "Salvataggio..." : "Collega genitore"}</Button>
        </form>
      )}

      <div className="space-y-2">
        {parents.map(({ parent }) => (
          <div
            key={parent.id}
            className="flex items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-medium">{fullName(parent)}</p>
              <p className="break-words text-muted-foreground">
                {parent.email ?? "Email da inserire al primo accesso"}
              </p>
            </div>
            {canManage && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Scollega ${fullName(parent)}`}
                onClick={() => setPendingRemoval(parent)}
              >
                <Unlink className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
        {parents.length === 0 && (
          <p className="text-sm text-muted-foreground">Nessun genitore collegato</p>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingRemoval)}
        title="Scollegare questo genitore?"
        description={
          pendingRemoval
            ? `${fullName(pendingRemoval)} non vedrà più i dati di questo giocatore. L'account resta attivo.`
            : ""
        }
        confirmLabel="Scollega"
        loading={saving}
        onConfirm={() => void confirmRemoval()}
        onCancel={() => {
          if (!saving) setPendingRemoval(null);
        }}
      />
    </Card>
  );
}
