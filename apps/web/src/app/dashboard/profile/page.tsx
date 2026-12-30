"use client";

import { KeyRound, User } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { clearSession, redirectToLogin } from "@/lib/session";
import { apiFetch, clientAuth, updateOwnPassword } from "@/lib/api";

type Profile = {
  id: string;
  organizationId: string | null;
  email: string | null;
  username: string | null;
  firstName: string;
  lastName: string;
  role: string;
  organization: { name: string; slug: string } | null;
};

export default function ProfilePage() {
  const { notify } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        setProfile(await apiFetch<Profile>("/auth/me", clientAuth()));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Impossibile caricare il profilo.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (password !== confirmPassword) {
      const message = "La conferma password non coincide.";
      setError(message);
      notify(message, "error");
      return;
    }

    setSaving(true);
    try {
      await updateOwnPassword(currentPassword, password);
      setCurrentPassword("");
      setPassword("");
      setConfirmPassword("");
      const message =
        "Password aggiornata. Accedi di nuovo con quella nuova.";
      setSuccess(message);
      notify(message, "success");
      // Every session has just been closed, this one included.
      setTimeout(() => {
        clearSession();
        redirectToLogin();
      }, 2000);
    } catch (saveError) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "Password non aggiornata.";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Profilo"
        description="Dettagli account e sicurezza."
      />
      {loading && <TableSkeleton rows={3} />}
      {!loading && profile && (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <Card className="p-4">
            <div className="mb-4 flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold">Account</h2>
            </div>
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Nome</dt>
                <dd className="font-medium">
                  {profile.firstName} {profile.lastName}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-words font-medium">{profile.email ?? "-"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Username</dt>
                <dd className="font-medium">{profile.username ?? "-"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ruolo</dt>
                <dd className="font-medium">{profile.role}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Società</dt>
                <dd className="font-medium">
                  {profile.organization?.name ?? "Nessuna"}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-4">
            <div className="mb-4 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold">Cambio password</h2>
            </div>
            <form className="space-y-4" onSubmit={submit}>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Password attuale</span>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Nuova password</span>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Conferma password</span>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  minLength={8}
                />
              </label>
              {error && <p className="text-sm text-primary">{error}</p>}
              {success && <p className="text-sm text-emerald-700">{success}</p>}
              <Button className="w-full sm:w-auto" disabled={saving}>
                {saving ? "Salvataggio..." : "Aggiorna password"}
              </Button>
            </form>
          </Card>
        </div>
      )}
      {!loading && !profile && !error && (
        <Card className="p-6 text-sm text-muted-foreground">
          Nessun dato profilo disponibile
        </Card>
      )}
      {!loading && error && !profile && (
        <p className="text-sm text-primary">{error}</p>
      )}
    </>
  );
}
