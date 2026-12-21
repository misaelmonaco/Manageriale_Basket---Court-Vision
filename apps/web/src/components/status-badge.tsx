import { cn } from "@/lib/utils";

type PaymentStatus = "DUE" | "PAID" | "OVERDUE" | "CANCELLED";
type MatchStatus = "SCHEDULED" | "PLAYED" | "CANCELLED";

function isPastDue(dueDate?: string | Date | null) {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return due.getTime() < startOfToday.getTime();
}

export function paymentStatusLabel(
  status: PaymentStatus,
  dueDate?: string | Date | null,
) {
  if (status === "PAID") return "Pagato";
  if (status === "CANCELLED") return "Annullato";
  if (status === "OVERDUE" || (status === "DUE" && isPastDue(dueDate))) {
    return "Scaduto";
  }
  return "Da pagare";
}

export function PaymentStatusBadge({
  status,
  dueDate,
}: {
  status: PaymentStatus;
  dueDate?: string | Date | null;
}) {
  const overdue =
    status === "OVERDUE" || (status === "DUE" && isPastDue(dueDate));
  const label = paymentStatusLabel(status, dueDate);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        status === "PAID" &&
          "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300",
        status === "CANCELLED" &&
          "border-border bg-muted text-muted-foreground",
        overdue &&
          "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300",
        status === "DUE" &&
          !overdue &&
          "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "PAID" && "bg-emerald-500",
          status === "CANCELLED" && "bg-muted-foreground",
          overdue && "bg-red-500",
          status === "DUE" && !overdue && "bg-amber-500",
        )}
      />
      {label}
    </span>
  );
}

export function matchStatusLabel(status: MatchStatus) {
  if (status === "PLAYED") return "Giocata";
  if (status === "CANCELLED") return "Annullata";
  return "Programmata";
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        status === "PLAYED" &&
          "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300",
        status === "CANCELLED" &&
          "border-border bg-muted text-muted-foreground",
        status === "SCHEDULED" &&
          "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-300",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "PLAYED" && "bg-emerald-500",
          status === "CANCELLED" && "bg-muted-foreground",
          status === "SCHEDULED" && "bg-sky-500",
        )}
      />
      {matchStatusLabel(status)}
    </span>
  );
}

export function AccountStatusBadge({
  mustCompleteOnboarding,
  emailVerifiedAt,
}: {
  mustCompleteOnboarding?: boolean;
  emailVerifiedAt?: string | null;
}) {
  if (mustCompleteOnboarding) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Primo accesso in attesa
      </span>
    );
  }

  if (!emailVerifiedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700 whitespace-nowrap dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-300">
        <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
        Email da confermare
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 whitespace-nowrap dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Attivo
    </span>
  );
}
