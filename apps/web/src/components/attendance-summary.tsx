"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { listArrayResource } from "@/lib/api";
import type { AttendanceStatus } from "@/lib/attendance";

export type AttendanceCounts = { present: number; absent: number; pending: number };
type PlayerAnswer = {
  id: string;
  name: string;
  jerseyNumber: number | null;
  status: AttendanceStatus | null;
};

const groups: { status: AttendanceStatus | null; label: string }[] = [
  { status: "PRESENT", label: "Presenti" },
  { status: "ABSENT", label: "Assenti" },
  { status: null, label: "Senza risposta" },
];

/** What the staff sees: the counts, and on request who answered what. */
export function AttendanceSummary({
  trainingId,
  counts,
}: {
  trainingId: string;
  counts: AttendanceCounts;
}) {
  const [answers, setAnswers] = useState<PlayerAnswer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function toggle() {
    setOpen(!open);
    if (open) return;
    setError(null);
    try {
      setAnswers(await listArrayResource<PlayerAnswer>(`/trainings/${trainingId}/attendance`));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Impossibile caricare le presenze.",
      );
    }
  }

  return (
    <div className="pt-1 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-muted-foreground">
          Presenti {counts.present} · Assenti {counts.absent} · Senza risposta {counts.pending}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          onClick={() => void toggle()}
        >
          {open ? "Nascondi nomi" : "Vedi nomi"}
        </Button>
      </div>
      {open && error && <p className="text-primary">{error}</p>}
      {open && !error && !answers && <p className="text-muted-foreground">Caricamento...</p>}
      {open && !error && answers && (
        <dl className="mt-2 grid gap-3 sm:grid-cols-3">
          {groups.map((group) => {
            const players = answers.filter((answer) => answer.status === group.status);
            return (
              <div key={group.label}>
                <dt className="text-xs font-semibold">{group.label}</dt>
                {players.map((player) => (
                  <dd key={player.id} className="break-words">
                    {player.jerseyNumber !== null && `${player.jerseyNumber}. `}
                    {player.name || "Giocatore"}
                  </dd>
                ))}
                {players.length === 0 && <dd className="text-muted-foreground">-</dd>}
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}
