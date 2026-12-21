import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight tracking-tight",
  {
    variants: {
      variant: {
        default: "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]",
        accent: "border-[#99F6E4] bg-[#CCFBF1] text-[#0F766E]",
        success: "border-[#BBF7D0] bg-[#F0FDF4] text-[#16A34A]",
        warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]",
        danger: "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
        dark: "border-[#111827] bg-[#111827] text-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
