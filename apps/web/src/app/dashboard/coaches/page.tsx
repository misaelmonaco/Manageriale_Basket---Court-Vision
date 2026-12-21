"use client";

import { Check, Copy, KeyRound, X } from "lucide-react";
import { useState } from "react";
import { ResourceManager } from "@/components/resource-manager";
import { AccountStatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { updateUserPassword } from "@/lib/api";
import { readToken } from "@/lib/session";

type Coach = {
  id: string;
  licenseNumber: string | null;
  user: {
    id: string;
    username: string | null;
    firstName: string;
    lastName: string;
    email: string | null;
    mustCompleteOnboarding?: boolean;
    emailVerifiedAt?: string | null;
  };
  teams: unknown[];
};

type CreatedCredentials = {
  name: string;
  username: string;
  password: string;
};

export default function CoachesPage() {
  const { notify } = useToast();
  const [createdCredentials, setCreatedCredentials] =
    useState<CreatedCredentials | null>(null);
  const [copied, setCopied] = useState(false);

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

  async function changePassword(coach: Coach) {
    const password = window.prompt(
      `Nuova password per ${coach.user.firstName} ${coach.user.lastName}`,
    );
    if (!password) return;
    try {
      await updateUserPassword(coach.user.id, password);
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
                Profilo allenatore creato per {createdCredentials.name}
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
      <ResourceManager<Coach>
        title="Allenatori"
        description="Profili allenatori, tessere federali e assegnazioni alle squadre."
        actionLabel="Nuovo allenatore"
        endpoint="/coaches"
        paginated={false}
        exportFilename="allenatori.csv"
        columns={[
          "Nome",
          "Username",
          "Email",
          "Stato account",
          "Tessera",
          "Squadre",
        ]}
        createAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
        deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
        transformItems={(response) =>
          Array.isArray(response) ? response : response.data
        }
        fields={[
          { name: "firstName", label: "Nome", required: true },
          { name: "lastName", label: "Cognome" },
          {
            name: "username",
            label: "Username",
            placeholder: "luca.coach",
            required: true,
          },
          {
            name: "password",
            label: "Password temporanea",
            type: "password",
            placeholder: "Almeno 8 caratteri",
            required: true,
          },
          { name: "licenseNumber", label: "Tessera" },
        ]}
        editFields={[{ name: "licenseNumber", label: "Tessera" }]}
        editInitialValues={(coach) => ({
          licenseNumber: coach.licenseNumber ?? "",
        })}
        buildEditPayload={(values) => ({
          licenseNumber: values.licenseNumber?.trim()
            ? values.licenseNumber.trim()
            : null,
        })}
        buildPayload={(values) => ({
          ...Object.fromEntries(
            Object.entries(values).filter(([, value]) => value !== ""),
          ),
          organizationSlug: readToken("selectedOrganizationSlug") || undefined,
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
        mapRow={(coach, actions) => [
          `${coach.user.firstName} ${coach.user.lastName}`,
          coach.user.username ?? "-",
          coach.user.email ?? "Da inserire al primo accesso",
          <AccountStatusBadge
            key="status"
            mustCompleteOnboarding={coach.user.mustCompleteOnboarding}
            emailVerifiedAt={coach.user.emailVerifiedAt}
          />,
          coach.licenseNumber ?? "",
          String(coach.teams.length),
          <div key="actions" className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cambia password"
              onClick={() => void changePassword(coach)}
            >
              <KeyRound className="h-4 w-4" />
            </Button>
            {actions}
          </div>,
        ]}
        exportRows={(coaches) =>
          coaches.map((coach) => ({
            Nome: `${coach.user.firstName} ${coach.user.lastName}`,
            Username: coach.user.username ?? "",
            Email: coach.user.email ?? "",
            Stato: coach.user.mustCompleteOnboarding
              ? "Primo accesso in attesa"
              : coach.user.emailVerifiedAt
                ? "Attivo"
                : "Email da confermare",
            Tessera: coach.licenseNumber ?? "",
            Squadre: coach.teams.length,
          }))
        }
      />
    </>
  );
}
