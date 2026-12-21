"use client";

import { KeyRound } from "lucide-react";
import { ResourceManager } from "@/components/resource-manager";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { updateUserPassword } from "@/lib/api";
import { readToken } from "@/lib/session";

type Coach = {
  id: string;
  licenseNumber: string | null;
  user: { id: string; firstName: string; lastName: string; email: string };
  teams: unknown[];
};

export default function CoachesPage() {
  const { notify } = useToast();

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
    <ResourceManager<Coach>
      title="Allenatori"
      description="Profili allenatori, tessere federali e assegnazioni alle squadre."
      actionLabel="Nuovo allenatore"
      endpoint="/coaches"
      paginated={false}
      exportFilename="allenatori.csv"
      columns={["Nome", "Email", "Tessera", "Squadre"]}
      createAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
      deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
      transformItems={(response) =>
        Array.isArray(response) ? response : response.data
      }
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
      mapRow={(coach, actions) => [
        `${coach.user.firstName} ${coach.user.lastName}`,
        coach.user.email,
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
          Email: coach.user.email,
          Tessera: coach.licenseNumber ?? "",
          Squadre: coach.teams.length,
        }))
      }
    />
  );
}
