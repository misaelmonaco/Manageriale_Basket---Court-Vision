"use client";

import Link from "next/link";
import { ResourceManager } from "@/components/resource-manager";
import { readToken } from "@/lib/session";

type Team = {
  id: string;
  name: string;
  category: string;
  season: string;
  _count?: { players: number; coaches: number };
};

export default function TeamsPage() {
  return (
    <ResourceManager<Team>
      title="Squadre"
      description="Gestisci roster, categorie, stagioni e assegnazioni allenatori."
      actionLabel="Nuova squadra"
      endpoint="/teams"
      exportFilename="squadre.csv"
      columns={["Squadra", "Categoria", "Stagione", "Giocatori", "Allenatori"]}
      createAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
      deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
      fields={[
        { name: "name", label: "Squadra", required: true },
        {
          name: "category",
          label: "Categoria",
          required: true,
          placeholder: "Under 18",
        },
        {
          name: "season",
          label: "Stagione",
          required: true,
          placeholder: "2026",
        },
      ]}
      editFields={[
        { name: "name", label: "Squadra", required: true },
        {
          name: "category",
          label: "Categoria",
          required: true,
          placeholder: "Under 18",
        },
        {
          name: "season",
          label: "Stagione",
          required: true,
          placeholder: "2026",
        },
      ]}
      editInitialValues={(team) => ({
        name: team.name,
        category: team.category,
        season: team.season,
      })}
      buildEditPayload={(values) => ({
        name: values.name,
        category: values.category,
        season: values.season,
      })}
      buildPayload={(values) => ({
        ...Object.fromEntries(
          Object.entries(values).filter(([, value]) => value !== ""),
        ),
        organizationSlug: readToken("selectedOrganizationSlug") || undefined,
      })}
      mapRow={(team, actions) => [
        <Link
          key="team"
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`/dashboard/teams/${team.id}`}
        >
          {team.name}
        </Link>,
        team.category,
        team.season,
        String(team._count?.players ?? 0),
        String(team._count?.coaches ?? 0),
        actions,
      ]}
      exportRows={(teams) =>
        teams.map((team) => ({
          Squadra: team.name,
          Categoria: team.category,
          Stagione: team.season,
          Giocatori: team._count?.players ?? 0,
          Allenatori: team._count?.coaches ?? 0,
        }))
      }
    />
  );
}
