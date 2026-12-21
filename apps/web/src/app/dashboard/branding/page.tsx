"use client";

import { Palette, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, clientAuth, type ApiPage } from "@/lib/api";
import { readToken } from "@/lib/session";

type BrandingSettings = {
  logoUrl?: string;
  primaryRgb?: string;
  accentRgb?: string;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
  settings?: Record<string, unknown> & { branding?: BrandingSettings };
};

function isSuperAdmin() {
  return readToken("role") === "SUPER_ADMIN";
}

function currentOrganizationId() {
  return isSuperAdmin()
    ? readToken("selectedOrganizationId") || ""
    : readToken("organizationId") || "";
}

function storeSelectedOrganization(org: Organization) {
  try {
    localStorage.setItem("selectedOrganizationId", org.id);
    localStorage.setItem("selectedOrganizationSlug", org.slug);
    localStorage.setItem("selectedOrganizationName", org.name);
  } catch {
    // Ignore blocked storage in restricted browser modes.
  }
}

function normalizeRgb(value: string) {
  return value.trim().replace(/\s+/g, "");
}

function validRgb(value: string) {
  const parts = normalizeRgb(value).split(",").map(Number);
  return (
    parts.length === 3 &&
    parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
  );
}

function logoFromFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Seleziona un file immagine."));
      return;
    }
    if (file.size > 600_000) {
      reject(new Error("L'immagine del logo deve pesare al massimo 600 KB."));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error("Impossibile leggere il file del logo."));
    reader.readAsDataURL(file);
  });
}

export default function BrandingPage() {
  const { notify } = useToast();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [form, setForm] = useState({
    logoUrl: "",
    primaryRgb: "220,60,45",
    accentRgb: "40,120,200",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const superAdmin = isSuperAdmin();

  async function loadOrganization(id: string) {
    if (!id) {
      setOrganization(null);
      return;
    }

    const detail = await apiFetch<Organization>(
      `/organizations/${id}/branding`,
      clientAuth(),
    );
    const branding = detail.settings?.branding ?? {};
    setOrganization(detail);
    setForm({
      logoUrl: branding.logoUrl ?? "",
      primaryRgb: branding.primaryRgb ?? "220,60,45",
      accentRgb: branding.accentRgb ?? "40,120,200",
    });
  }

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const initialId = currentOrganizationId();
        setOrganizationId(initialId);

        if (superAdmin) {
          const response = await apiFetch<ApiPage<Organization>>(
            "/organizations?page=1&pageSize=100",
            clientAuth(),
          );
          setOrganizations(response.data);
        }

        if (initialId) await loadOrganization(initialId);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Impossibile caricare il branding.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      if (!organizationId) throw new Error("Seleziona prima una società.");
      if (!validRgb(form.primaryRgb) || !validRgb(form.accentRgb)) {
        throw new Error(
          "Usa il formato RGB es. 220,60,45 con valori tra 0 e 255.",
        );
      }

      const settings = {
        ...(organization?.settings ?? {}),
        branding: {
          logoUrl: form.logoUrl.trim() || undefined,
          primaryRgb: normalizeRgb(form.primaryRgb),
          accentRgb: normalizeRgb(form.accentRgb),
        },
      };

      await apiFetch(`/organizations/${organizationId}/settings`, {
        ...clientAuth(),
        method: "PATCH",
        body: JSON.stringify(settings),
      });

      if (organization) storeSelectedOrganization(organization);
      await loadOrganization(organizationId);
      window.dispatchEvent(new Event("branding-updated"));
      setSaved(true);
      notify("Branding salvato con successo.", "success");
    } catch (saveError) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "Impossibile salvare il branding.";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Branding"
        description="Imposta logo della società e colori dell'interfaccia in formato RGB."
      />
      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
          <Card className="p-4">
            <div className="grid gap-4 md:grid-cols-2">
              {superAdmin && (
                <label className="block space-y-2 md:col-span-2">
                  <span className="text-sm font-medium">Società</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                    value={organizationId}
                    onChange={(event) => {
                      const id = event.target.value;
                      setOrganizationId(id);
                      const selected = organizations.find(
                        (item) => item.id === id,
                      );
                      if (selected) storeSelectedOrganization(selected);
                      void loadOrganization(id);
                    }}
                  >
                    <option value="">Seleziona società...</option>
                    {organizations.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block space-y-2 md:col-span-2">
                <span className="text-sm font-medium">URL logo</span>
                <Input
                  value={form.logoUrl}
                  placeholder="https://example.com/logo.png"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      logoUrl: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="block space-y-2 md:col-span-2">
                <span className="text-sm font-medium">
                  Carica logo (max 600 KB)
                </span>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    try {
                      const logoUrl = await logoFromFile(file);
                      setForm((current) => ({ ...current, logoUrl }));
                      setError(null);
                    } catch (uploadError) {
                      const message =
                        uploadError instanceof Error
                          ? uploadError.message
                          : "Impossibile caricare il logo.";
                      setError(message);
                      notify(message, "error");
                    }
                  }}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Colore primario RGB</span>
                <Input
                  value={form.primaryRgb}
                  placeholder="220,60,45"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      primaryRgb: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">
                  Colore secondario RGB
                </span>
                <Input
                  value={form.accentRgb}
                  placeholder="40,120,200"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      accentRgb: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            {error && <p className="mt-4 text-sm text-primary">{error}</p>}
            {saved && (
              <p className="mt-4 text-sm text-emerald-700">
                Branding salvato.
              </p>
            )}

            <div className="mt-6">
              <Button onClick={() => void save()} disabled={saving}>
                <Save className="mr-2 h-4 w-4" />
                {saving ? "Salvataggio..." : "Salva branding"}
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <p className="mb-3 text-sm font-medium">Anteprima</p>
            <div className="rounded-md border border-border p-4">
              {form.logoUrl ? (
                <img
                  src={form.logoUrl}
                  alt="Anteprima logo"
                  className="mb-4 max-h-16 max-w-full object-contain"
                />
              ) : (
                <div className="mb-4 flex h-16 items-center gap-2 text-sm text-muted-foreground">
                  <Palette className="h-5 w-5" />
                  Nessun logo
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div
                  className="rounded-md p-3 text-white"
                  style={{
                    backgroundColor: validRgb(form.primaryRgb)
                      ? `rgb(${normalizeRgb(form.primaryRgb)})`
                      : "rgb(220,60,45)",
                  }}
                >
                  Primario
                </div>
                <div
                  className="rounded-md p-3 text-white"
                  style={{
                    backgroundColor: validRgb(form.accentRgb)
                      ? `rgb(${normalizeRgb(form.accentRgb)})`
                      : "rgb(40,120,200)",
                  }}
                >
                  Secondario
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
