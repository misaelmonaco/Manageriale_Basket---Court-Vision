"use client";

import { KeyRound } from "lucide-react";
import Link from "next/link";
import {
  ResourceManager,
  isoDate,
  toDateInputValue,
  useResourceOptions,
} from "@/components/resource-manager";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { updateUserPassword } from "@/lib/api";
import { readToken } from "@/lib/session";

type Team = { id: string; name: string; season: string };
type Player = {
  id: string;
  teamId: string | null;
  birthDate: string;
  jerseyNumber: number | null;
  medicalExpiresAt: string | null;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  team: { name: string } | null;
};

export default function PlayersPage() {
  const { notify } = useToast();
  const teams = useResourceOptions<Team>("/teams", (team) => ({
    value: team.id,
    label: `${team.name} (${team.season})`,
  }));

  async function changePassword(player: Player) {
    if (!player.user) return;
    const password = window.prompt(
      `Nuova password per ${player.user.firstName} ${player.user.lastName}`,
    );
    if (!password) return;
    try {
      await updateUserPassword(player.user.id, password);
      notify("Password aggiornata con successo.", "success");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Impossibile aggiornare la password.",
        "error",
      );
    }
  }

  return (
    <ResourceManager<Player>
      title="Giocatori"
      description="Anagrafica atleti, collegamenti genitori, scadenze mediche e assegnazione squadre."
      actionLabel="Nuovo giocatore"
      endpoint="/players"
      exportFilename="giocatori.csv"
      columns={["Nome", "Email", "Squadra", "Data di nascita", "Maglia"]}
      createAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
      deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
      fields={[
        { name: "firstName", label: "Nome", required: true },
        { name: "lastName", label: "Cognome" },
        { name: "username", label: "Username" },
        { name: "email", label: "Email", type: "email", required: true },
        {
          name: "password",
          label: "Password",
          type: "password",
          required: true,
        },
        {
          name: "birthDate",
          label: "Data di nascita",
          type: "date",
          required: true,
        },
        { name: "teamId", label: "Squadra", type: "select", options: teams },
        { name: "jerseyNumber", label: "Maglia", type: "number", min: 0 },
      ]}
      editFields={[
        {
          name: "birthDate",
          label: "Data di nascita",
          type: "date",
          required: true,
        },
        { name: "teamId", label: "Squadra", type: "select", options: teams },
        { name: "jerseyNumber", label: "Maglia", type: "number", min: 0 },
        {
          name: "medicalExpiresAt",
          label: "Scadenza visita medica",
          type: "date",
        },
      ]}
      editInitialValues={(player) => ({
        birthDate: toDateInputValue(player.birthDate),
        teamId: player.teamId ?? "",
        jerseyNumber:
          player.jerseyNumber !== null ? String(player.jerseyNumber) : "",
        medicalExpiresAt: toDateInputValue(player.medicalExpiresAt),
      })}
      buildEditPayload={(values) => ({
        teamId: values.teamId ? values.teamId : null,
        birthDate: values.birthDate
          ? new Date(values.birthDate).toISOString()
          : undefined,
        jerseyNumber:
          values.jerseyNumber !== "" ? Number(values.jerseyNumber) : null,
        medicalExpiresAt: values.medicalExpiresAt
          ? new Date(values.medicalExpiresAt).toISOString()
          : null,
      })}
      buildPayload={(values) => ({
        ...Object.fromEntries(
          Object.entries(values).filter(([, value]) => value !== ""),
        ),
        organizationSlug: readToken("selectedOrganizationSlug") || undefined,
        jerseyNumber: values.jerseyNumber
          ? Number(values.jerseyNumber)
          : undefined,
      })}
      mapRow={(player, actions) => [
        <Link
          key="player"
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`/dashboard/players/${player.id}`}
        >
          {player.user
            ? `${player.user.firstName} ${player.user.lastName}`
            : "Non assegnato"}
        </Link>,
        player.user?.email ?? "",
        player.team?.name ?? "",
        isoDate(player.birthDate),
        player.jerseyNumber ?? "",
        <div key="actions" className="flex items-center justify-end gap-1">
          {player.user && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cambia password"
              onClick={() => void changePassword(player)}
            >
              <KeyRound className="h-4 w-4" />
            </Button>
          )}
          {actions}
        </div>,
      ]}
      exportRows={(players) =>
        players.map((player) => ({
          Nome: player.user
            ? `${player.user.firstName} ${player.user.lastName}`
            : "Non assegnato",
          Email: player.user?.email ?? "",
          Squadra: player.team?.name ?? "",
          "Data di nascita": isoDate(player.birthDate),
          Maglia: player.jerseyNumber ?? "",
        }))
      }
    />
  );
}
