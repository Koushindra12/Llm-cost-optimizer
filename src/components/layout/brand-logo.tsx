import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandLogo({
  href = "/",
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2",
        className
      )}
    >
      {/* Original Meterline-inspired metering waveform mark */}
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#0F766E]/20 bg-[#0F766E] text-white shadow-xs"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="2.5" y="10" width="2.6" height="6.5" rx="1" fill="#CCFBF1" />
          <rect x="6.9" y="5.5" width="2.6" height="11" rx="1" fill="#FFFFFF" />
          <rect x="11.3" y="3" width="2.6" height="13.5" rx="1" fill="#CCFBF1" />
          <rect x="15.7" y="8" width="2.6" height="8.5" rx="1" fill="#FFFFFF" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight text-[#111827]">
            LLM Cost Optimizer
          </span>
          <span className="mt-0.5 text-[10px] font-medium tracking-wide text-[#64748B] uppercase">
            Token FinOps
          </span>
        </span>
      )}
    </Link>
  );
}
