"use client";

import { ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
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
  listArrayResource,
  listResource,
  updateResource,
  type ApiPage,
} from "@/lib/api";
import { type CsvRow, downloadCsv } from "@/lib/csv";
import { readToken } from "@/lib/session";

export type FieldOption = { value: string; label: string };

export type FieldConfig = {
  name: string;
  label: string;
  type?:
    | "text"
    | "email"
    | "password"
    | "number"
    | "date"
    | "datetime-local"
    | "select";
  required?: boolean;
  min?: number;
  step?: number;
  placeholder?: string;
  options?: FieldOption[];
};

type ResourceManagerProps<TItem extends { id: string }> = {
  title: string;
  description: string;
  actionLabel: string;
  endpoint: string;
  columns: string[];
  fields: FieldConfig[];
  editFields?: FieldConfig[];
  editInitialValues?: (item: TItem) => Record<string, string>;
  buildEditPayload?: (
    values: Record<string, string>,
    item: TItem,
  ) => Record<string, unknown>;
  mapRow: (item: TItem, actions: React.ReactNode) => React.ReactNode[];
  buildPayload?: (values: Record<string, string>) => Record<string, unknown>;
  onCreated?: (created: TItem, submittedValues: Record<string, string>) => void;
  updatePath?: (item: TItem) => string;
  createAllowedRoles?: string[];
  editAllowedRoles?: string[];
  deleteAllowedRoles?: string[];
  deleteDescription?: string;
  paginated?: boolean;
  pageSize?: number;
  transformItems?: (response: ApiPage<TItem> | TItem[]) => TItem[];
  exportFilename?: string;
  exportRows?: (items: TItem[]) => CsvRow[];
};

function getRole() {
  return readToken("role") ?? "";
}

function defaultPayload(values: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== ""),
  );
}

function withQuery(endpoint: string, query: string) {
  return endpoint.includes("?") ? `${endpoint}&${query}` : `${endpoint}?${query}`;
}

