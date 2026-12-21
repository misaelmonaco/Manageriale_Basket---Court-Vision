"use client";

import { Eye } from "lucide-react";
import { useState } from "react";
import { ResourceManager } from "@/components/resource-manager";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiFetch, clientAuth } from "@/lib/api";

type Organization = {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  subscription: string;
  settings?: Record<string, unknown>;
};

type OrganizationDetail = Organization & {
  fiscalCode: string | null;
  users: { id: string; firstName: string; lastName: string; email: string }[];
  _count: {
    users: number;
    teams: number;
    players: number;
    coaches: number;
    matches: number;
  };
  teams: {
    id: string;
    name: string;
    category: string;
    season: string;
    _count: { players: number; coaches: number; trainings: number };
  }[];
};

function directorName(organization: OrganizationDetail) {
  const director = organization.users[0];
  return director
    ? `${director.firstName} ${director.lastName}`.trim() || director.email
    : "Non assegnato";
}

export default function OrganizationsPage() {
  const [selected, setSelected] = useState<OrganizationDetail | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [detailError, setDetailError] = useState<string | null>(null);
  const { notify } = useToast();

  async function selectOrganization(organization: Organization) {
    setDetailError(null);
    try {
      localStorage.setItem("selectedOrganizationId", organization.id);
      localStorage.setItem("selectedOrganizationSlug", organization.slug);
      localStorage.setItem("selectedOrganizationName", organization.name);
    } catch {
      // Proceed even if persistence is blocked in the browser.
    }
    setSelectedSlug(organization.slug);
    window.dispatchEvent(new Event("branding-updated"));

    try {
      const detail = await apiFetch<OrganizationDetail>(
        `/organizations/${organization.id}`,
        clientAuth(),
      );
      setSelected(detail);
      notify(`Società attiva: ${organization.name}`, "info");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Impossibile caricare i dettagli della società.";
      setDetailError(message);
      notify(message, "error");
    }
  }

  return (
    <>
      <ResourceManager<Organization>
        title="Società"
        description="Crea e supervisiona le società registrate sulla piattaforma."
        actionLabel="Nuova società"
        endpoint="/organizations"
        exportFilename="societa.csv"
        columns={["Società", "Slug", "Email", "Telefono", "Piano"]}
        createAllowedRoles={["SUPER_ADMIN"]}
        deleteAllowedRoles={["SUPER_ADMIN"]}
        fields={[
          { name: "name", label: "Società", required: true },
          {
            name: "slug",
            label: "Slug",
            required: true,
            placeholder: "basket-roma",
          },
          { name: "email", label: "Email", type: "email" },
          { name: "phone", label: "Telefono" },
          { name: "subscription", label: "Piano", placeholder: "FREE" },
        ]}
        mapRow={(organization, actions) => [
          <button
            key="club"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => void selectOrganization(organization)}
          >
            {organization.name}
          </button>,
          organization.slug,
          organization.email ?? "",
          organization.phone ?? "",
          organization.subscription,
          <div key="actions" className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Dettagli"
              onClick={() => void selectOrganization(organization)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {actions}
          </div>,
        ]}
        exportRows={(organizations) =>
          organizations.map((organization) => ({
            Società: organization.name,
            Slug: organization.slug,
            Email: organization.email ?? "",
            Telefono: organization.phone ?? "",
            Piano: organization.subscription,
          }))
        }
      />

      {detailError && (
        <p className="mt-4 text-sm text-primary">{detailError}</p>
      )}
      {selected && (
        <Card className="mt-6 p-4">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase text-muted-foreground">
                Società selezionata
              </p>
              <h2 className="text-lg font-semibold">{selected.name}</h2>
              <p className="text-sm text-muted-foreground">{selected.slug}</p>
            </div>
            {selectedSlug && (
              <p className="rounded-md bg-muted px-3 py-2 text-sm">
                Slug attivo: {selectedSlug}
              </p>
            )}
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-6">
            <p>
              <span className="text-muted-foreground">Dirigente</span>
              <br />
              {directorName(selected)}
            </p>
            <p>
              <span className="text-muted-foreground">Utenti</span>
              <br />
              {selected._count.users}
            </p>
            <p>
              <span className="text-muted-foreground">Squadre</span>
              <br />
              {selected._count.teams}
            </p>
            <p>
              <span className="text-muted-foreground">Giocatori</span>
              <br />
              {selected._count.players}
            </p>
            <p>
              <span className="text-muted-foreground">Allenatori</span>
              <br />
              {selected._count.coaches}
            </p>
            <p>
              <span className="text-muted-foreground">Partite</span>
              <br />
              {selected._count.matches}
            </p>
          </div>
          {selected.teams.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="mb-3 text-sm font-semibold">Squadre</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {selected.teams.map((team) => (
                  <div
                    key={team.id}
                    className="rounded-md border border-border p-3 text-sm"
                  >
                    <p className="font-medium">{team.name}</p>
                    <p className="text-muted-foreground">
                      {team.category} - {team.season}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {team._count.players} giocatori • {team._count.coaches}{" "}
                      allenatori • {team._count.trainings} allenamenti
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
