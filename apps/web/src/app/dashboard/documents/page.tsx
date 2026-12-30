"use client";

import { Download, FileText, Send, Trash2, Upload } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { isoDateTime } from "@/components/resource-manager";
import { TableSkeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  clientAuth,
  createResource,
  deleteResource,
} from "@/lib/api";
import { downloadCsv } from "@/lib/csv";
import { readToken } from "@/lib/session";

type DocumentAudience =
  | "DIRECTORS"
  | "COACHES"
  | "PLAYERS"
  | "COACHES_PLAYERS"
  | "ALL";
type Role = "SUPER_ADMIN" | "DIRECTOR" | "COACH" | "PLAYER" | "PARENT";
type DocumentItem = {
  id: string;
  name: string;
  mimeType: string;
  audience: DocumentAudience;
  createdAt: string;
  uploadedBy: {
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
  };
};

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB

const audiences: { value: DocumentAudience; label: string }[] = [
  { value: "COACHES", label: "Allenatori" },
  { value: "PLAYERS", label: "Giocatori" },
  { value: "COACHES_PLAYERS", label: "Allenatori e giocatori" },
  { value: "ALL", label: "Tutti" },
  { value: "DIRECTORS", label: "Solo dirigenti" },
];

function getRole() {
  return (readToken("role") ?? "") as Role | "";
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Impossibile leggere il file."));
    reader.readAsDataURL(file);
  });
}

function uploadedBy(document: DocumentItem) {
  return (
    `${document.uploadedBy.firstName} ${document.uploadedBy.lastName}`.trim() ||
    document.uploadedBy.email
  );
}

function audienceLabel(audience: DocumentAudience) {
  return audiences.find((item) => item.value === audience)?.label ?? audience;
}

