"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AttendanceButtons } from "@/components/attendance-buttons";
import { isoDateTime } from "@/components/resource-manager";
import { listArrayResource } from "@/lib/api";
import { ATTENDANCE_CHANGED } from "@/lib/attendance";
import { readToken } from "@/lib/session";

type PendingTraining = {
  id: string;
  title: string;
  startsAt: string;
  location: string;
  team: { name: string };
};

const SHOWN = 3;

/** Stays on every page, with no way to dismiss it, until the player has answered. */
export function AttendanceReminder() {
  const pathname = usePathname();
  const [pending, setPending] = useState<PendingTraining[]>([]);

  useEffect(() => {
    if (readToken("role") !== "PLAYER") return;
    let current = true;
    const load = () =>
      listArrayResource<PendingTraining>("/trainings/pending-attendance")
        .then((items) => {
          if (current) setPending(items);
        })
        .catch(() => {
          // The calendar still allows answering, and shows its own errors.
        });
    void load();
    window.addEventListener(ATTENDANCE_CHANGED, load);
    return () => {
      current = false;
      window.removeEventListener(ATTENDANCE_CHANGED, load);
    };
  }, [pathname]);

  if (pending.length === 0) return null;

  return (
    <section
      aria-labelledby="attendance-reminder"
      className="mb-6 rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-100"
    >
      <h2 id="attendance-reminder" className="text-sm font-semibold">
        {pending.length === 1
          ? "Devi rispondere a un allenamento"
          : `Devi rispondere a ${pending.length} allenamenti`}
      </h2>
      <ul className="mt-3 space-y-3">
        {pending.slice(0, SHOWN).map((training) => (
          <li
            key={training.id}
            className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="break-words font-medium">
                {training.title} - {training.team.name}
              </p>
              <p className="text-xs">
                {isoDateTime(training.startsAt)} - {training.location}
              </p>
            </div>
            <div className="text-foreground">
              <AttendanceButtons trainingId={training.id} title={training.title} />
            </div>
          </li>
        ))}
      </ul>
      {pending.length > SHOWN && (
        <p className="mt-3 text-xs">
          Gli altri compariranno dopo queste risposte.
        </p>
      )}
    </section>
  );
}
