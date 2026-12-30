"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, Pencil, Trash2, X } from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AttendanceButtons } from "@/components/attendance-buttons";
import { type AttendanceCounts, AttendanceSummary } from "@/components/attendance-summary";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import {
  isoDateTime,
  toDateTimeLocalValue,
  useResourceOptions,
} from "@/components/resource-manager";
import { TableSkeleton } from "@/components/skeleton";
import { MatchStatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createResource,
  deleteResource,
  listAllResource,
  updateResource,
} from "@/lib/api";
import { ATTENDANCE_CHANGED, type AttendanceStatus } from "@/lib/attendance";
import { readToken } from "@/lib/session";

type Team = { id: string; name: string; season: string };
type MatchStatus = "SCHEDULED" | "PLAYED" | "CANCELLED";
type Training = {
  id: string;
  teamId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  notes: string | null;
  team: { name: string };
  /** Only for players: their own answer. */
  myAttendance?: AttendanceStatus | null;
  /** Only for the staff. */
  attendance?: AttendanceCounts;
};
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

type CalendarEditing = { kind: "training" | "match"; id: string } | null;
type PendingDelete = { path: string; id: string; label: string } | null;

const eventTypes = [
  { value: "training", label: "Allenamento" },
  { value: "match", label: "Partita" },
];

const statusOptions: { value: MatchStatus; label: string }[] = [
  { value: "SCHEDULED", label: "Programmata" },
  { value: "PLAYED", label: "Giocata" },
  { value: "CANCELLED", label: "Annullata" },
];

const emptyForm = {
  teamId: "",
  title: "",
  opponentName: "",
  startsAt: "",
  endsAt: "",
  location: "",
  notes: "",
  status: "SCHEDULED" as MatchStatus,
  homeScore: "",
  awayScore: "",
};

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(month: Date, amount: number) {
  return new Date(month.getFullYear(), month.getMonth() + amount, 1);
}

function canEditCalendar() {
  return ["SUPER_ADMIN", "DIRECTOR", "COACH"].includes(readToken("role") ?? "");
}

