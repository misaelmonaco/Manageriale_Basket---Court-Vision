import { apiFetch, clientAuth } from "@/lib/api";

export type AttendanceStatus = "PRESENT" | "ABSENT";

/** Keeps the reminder and the calendar in step when either one is used. */
export const ATTENDANCE_CHANGED = "attendance-changed";

export async function setAttendance(trainingId: string, status: AttendanceStatus) {
  await apiFetch(`/trainings/${trainingId}/attendance`, {
    ...clientAuth(),
    method: "PUT",
    body: JSON.stringify({ status }),
  });
  window.dispatchEvent(new Event(ATTENDANCE_CHANGED));
}
