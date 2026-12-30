"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { fromCents, isoDate } from "@/components/resource-manager";
import { TableSkeleton } from "@/components/skeleton";
import { PaymentStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiFetch, clientAuth } from "@/lib/api";

type PaymentStatus = "DUE" | "PAID" | "OVERDUE" | "CANCELLED";
type Payment = {
  id: string;
  amountCents: number;
  dueDate: string;
  status: PaymentStatus;
};
type TeamPlayer = {
  id: string;
  /** Null when the viewer may not see this player's personal data. */
  birthDate: string | null;
  jerseyNumber: number | null;
  medicalExpiresAt: string | null;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    birthDate: string | null;
  } | null;
  payments?: Payment[];
};
type TeamDetail = {
  id: string;
  name: string;
  category: string;
  season: string;
  organization: { name: string; slug: string };
  players: TeamPlayer[];
  coaches: {
    coach: { user: { firstName: string; lastName: string; email: string } };
  }[];
  _count: {
    players: number;
    coaches: number;
    trainings: number;
    homeMatches: number;
  };
};

function playerName(player: TeamPlayer) {
  return player.user
    ? `${player.user.firstName} ${player.user.lastName}`
    : "Non assegnato";
}

function PlayerName({ player }: { player: TeamPlayer }) {
  if (!player.birthDate) return <>{playerName(player)}</>;
  return (
    <Link
      className="font-medium text-primary underline-offset-4 hover:underline"
      href={`/dashboard/players/${player.id}`}
    >
      {playerName(player)}
    </Link>
  );
}

export default function TeamDetailPage() {
  const params = useParams<{ id: string }>();
  const [team, setTeam] = useState<TeamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        setTeam(await apiFetch<TeamDetail>(`/teams/${params.id}`, clientAuth()));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Impossibile caricare la squadra.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [params.id]);

  if (loading) return <TableSkeleton />;
  if (error) return <p className="text-sm text-primary">{error}</p>;
  if (!team) return null;

  // The API leaves payments out for coaches.
  const showPayments = team.players.some((player) => player.payments);

  return (
    <>
      <PageHeader
        title={team.name}
        description={`${team.category} - ${team.season} - ${team.organization.name}`}
        action={
          <Button variant="outline" asChild>
            <Link href="/dashboard/teams">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Squadre
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Giocatori</p>
          <p className="text-2xl font-semibold">{team._count.players}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Allenatori</p>
          <p className="text-2xl font-semibold">{team._count.coaches}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Allenamenti</p>
          <p className="text-2xl font-semibold">{team._count.trainings}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Partite</p>
          <p className="text-2xl font-semibold">{team._count.homeMatches}</p>
        </Card>
      </div>

      <Card className="mb-6 p-4">
        <h2 className="mb-3 text-base font-semibold">Allenatori</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {team.coaches.map((item, index) => (
            <div
              key={index}
              className="rounded-md border border-border p-3 text-sm"
            >
              <p className="font-medium">
                {item.coach.user.firstName} {item.coach.user.lastName}
              </p>
              <p className="text-muted-foreground">{item.coach.user.email}</p>
            </div>
          ))}
          {team.coaches.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nessun allenatore assegnato
            </p>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-border p-4 sm:hidden">
          <h2 className="text-base font-semibold">Giocatori</h2>
        </div>
        <div className="space-y-3 p-4 sm:hidden">
          {team.players.length === 0 && (
            <p className="text-sm text-muted-foreground">Nessun giocatore</p>
          )}
          {team.players.map((player) => {
            const latestPayment = (player.payments ?? [])[0];
            return (
              <div
                key={player.id}
                className="rounded-md border border-border p-3 text-sm"
              >
                <PlayerName player={player} />
                <div className="mt-2 grid gap-2 text-muted-foreground">
                  <p className="break-words">{player.user?.email ?? ""}</p>
                  <p>Data di nascita: {isoDate(player.birthDate) || "-"}</p>
                  <p>Maglia: {player.jerseyNumber ?? "-"}</p>
                  <p>Scadenza visita: {isoDate(player.medicalExpiresAt) || "-"}</p>
                  {latestPayment && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span>{fromCents(latestPayment.amountCents)}</span>
                      <PaymentStatusBadge
                        status={latestPayment.status}
                        dueDate={latestPayment.dueDate}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Giocatore</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Data di nascita</th>
                <th className="px-4 py-3 font-medium">Maglia</th>
                <th className="px-4 py-3 font-medium">Scadenza visita</th>
                {showPayments && (
                  <th className="px-4 py-3 font-medium">Ultimo pagamento</th>
                )}
              </tr>
            </thead>
            <tbody>
              {team.players.length === 0 && (
                <tr>
                  <td
                    className="px-4 py-8 text-center text-muted-foreground"
                    colSpan={showPayments ? 6 : 5}
                  >
                    Nessun giocatore
                  </td>
                </tr>
              )}
              {team.players.map((player) => {
                const latestPayment = (player.payments ?? [])[0];
                return (
                  <tr key={player.id} className="border-t border-border">
                    <td className="px-4 py-3 font-medium">
                      <PlayerName player={player} />
                    </td>
                    <td className="px-4 py-3">{player.user?.email ?? "-"}</td>
                    <td className="px-4 py-3">{isoDate(player.birthDate) || "-"}</td>
                    <td className="px-4 py-3">{player.jerseyNumber ?? "-"}</td>
                    <td className="px-4 py-3">
                      {isoDate(player.medicalExpiresAt) || "-"}
                    </td>
                    {showPayments && <td className="px-4 py-3">
                      {latestPayment ? (
                        <div className="flex items-center gap-2">
                          <span>{fromCents(latestPayment.amountCents)}</span>
                          <PaymentStatusBadge
                            status={latestPayment.status}
                            dueDate={latestPayment.dueDate}
                          />
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
