import { AppShell } from "@/components/app-shell";
import { AttendanceReminder } from "@/components/attendance-reminder";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <AttendanceReminder />
      {children}
    </AppShell>
  );
}
