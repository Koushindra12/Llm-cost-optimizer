import { cn } from "@/lib/utils";

export function LoadingState({
  label = "Analyzing workload economics...",
  rows = 3,
  className,
}: {
  label?: string;
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "rounded-xl border border-[#E5E7EB] bg-white p-6 space-y-4",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#0F766E]" />
        <p className="text-xs font-medium text-[#64748B]">{label}</p>
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-9 w-full animate-pulse rounded-lg bg-[#F1F5F9]"
            style={{ opacity: 1 - i * 0.18 }}
          />
        ))}
      </div>
    </div>
  );
}