export function ResourceManager<TItem extends { id: string }>({
  title,
  description,
  actionLabel,
  endpoint,
  columns,
  fields,
  editFields,
  editInitialValues,
  buildEditPayload,
  mapRow,
  buildPayload = defaultPayload,
  onCreated,
  updatePath,
  createAllowedRoles,
  editAllowedRoles,
  deleteAllowedRoles,
  deleteDescription = "Questa operazione non può essere annullata.",
  paginated = true,
  pageSize = 25,
  transformItems,
  exportFilename,
  exportRows,
}: ResourceManagerProps<TItem>) {
  const [items, setItems] = useState<TItem[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [editingItem, setEditingItem] = useState<TItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [serverPaginated, setServerPaginated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { notify } = useToast();

  const role = getRole();
  const canCreate = !createAllowedRoles || createAllowedRoles.includes(role);
  const effectiveEditRoles = editAllowedRoles ?? createAllowedRoles;
  const canEdit =
    Boolean(editFields && editInitialValues) &&
    (!effectiveEditRoles || effectiveEditRoles.includes(role));
  const canDelete = !deleteAllowedRoles || deleteAllowedRoles.includes(role);

  const emptyValues = useMemo(
    () => Object.fromEntries(fields.map((field) => [field.name, ""])),
    [fields],
  );

  const activeFields = editingItem && editFields ? editFields : fields;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  async function load(targetPage = page) {
    setLoading(true);
    setError(null);
    try {
      const url = paginated
        ? withQuery(endpoint, `page=${targetPage}&pageSize=${pageSize}`)
        : endpoint;
      const response = await apiFetch<ApiPage<TItem> | TItem[]>(
        url,
        clientAuth(),
      );

      if (Array.isArray(response)) {
        const nextItems = transformItems ? transformItems(response) : response;
        setItems(nextItems);
        setTotal(nextItems.length);
        setServerPaginated(false);
        return;
      }

      if (response.data.length === 0 && targetPage > 1 && response.total > 0) {
        setPage(targetPage - 1);
        return;
      }

      const nextItems = transformItems
        ? transformItems(response)
        : response.data;
      setItems(nextItems);
      setTotal(response.total);
      setServerPaginated(true);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossibile caricare i dati.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    setEditingItem(null);
    setOpen(false);
    setValues(emptyValues);
  }, [emptyValues, endpoint]);

  useEffect(() => {
    void load(page);
  }, [endpoint, page, pageSize, paginated]);

  function closeForm() {
    setOpen(false);
    setEditingItem(null);
    setValues(emptyValues);
  }

  function startEdit(item: TItem) {
    if (!editInitialValues) return;
    setEditingItem(item);
    setValues(editInitialValues(item));
    setOpen(true);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingItem) {
        const path = updatePath
          ? updatePath(editingItem)
          : `${endpoint}/${editingItem.id}`;
        const payload = buildEditPayload
          ? buildEditPayload(values, editingItem)
          : buildPayload(values);
        await updateResource(path, payload);
        notify("Modifiche salvate con successo.", "success");
      } else {
        const created = await createResource<Record<string, unknown>, TItem>(
          endpoint,
          buildPayload(values),
        );
        onCreated?.(created, values);
        notify("Elemento creato con successo.", "success");
      }
      closeForm();
      await load(page);
    } catch (saveError) {
      const message =
        saveError instanceof Error ? saveError.message : "Impossibile salvare.";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    const item = pendingDelete;

    setDeleting(true);
    setError(null);
    try {
      await deleteResource(
        updatePath ? updatePath(item) : `${endpoint}/${item.id}`,
      );
      if (editingItem?.id === item.id) closeForm();
      setPendingDelete(null);
      notify("Elemento eliminato.", "success");
      await load(page);
    } catch (deleteError) {
      const message =
        deleteError instanceof Error
          ? deleteError.message
          : "Impossibile eliminare.";
      setError(message);
      notify(message, "error");
    } finally {
      setDeleting(false);
    }
  }

  const action = canCreate ? (
    <Button
      onClick={() => {
        if (open) {
          closeForm();
        } else {
          setEditingItem(null);
          setValues(emptyValues);
          setOpen(true);
        }
      }}
    >
      {open ? (
        <X className="mr-2 h-4 w-4" />
      ) : (
        <Plus className="mr-2 h-4 w-4" />
      )}
      {open ? "Chiudi" : actionLabel}
    </Button>
  ) : undefined;

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return items;
    return items.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(normalized),
    );
  }, [items, query]);

  const rows = filteredItems.map((item) => {
    const actionButtons =
      canEdit || canDelete ? (
        <div className="flex items-center justify-end gap-1">
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Modifica"
              onClick={() => startEdit(item)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Elimina"
              onClick={() => setPendingDelete(item)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      ) : null;

    return mapRow(item, actionButtons);
  });

  return (
    <>
      <PageHeader title={title} description={description} action={action} />
      {open && (
        <Card className="mb-6 p-4">
          {editingItem && (
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <p className="text-sm font-semibold">Modifica</p>
              <Button variant="ghost" size="sm" onClick={closeForm}>
                <X className="mr-1 h-4 w-4" />
                Annulla
              </Button>
            </div>
          )}
          <form
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            onSubmit={submit}
          >
            {activeFields.map((field) => (
              <label key={field.name} className="block space-y-2">
                <span className="text-sm font-medium">{field.label}</span>
                {field.type === "select" ? (
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                    value={values[field.name] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.name]: event.target.value,
                      }))
                    }
                    required={field.required}
                  >
                    <option value="">Seleziona...</option>
                    {(field.options ?? []).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    type={field.type ?? "text"}
                    value={values[field.name] ?? ""}
                    min={field.min}
                    step={field.step}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.name]: event.target.value,
                      }))
                    }
                    required={field.required}
                  />
                )}
              </label>
            ))}
            <div className="flex items-end">
              <Button className="w-full" disabled={saving}>
                {saving
                  ? "Salvataggio..."
                  : editingItem
                    ? "Salva modifiche"
                    : actionLabel}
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
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative block w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Cerca"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                {filteredItems.length} di {items.length}
                {serverPaginated && total > items.length ? ` (${total} totali)` : ""}
              </p>
              {exportRows && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filteredItems.length === 0}
                  onClick={() =>
                    downloadCsv(
                      exportFilename ?? `${title.toLowerCase()}.csv`,
                      exportRows(filteredItems),
                    )
                  }
                >
                  <Download className="mr-2 h-4 w-4" />
                  CSV
                </Button>
              )}
            </div>
          </div>
          <DataTable columns={[...columns, ""]} rows={rows} />
          {serverPaginated && total > pageSize && (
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
        title="Eliminare questo elemento?"
        description={deleteDescription}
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

export function useResourceOptions<TItem>(
  endpoint: string,
  map: (item: TItem) => FieldOption,
) {
  const [options, setOptions] = useState<FieldOption[]>([]);

  useEffect(() => {
    async function loadOptions() {
      const target = endpoint.includes("?")
        ? endpoint
        : `${endpoint}?page=1&pageSize=100`;
      try {
        const response = await listResource<TItem & { id: string }>(target);
        setOptions(response.data.map(map));
      } catch {
        try {
          const response = await listArrayResource<TItem>(endpoint);
          setOptions(response.map(map));
        } catch {
          setOptions([]);
        }
      }
    }

    void loadOptions();
  }, [endpoint]);

  return options;
}

export function toCents(value: string) {
  return Math.round(Number(value || "0") * 100);
}

export function fromCents(value: number) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(value / 100);
}

export function isoDate(value: string | Date | null | undefined) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("it-IT");
}

export function isoDateTime(value: string | Date | null | undefined) {
  if (!value) return "";
  return new Date(value).toLocaleString("it-IT", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

export function toDateInputValue(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toDateTimeLocalValue(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