function DownloadButton({ document: item }: { document: DocumentItem }) {
  const { notify } = useToast();
  const [downloading, setDownloading] = useState(false);

  // The list carries no file content: it is fetched only when requested.
  async function download() {
    setDownloading(true);
    try {
      const content = await apiFetch<{ name: string; storageKey: string }>(
        `/documents/${item.id}/content`,
        clientAuth(),
      );
      const link = window.document.createElement("a");
      link.href = content.storageKey;
      link.download = content.name;
      link.click();
    } catch (downloadError) {
      notify(
        downloadError instanceof Error
          ? downloadError.message
          : "Impossibile scaricare il documento.",
        "error",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={downloading}
      onClick={() => void download()}
    >
      <Download className="mr-2 h-4 w-4" />
      {downloading ? "Scaricamento..." : "Scarica"}
    </Button>
  );
}

export default function DocumentsPage() {
  const { notify } = useToast();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [form, setForm] = useState({
    name: "",
    audience: "COACHES_PLAYERS" as DocumentAudience,
    file: null as File | null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const role = getRole();
  const userEmail = (readToken("email") ?? "").toLowerCase();
  const canForward = role === "SUPER_ADMIN" || role === "DIRECTOR";
  const canUpload = canForward || role === "PLAYER";

  function canDeleteDocument(document: DocumentItem) {
    if (canForward) return true;
    return (
      Boolean(userEmail) &&
      document.uploadedBy.email.toLowerCase() === userEmail
    );
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setDocuments(await apiFetch<DocumentItem[]>("/documents", clientAuth()));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossibile caricare i documenti.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (file && file.size > MAX_FILE_SIZE_BYTES) {
      const message = `Il file supera il limite massimo di 4 MB (${formatFileSize(file.size)}).`;
      setError(message);
      notify(message, "error");
      event.target.value = "";
      setForm((current) => ({ ...current, file: null }));
      return;
    }
    setError(null);
    setForm((current) => ({ ...current, file }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.file) {
      const message = "Seleziona prima un file.";
      setError(message);
      notify(message, "error");
      return;
    }
    if (form.file.size > MAX_FILE_SIZE_BYTES) {
      const message = "Il file supera il limite massimo di 4 MB.";
      setError(message);
      notify(message, "error");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await createResource("/documents", {
        name: form.name || form.file.name,
        mimeType: form.file.type || "application/octet-stream",
        storageKey: await readFile(form.file),
        audience: canForward ? form.audience : "DIRECTORS",
      });
      setForm({ name: "", audience: "COACHES_PLAYERS", file: null });
      const fileInput = document.getElementById(
        "document-file",
      ) as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      notify(
        canForward
          ? "Documento inoltrato con successo."
          : "Documento caricato con successo.",
        "success",
      );
      await load();
    } catch (saveError) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "Impossibile caricare il documento.";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteResource(`/documents/${pendingDelete.id}`);
      setPendingDelete(null);
      notify("Documento eliminato.", "success");
      await load();
    } catch (deleteError) {
      const message =
        deleteError instanceof Error
          ? deleteError.message
          : "Impossibile eliminare il documento.";
      setError(message);
      notify(message, "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Documenti"
        description={
          canForward
            ? "Inoltra documenti e comunicazioni ad allenatori e giocatori."
            : "Consulta e scarica i documenti condivisi dalla società."
        }
        action={
          <Button
            variant="outline"
            disabled={documents.length === 0}
            onClick={() =>
              downloadCsv(
                "documenti.csv",
                documents.map((document) => ({
                  Titolo: document.name,
                  Visibilità: audienceLabel(document.audience),
                  "Caricato da": uploadedBy(document),
                  Data: isoDateTime(document.createdAt),
                })),
              )
            }
          >
            <Download className="mr-2 h-4 w-4" />
            CSV
          </Button>
        }
      />

      {canUpload && (
        <Card className="mb-6 p-4">
          <form
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
            onSubmit={submit}
          >
            <label className="block space-y-2">
              <span className="text-sm font-medium">Titolo</span>
              <Input
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Titolo documento"
              />
            </label>
            {canForward && (
              <label className="block space-y-2">
                <span className="text-sm font-medium">Visibilità</span>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                  value={form.audience}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      audience: event.target.value as DocumentAudience,
                    }))
                  }
                >
                  {audiences.map((audience) => (
                    <option key={audience.value} value={audience.value}>
                      {audience.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block space-y-2">
              <span className="text-sm font-medium">File (max 4 MB)</span>
              <Input
                id="document-file"
                type="file"
                onChange={handleFileChange}
                required
              />
              {form.file && (
                <p className="text-xs text-muted-foreground">
                  {form.file.name} ({formatFileSize(form.file.size)})
                </p>
              )}
            </label>
            <div className="flex items-end">
              <Button className="w-full" disabled={saving}>
                {canForward ? (
                  <Send className="mr-2 h-4 w-4" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                {saving ? "Salvataggio..." : canForward ? "Inoltra" : "Carica"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {error && <p className="mb-4 text-sm text-primary">{error}</p>}
      {loading ? (
        <TableSkeleton />
      ) : canForward ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Titolo</th>
                  <th className="px-4 py-3 font-medium">Visibilità</th>
                  <th className="px-4 py-3 font-medium">Caricato da</th>
                  <th className="px-4 py-3 font-medium">Data</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {documents.length === 0 && (
                  <tr>
                    <td
                      className="px-4 py-8 text-center text-muted-foreground"
                      colSpan={5}
                    >
                      Nessun documento presente
                    </td>
                  </tr>
                )}
                {documents.map((document) => (
                  <tr key={document.id} className="border-t border-border">
                    <td className="px-4 py-3 font-medium">{document.name}</td>
                    <td className="px-4 py-3">
                      {audienceLabel(document.audience)}
                    </td>
                    <td className="px-4 py-3">{uploadedBy(document)}</td>
                    <td className="px-4 py-3">
                      {isoDateTime(document.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <DownloadButton document={document} />
                        {canDeleteDocument(document) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Elimina documento"
                            onClick={() => setPendingDelete(document)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {documents.map((document) => (
            <Card key={document.id} className="flex flex-col gap-4 p-4">
              <div>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <FileText className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold">{document.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Condiviso da {uploadedBy(document)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {isoDateTime(document.createdAt)}
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2">
                <DownloadButton document={document} />
                {canDeleteDocument(document) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Elimina documento"
                    onClick={() => setPendingDelete(document)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
          {documents.length === 0 && (
            <Card className="p-6 text-sm text-muted-foreground">
              Nessun documento condiviso
            </Card>
          )}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Eliminare questo documento?"
        description={
          pendingDelete
            ? `Vuoi eliminare "${pendingDelete.name}"?`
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
