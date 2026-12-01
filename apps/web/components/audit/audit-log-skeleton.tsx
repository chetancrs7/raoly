import { Skeleton } from '@/components/ui/skeleton';

/** Placeholder rows while the audit log loads. */
export function AuditLogSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy aria-label="Loading audit log" className="flex flex-col gap-1.5">
      <Skeleton className="my-2 h-3 w-24" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full rounded-[14px]" />
      ))}
    </div>
  );
}
