"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { type AttendanceStatus, setAttendance } from "@/lib/attendance";

const choices = [
  { status: "PRESENT", label: "Presente", icon: Check },
  { status: "ABSENT", label: "Assente", icon: X },
] as const;

export function AttendanceButtons({
  trainingId,
  title,
  value = null,
}: {
  trainingId: string;
  title: string;
  value?: AttendanceStatus | null;
}) {
  const { notify } = useToast();
  const [saving, setSaving] = useState(false);

  async function answer(status: AttendanceStatus) {
    setSaving(true);
    try {
      await setAttendance(trainingId, status);
      notify(
        status === "PRESENT" ? "Presenza confermata." : "Assenza comunicata.",
        "success",
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Impossibile inviare la risposta.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="group" aria-label={`Presenza a ${title}`} className="flex shrink-0 gap-2">
      {choices.map(({ status, label, icon: Icon }) => (
        <Button
          key={status}
          type="button"
          size="sm"
          variant={value === status ? "default" : "outline"}
          aria-pressed={value === status}
          disabled={saving}
          onClick={() => void answer(status)}
        >
          <Icon className="mr-1 h-4 w-4" />
          {label}
        </Button>
      ))}
    </div>
  );
}