export default function CalendarPage() {
  const { notify } = useToast();
  const teams = useResourceOptions<Team>("/teams", (team) => ({
    value: team.id,
    label: `${team.name} (${team.season})`,
  }));
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [eventType, setEventType] = useState<"training" | "match">("training");
  const [editing, setEditing] = useState<CalendarEditing>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const latestLoad = useRef(0);
  const editable = canEditCalendar();
  const monthLabel = month.toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });

  const load = useCallback(async (quiet = false) => {
    // Changing month quickly must not let an older answer overwrite a newer one.
    const request = ++latestLoad.current;
    const range = `from=${month.toISOString()}&to=${addMonths(month, 1).toISOString()}`;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const [trainingItems, matchItems] = await Promise.all([
        listAllResource<Training>(`/trainings?${range}`),
        listAllResource<Match>(`/matches?${range}`),
      ]);
      if (request !== latestLoad.current) return;
      setTrainings(trainingItems);
      setMatches(matchItems);
    } catch (loadError) {
      if (request !== latestLoad.current) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossibile caricare il calendario.",
      );
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
    const refresh = () => void load(true);
    window.addEventListener(ATTENDANCE_CHANGED, refresh);
    return () => window.removeEventListener(ATTENDANCE_CHANGED, refresh);
  }, [load]);

  function cancelEdit() {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
  }

  function startEditTraining(training: Training) {
    setEditing({ kind: "training", id: training.id });
    setEventType("training");
    setForm({
      ...emptyForm,
      teamId: training.teamId,
      title: training.title,
      startsAt: toDateTimeLocalValue(training.startsAt),
      endsAt: toDateTimeLocalValue(training.endsAt),
      location: training.location,
      notes: training.notes ?? "",
    });
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startEditMatch(match: Match) {
    setEditing({ kind: "match", id: match.id });
    setEventType("match");
    setForm({
      ...emptyForm,
      teamId: match.homeTeamId,
      opponentName: match.opponentName,
      startsAt: toDateTimeLocalValue(match.startsAt),
      location: match.location,
      status: match.status,
      homeScore: match.homeScore !== null ? String(match.homeScore) : "",
      awayScore: match.awayScore !== null ? String(match.awayScore) : "",
    });
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (eventType === "training") {
      const startsDate = new Date(form.startsAt);
      const endsDate = new Date(form.endsAt || form.startsAt);
      if (endsDate.getTime() <= startsDate.getTime()) {
        const message =
          "L'orario di fine allenamento deve essere successivo all'inizio.";
        setError(message);
        notify(message, "error");
        return;
      }
    }

    setSaving(true);
    try {
      if (eventType === "training") {
        const startsAt = new Date(form.startsAt).toISOString();
        const endsAt = new Date(form.endsAt || form.startsAt).toISOString();
        if (editing?.kind === "training") {
          await updateResource(`/trainings/${editing.id}`, {
            teamId: form.teamId,
            title: form.title,
            startsAt,
            endsAt,
            location: form.location,
            notes: form.notes,
          });
          notify("Allenamento aggiornato.", "success");
        } else {
          await createResource("/trainings", {
            teamId: form.teamId,
            title: form.title,
            startsAt,
            endsAt,
            location: form.location,
            notes: form.notes || undefined,
          });
          notify(
            startsAt > new Date().toISOString()
              ? "Allenamento aggiunto: la squadra riceverà l'avviso."
              : "Allenamento aggiunto al calendario.",
            "success",
          );
        }
      } else {
        const startsAt = new Date(form.startsAt).toISOString();
        if (editing?.kind === "match") {
          await updateResource(`/matches/${editing.id}`, {
            homeTeamId: form.teamId,
            opponentName: form.opponentName,
            startsAt,
            location: form.location,
            status: form.status,
            homeScore: form.homeScore !== "" ? Number(form.homeScore) : null,
            awayScore: form.awayScore !== "" ? Number(form.awayScore) : null,
          });
          notify("Partita aggiornata.", "success");
        } else {
          await createResource("/matches", {
            homeTeamId: form.teamId,
            opponentName: form.opponentName,
            startsAt,
            location: form.location,
          });
          notify("Partita aggiunta al calendario.", "success");
        }
      }
      // Show the month of the saved event, or it would seem to have vanished.
      const savedMonth = monthStart(new Date(form.startsAt));
      cancelEdit();
      if (savedMonth.getTime() === month.getTime()) await load();
      else setMonth(savedMonth);
    } catch (saveError) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "Impossibile salvare l'evento.";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteResource(pendingDelete.path);
      if (editing?.id === pendingDelete.id) cancelEdit();
      setPendingDelete(null);
      notify("Evento eliminato.", "success");
      await load();
    } catch (deleteError) {
      const message =
        deleteError instanceof Error
          ? deleteError.message
          : "Impossibile eliminare l'evento.";
      setError(message);
      notify(message, "error");
    } finally {
      setDeleting(false);
    }
  }

  const events = [
    ...trainings.map((training) => ({
      id: training.id,
      kind: "training" as const,
      typeLabel: "Allenamento",
      title: training.title,
      team: training.team.name,
      startsAt: training.startsAt,
      when: `${isoDateTime(training.startsAt)} - ${isoDateTime(training.endsAt)}`,
      location: training.location,
      notes: training.notes ?? "",
      training: training as Training | null,
      matchStatus: null as MatchStatus | null,
      score: null as string | null,
      deletePath: `/trainings/${training.id}`,
      onEdit: () => startEditTraining(training),
    })),
    ...matches.map((match) => ({
      id: match.id,
      kind: "match" as const,
      typeLabel: "Partita",
      title: `vs ${match.opponentName}`,
      team: match.homeTeam.name,
      startsAt: match.startsAt,
      when: isoDateTime(match.startsAt),
      location: match.location,
      notes: "",
      training: null,
      matchStatus: match.status,
      score:
        match.homeScore !== null && match.awayScore !== null
          ? `${match.homeScore} - ${match.awayScore}`
          : null,
      deletePath: `/matches/${match.id}`,
      onEdit: () => startEditMatch(match),
    })),
  ].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );

  return (
    <>
      <PageHeader
        title="Calendario"
        description="Sessioni di allenamento e partite suddivise per squadra."
      />
      {editable && (
        <Card className="mb-6 p-4">
          {editing && (
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <p className="text-sm font-semibold">
                {editing.kind === "training"
                  ? "Modifica allenamento"
                  : "Modifica partita"}
              </p>
              <Button variant="ghost" size="sm" onClick={cancelEdit}>
                <X className="mr-1 h-4 w-4" />
                Annulla
              </Button>
            </div>
          )}
          <form
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            onSubmit={submit}
          >
            <label className="block space-y-2">
              <span className="text-sm font-medium">Tipo evento</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring disabled:opacity-60"
                value={eventType}
                disabled={Boolean(editing)}
                onChange={(event) =>
                  setEventType(event.target.value as "training" | "match")
                }
              >
                {eventTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Squadra</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                value={form.teamId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    teamId: event.target.value,
                  }))
                }
                required
              >
                <option value="">Seleziona...</option>
                {teams.map((team) => (
                  <option key={team.value} value={team.value}>
                    {team.label}
                  </option>
                ))}
              </select>
            </label>
            {eventType === "training" ? (
              <label className="block space-y-2">
                <span className="text-sm font-medium">Titolo</span>
                <Input
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  required
                />
              </label>
            ) : (
              <label className="block space-y-2">
                <span className="text-sm font-medium">Avversario</span>
                <Input
                  value={form.opponentName}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      opponentName: event.target.value,
                    }))
                  }
                  required
                />
              </label>
            )}
            <label className="block space-y-2">
              <span className="text-sm font-medium">Inizio</span>
              <Input
                type="datetime-local"
                value={form.startsAt}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    startsAt: event.target.value,
                  }))
                }
                required
              />
            </label>
            {eventType === "training" && (
              <label className="block space-y-2">
                <span className="text-sm font-medium">Fine</span>
                <Input
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      endsAt: event.target.value,
                    }))
                  }
                  required
                />
              </label>
            )}
            <label className="block space-y-2">
              <span className="text-sm font-medium">Luogo</span>
              <Input
                value={form.location}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
                required
              />
            </label>
            {eventType === "training" && (
              <label className="block space-y-2">
                <span className="text-sm font-medium">Note</span>
                <Input
                  value={form.notes}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      notes: event.target.value,
                    }))
                  }
                />
              </label>
            )}
            {eventType === "match" && editing?.kind === "match" && (
              <>
                <label className="block space-y-2">
                  <span className="text-sm font-medium">Stato</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ring"
                    value={form.status}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        status: event.target.value as MatchStatus,
                      }))
                    }
                    required
                  >
                    {statusOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-medium">Punti casa</span>
                  <Input
                    type="number"
                    min={0}
                    value={form.homeScore}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        homeScore: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-medium">Punti ospiti</span>
                  <Input
                    type="number"
                    min={0}
                    value={form.awayScore}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        awayScore: event.target.value,
                      }))
                    }
                  />
                </label>
              </>
            )}
            <div className="flex items-end">
              <Button className="w-full" disabled={saving}>
                <CalendarPlus className="mr-2 h-4 w-4" />
                {saving
                  ? "Salvataggio..."
                  : editing
                    ? "Salva modifiche"
                    : "Aggiungi evento"}
              </Button>
            </div>
          </form>
        </Card>
      )}
      <div className="mb-4 flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Mese precedente"
          onClick={() => setMonth((current) => addMonths(current, -1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <p
          aria-live="polite"
          className="min-w-36 text-center text-sm font-semibold capitalize"
        >
          {monthLabel}
        </p>
        <Button
          variant="outline"
          size="icon"
          aria-label="Mese successivo"
          onClick={() => setMonth((current) => addMonths(current, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setMonth(monthStart(new Date()))}
        >
          Oggi
        </Button>
      </div>
      {error && <p className="mb-4 text-sm text-primary">{error}</p>}
      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="grid gap-3">
          {events.length === 0 && (
            <Card className="p-6 text-sm text-muted-foreground">
              Nessun evento in questo mese
            </Card>
          )}
          {events.map((event) => (
            <Card
              key={`${event.kind}-${event.id}`}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs uppercase text-muted-foreground">
                    {event.typeLabel} - {event.team}
                  </p>
                  {event.matchStatus && (
                    <MatchStatusBadge status={event.matchStatus} />
                  )}
                  {event.score && (
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">
                      {event.score}
                    </span>
                  )}
                </div>
                <h3 className="font-medium">{event.title}</h3>
                <p className="text-sm text-muted-foreground">
                  {event.when} - {event.location}
                </p>
                {event.notes && (
                  <p className="text-xs text-muted-foreground">{event.notes}</p>
                )}
                {event.training?.attendance && (
                  <AttendanceSummary
                    trainingId={event.id}
                    counts={event.training.attendance}
                  />
                )}
                {event.training?.myAttendance !== undefined &&
                  new Date(event.startsAt) <= new Date() && (
                    <p className="text-sm">
                      {event.training?.myAttendance === "PRESENT"
                        ? "Hai risposto: presente"
                        : event.training?.myAttendance === "ABSENT"
                          ? "Hai risposto: assente"
                          : "Non hai risposto"}
                    </p>
                  )}
              </div>
              {event.training?.myAttendance !== undefined &&
                new Date(event.startsAt) > new Date() && (
                  <AttendanceButtons
                    trainingId={event.id}
                    title={event.title}
                    value={event.training?.myAttendance}
                  />
                )}
              {editable && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Modifica evento"
                    onClick={event.onEdit}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Elimina evento"
                    onClick={() =>
                      setPendingDelete({
                        path: event.deletePath,
                        id: event.id,
                        label: event.title,
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Eliminare questo evento?"
        description={
          pendingDelete
            ? `Vuoi eliminare "${pendingDelete.label}" dal calendario?`
            : "Questa operazione non può essere annullata."
        }
        confirmLabel="Elimina"
        loading={deleting}
        onConfirm={() => void confirmRemove()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />
    </>
  );
}
