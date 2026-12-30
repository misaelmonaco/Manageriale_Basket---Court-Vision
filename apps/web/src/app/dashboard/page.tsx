"use client";

import { CalendarDays, CreditCard, Euro, Shield, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { fromCents, isoDate, isoDateTime } from "@/components/resource-manager";
import { OverviewSkeleton } from "@/components/skeleton";
import { Card } from "@/components/ui/card";
import { apiFetch, clientAuth } from "@/lib/api";
import { readToken } from "@/lib/session";

type Role = "SUPER_ADMIN" | "DIRECTOR" | "COACH" | "PLAYER" | "PARENT";
type TeamRef = { id: string; name: string; season: string };
type Organization = {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  subscription: string;
  _count: { users: number; teams: number; players: number; coaches: number; matches: number; payments: number };
};
type Training = { id: string; title: string; startsAt: string; endsAt: string; location: string; team: TeamRef };
type Match = { id: string; opponentName: string; startsAt: string; location: string; status: string; homeTeam: TeamRef };
type Payment = { id: string; description: string; amountCents: number; dueDate: string; status: string };
type Overview =
  | { role: "SUPER_ADMIN"; totals: { organizations: number }; organizations: Organization[] }
  | {
      role: "DIRECTOR";
      totals: {
        totalPlayers: number;
        playersWithDuePayments: number;
        matches: number;
        trainings: number;
        paymentAmountCents: number;
        receivedPaymentAmountCents: number;
        pendingPaymentAmountCents: number;
        expenseAmountCents: number;
      };
      matches: Match[];
      trainings: Training[];
    }
  | { role: "COACH"; totals: { trainings: number; matches: number }; trainings: Training[]; matches: Match[] }
  | { role: "PLAYER" | "PARENT"; totals?: { trainings: number; matches: number; payments: number }; trainings: Training[]; matches: Match[]; payments: Payment[] };

function KpiCell({ label, value, icon: Icon }: { label: string; value: number | string; icon: typeof Users }) {
  return (
    <div className="p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground/70" />
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="py-4 text-sm text-muted-foreground">{children}</p>;
}

function ratioPercent(value: number, comparison: number) {
  const total = value + comparison;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
}

function FinanceMetricBar({
  title,
  primaryValue,
  secondaryValue,
  primaryLabel,
  secondaryLabel,
  icon: Icon,
  barClassName,
}: {
  title: string;
  primaryValue: number;
  secondaryValue: number;
  primaryLabel: string;
  secondaryLabel: string;
  icon: typeof Users;
  barClassName: string;
}) {
  const percent = ratioPercent(primaryValue, secondaryValue);

  return (
    <div className="p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground/70" />
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        </div>
        <span className="text-sm font-semibold tabular-nums text-foreground">{percent}%</span>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all ${barClassName}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">{primaryLabel}</p>
          <p className="mt-0.5 font-semibold tabular-nums text-foreground">{fromCents(primaryValue)}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">{secondaryLabel}</p>
          <p className="mt-0.5 font-semibold tabular-nums text-foreground">{fromCents(secondaryValue)}</p>
        </div>
      </div>
    </div>
  );
}

function EventList({ title, events, type }: { title: string; events: (Training | Match)[]; type: "training" | "match" }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-sm font-semibold text-foreground">{title}</h2>
      {events.length === 0 ? (
        <Empty>Nessun evento in programma</Empty>
      ) : (
        <div className="divide-y divide-border">
          {events.map((event) => {
            const isMatch = type === "match";
            const match = event as Match;
            const training = event as Training;
            return (
              <div key={`${type}-${event.id}`} className="py-3 text-sm first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-foreground">{isMatch ? `vs ${match.opponentName}` : training.title}</p>
                    <p className="text-xs text-muted-foreground">{isMatch ? match.homeTeam.name : training.team.name}</p>
                  </div>
                  <p className="text-xs tabular-nums text-muted-foreground">{isoDateTime(event.startsAt)}</p>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{event.location}</p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function SuperAdminOverview({ overview }: { overview: Extract<Overview, { role: "SUPER_ADMIN" }> }) {
  return (
    <>
      <Card className="mb-6 grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <KpiCell label="Società" value={overview.totals.organizations} icon={Shield} />
        <KpiCell label="Squadre" value={overview.organizations.reduce((sum, item) => sum + item._count.teams, 0)} icon={Users} />
        <KpiCell label="Giocatori" value={overview.organizations.reduce((sum, item) => sum + item._count.players, 0)} icon={Users} />
        <KpiCell label="Partite" value={overview.organizations.reduce((sum, item) => sum + item._count.matches, 0)} icon={Trophy} />
      </Card>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Società</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Slug</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Piano</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Utenti</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Squadre</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Giocatori</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">Allenatori</th>
              </tr>
            </thead>
            <tbody>
              {overview.organizations.map((organization) => (
                <tr key={organization.id} className="border-t border-border transition-colors hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">{organization.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{organization.slug}</td>
                  <td className="px-4 py-3">{organization.subscription}</td>
                  <td className="px-4 py-3 tabular-nums">{organization._count.users}</td>
                  <td className="px-4 py-3 tabular-nums">{organization._count.teams}</td>
                  <td className="px-4 py-3 tabular-nums">{organization._count.players}</td>
                  <td className="px-4 py-3 tabular-nums">{organization._count.coaches}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function DirectorOverview({ overview }: { overview: Extract<Overview, { role: "DIRECTOR" }> }) {
  return (
    <>
      <Card className="mb-6 grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <KpiCell label="Partite prossimo mese" value={overview.totals.matches} icon={Trophy} />
        <KpiCell label="Allenamenti prossimo mese" value={overview.totals.trainings} icon={CalendarDays} />
        <KpiCell label="Giocatori" value={overview.totals.totalPlayers} icon={Users} />
        <KpiCell label="Con quote aperte" value={overview.totals.playersWithDuePayments} icon={CreditCard} />
      </Card>
      <Card className="mb-6 grid divide-y divide-border xl:grid-cols-2 xl:divide-x xl:divide-y-0">
        <FinanceMetricBar
          title="Spese su pagamenti"
          primaryValue={overview.totals.expenseAmountCents}
          secondaryValue={overview.totals.paymentAmountCents}
          primaryLabel="Spese"
          secondaryLabel="Pagamenti"
          icon={Euro}
          barClassName="bg-foreground"
        />
        <FinanceMetricBar
          title="Incassato su totale"
          primaryValue={overview.totals.receivedPaymentAmountCents}
          secondaryValue={overview.totals.pendingPaymentAmountCents}
          primaryLabel="Incassato"
          secondaryLabel="Da incassare"
          icon={CreditCard}
          barClassName="bg-primary"
        />
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <EventList title="Partite prossimo mese" events={overview.matches} type="match" />
        <EventList title="Allenamenti prossimo mese" events={overview.trainings} type="training" />
      </div>
    </>
  );
}

function CoachOverview({ overview }: { overview: Extract<Overview, { role: "COACH" }> }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <EventList title="Allenamenti questa settimana" events={overview.trainings} type="training" />
      <EventList title="Prossime partite" events={overview.matches} type="match" />
    </div>
  );
}

function PlayerOverview({ overview }: { overview: Extract<Overview, { role: "PLAYER" | "PARENT" }> }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
      <div className="space-y-6">
        <EventList title="Prossime partite" events={overview.matches} type="match" />
        <EventList title="Prossimi allenamenti" events={overview.trainings} type="training" />
      </div>
      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Quote da pagare</h2>
        {overview.payments.length === 0 ? (
          <Empty>Nessuna quota da pagare</Empty>
        ) : (
          <div className="divide-y divide-border">
            {overview.payments.map((payment) => (
              <div key={payment.id} className="flex items-start justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
                <div>
                  <p className="font-medium text-foreground">{payment.description}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">Scadenza {isoDate(payment.dueDate)}</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-foreground">{fromCents(payment.amountCents)}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function titleForRole(role: Role) {
  if (role === "SUPER_ADMIN") return "Panoramica Società";
  if (role === "DIRECTOR") return "Panoramica Club";
  if (role === "COACH") return "Panoramica Allenatore";
  if (role === "PARENT") return "Panoramica Genitore";
  return "Panoramica Giocatore";
}

export default function DashboardPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        setOverview(await apiFetch<Overview>("/overview", clientAuth()));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Impossibile caricare la panoramica.");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  const role = overview?.role ?? ((readToken("role") ?? "DIRECTOR") as Role);

  return (
    <>
      <PageHeader title={titleForRole(role)} description="Riepilogo operativo per il tuo ruolo." />
      {loading && <OverviewSkeleton />}
      {error && <p className="text-sm text-[#B42318] dark:text-red-400">{error}</p>}
      {overview?.role === "SUPER_ADMIN" && <SuperAdminOverview overview={overview} />}
      {overview?.role === "DIRECTOR" && <DirectorOverview overview={overview} />}
      {overview?.role === "COACH" && <CoachOverview overview={overview} />}
      {(overview?.role === "PLAYER" || overview?.role === "PARENT") && <PlayerOverview overview={overview} />}
      {!loading && !error && !overview && (
        <Card className="p-6 text-sm text-muted-foreground">
          <Link className="text-primary underline-offset-4 hover:underline" href="/dashboard/calendar">Apri calendario</Link>
        </Card>
      )}
    </>
  );
}
