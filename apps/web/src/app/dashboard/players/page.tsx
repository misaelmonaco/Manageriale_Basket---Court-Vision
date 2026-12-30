"use client";

import { Check, Copy, KeyRound, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  ResourceManager,
  isoDate,
  toDateInputValue,
  useResourceOptions,
} from "@/components/resource-manager";
import { AccountStatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
    username: string | null;
    firstName: string;
    lastName: string;
    email: string | null;
    mustCompleteOnboarding?: boolean;
    emailVerifiedAt?: string | null;
  } | null;
  team: { name: string } | null;
};

type CreatedCredentials = {
  name: string;
  username: string;
  password: string;
};

export default function PlayersPage() {
  const { notify } = useToast();
  const [createdCredentials, setCreatedCredentials] =
    useState<CreatedCredentials | null>(null);
  const [copied, setCopied] = useState(false);

  const teams = useResourceOptions<Team>("/teams", (team) => ({
    value: team.id,
    label: `${team.name} (${team.season})`,
  }));

  async function copyCredentials() {
    if (!createdCredentials) return;
    const text = `Username: ${createdCredentials.username}\nPassword temporanea: ${createdCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify("Credenziali copiate negli appunti.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("Impossibile copiare automaticamente. Seleziona il testo.", "error");
    }
  }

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
    <>
      {createdCredentials && (
        <Card className="mb-6 border-emerald-200 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-100">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                Profilo giocatore creato per {createdCredentials.name}
              </p>
              <p className="text-emerald-900/80 dark:text-emerald-200/80">
                Consegna queste credenziali temporanee: al primo accesso dovrà confermare username, cambiare password e inserire la propria email.
              </p>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs">
                <span>
                  Username: <strong>{createdCredentials.username}</strong>
                </span>
                <span>
                  Password: <strong>{createdCredentials.password}</strong>
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"
                onClick={() => void copyCredentials()}
              >
                {copied ? (
                  <Check className="mr-1.5 h-4 w-4" />
                ) : (
                  <Copy className="mr-1.5 h-4 w-4" />
                )}
                {copied ? "Copiate" : "Copia"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Chiudi avviso credenziali"
                onClick={() => setCreatedCredentials(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
      <ResourceManager<Player>
        title="Giocatori"
        description="Anagrafica atleti, collegamenti genitori, scadenze mediche e assegnazione squadre."
        actionLabel="Nuovo giocatore"
        endpoint="/players"
        exportFilename="giocatori.csv"
        columns={[
          "Nome",
          "Username",
          "Email",
          "Stato account",
          "Squadra",
          "Data di nascita",
          "Maglia",
        ]}
        createAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
        editAllowedRoles={["SUPER_ADMIN", "DIRECTOR", "COACH"]}
        deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
        deleteDescription="Verranno eliminati anche il suo account di accesso, i pagamenti e i documenti che ha caricato. Questa operazione non può essere annullata."
        fields={[
          { name: "firstName", label: "Nome", required: true },
          { name: "lastName", label: "Cognome" },
          {
            name: "username",
            label: "Username",
            placeholder: "mario.rossi",
            required: true,
          },
          {
            name: "password",
            label: "Password temporanea",
            type: "password",
            placeholder: "Almeno 8 caratteri",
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
        onCreated={(created, submitted) => {
          setCopied(false);
          setCreatedCredentials({
            name: [submitted.firstName, submitted.lastName]
              .filter(Boolean)
              .join(" "),
            username: created.user?.username ?? submitted.username ?? "",
            password: submitted.password ?? "",
          });
        }}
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
          player.user?.username ?? "-",
          player.user?.email ?? "Da inserire al primo accesso",
          player.user ? (
            <AccountStatusBadge
              key="status"
              mustCompleteOnboarding={player.user.mustCompleteOnboarding}
              emailVerifiedAt={player.user.emailVerifiedAt}
            />
          ) : (
            "-"
          ),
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
            Username: player.user?.username ?? "",
            Email: player.user?.email ?? "",
            Stato: player.user?.mustCompleteOnboarding
              ? "Primo accesso in attesa"
              : player.user?.emailVerifiedAt
                ? "Attivo"
                : "Email da confermare",
            Squadra: player.team?.name ?? "",
            "Data di nascita": isoDate(player.birthDate),
            Maglia: player.jerseyNumber ?? "",
          }))
        }
      />
    </>
  );
}
