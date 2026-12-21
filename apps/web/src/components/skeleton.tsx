import { Card } from "@/components/ui/card";

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Card className="overflow-hidden p-4" aria-busy="true" aria-label="Caricamento">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="h-10 w-full max-w-sm animate-pulse rounded-md bg-muted" />
        <div className="h-8 w-24 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-4 gap-3 border-t border-border pt-3"
          >
            <div className="h-5 animate-pulse rounded bg-muted" />
            <div className="h-5 animate-pulse rounded bg-muted" />
            <div className="h-5 animate-pulse rounded bg-muted" />
            <div className="h-5 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </Card>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Caricamento">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="p-4">
            <div className="h-4 w-28 animate-pulse rounded bg-muted" />
            <div className="mt-4 h-9 w-16 animate-pulse rounded bg-muted" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="h-56 animate-pulse bg-muted/60 p-4" />
        <Card className="h-56 animate-pulse bg-muted/60 p-4" />
      </div>
    </div>
  );
}
