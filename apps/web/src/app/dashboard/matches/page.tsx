"use client";

import {
  ResourceManager,
  isoDateTime,
  toDateTimeLocalValue,
  useResourceOptions,
} from "@/components/resource-manager";
import { MatchStatusBadge } from "@/components/status-badge";

type Team = { id: string; name: string; season: string };
type MatchStatus = "SCHEDULED" | "PLAYED" | "CANCELLED";
type Match = {
  id: string;
  homeTeamId: string;
  opponentName: string;
  startsAt: string;
  location: string;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
  homeTeam: { name: string };
};

const statusOptions = [
  { value: "SCHEDULED", label: "Programmata" },
  { value: "PLAYED", label: "Giocata" },
  { value: "CANCELLED", label: "Annullata" },
];

export default function MatchesPage() {
  const teams = useResourceOptions<Team>("/teams", (team) => ({
    value: team.id,
    label: `${team.name} (${team.season})`,
  }));

  return (
    <ResourceManager<Match>
      title="Partite"
      description="Pianifica gare, luoghi, stati e risultati finali."
      actionLabel="Nuova partita"
      endpoint="/matches"
      columns={["Squadra", "Avversario", "Data", "Luogo", "Stato", "Risultato"]}
      createAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
      deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
      fields={[
        {
          name: "homeTeamId",
          label: "Squadra",
          type: "select",
          options: teams,
          required: true,
        },
        { name: "opponentName", label: "Avversario", required: true },
        {
          name: "startsAt",
          label: "Data e ora",
          type: "datetime-local",
          required: true,
        },
        { name: "location", label: "Luogo", required: true },
      ]}
      editFields={[
        {
          name: "homeTeamId",
          label: "Squadra",
          type: "select",
          options: teams,
          required: true,
        },
        { name: "opponentName", label: "Avversario", required: true },
        {
          name: "startsAt",
          label: "Data e ora",
          type: "datetime-local",
          required: true,
        },
        { name: "location", label: "Luogo", required: true },
        {
          name: "status",
          label: "Stato",
          type: "select",
          options: statusOptions,
          required: true,
        },
        { name: "homeScore", label: "Punti casa", type: "number", min: 0 },
        { name: "awayScore", label: "Punti ospiti", type: "number", min: 0 },
      ]}
      editInitialValues={(match) => ({
        homeTeamId: match.homeTeamId,
        opponentName: match.opponentName,
        startsAt: toDateTimeLocalValue(match.startsAt),
        location: match.location,
        status: match.status,
        homeScore: match.homeScore !== null ? String(match.homeScore) : "",
        awayScore: match.awayScore !== null ? String(match.awayScore) : "",
      })}
      buildEditPayload={(values) => ({
        homeTeamId: values.homeTeamId,
        opponentName: values.opponentName,
        startsAt: new Date(values.startsAt ?? "").toISOString(),
        location: values.location,
        status: values.status,
        homeScore: values.homeScore !== "" ? Number(values.homeScore) : null,
        awayScore: values.awayScore !== "" ? Number(values.awayScore) : null,
      })}
      buildPayload={(values) => ({
        ...values,
        startsAt: new Date(values.startsAt ?? "").toISOString(),
      })}
      mapRow={(match, actions) => [
        match.homeTeam.name,
        match.opponentName,
        isoDateTime(match.startsAt),
        match.location,
        <MatchStatusBadge key="status" status={match.status} />,
        match.homeScore !== null && match.awayScore !== null
          ? `${match.homeScore} - ${match.awayScore}`
          : "-",
        actions,
      ]}
    />
  );
}
