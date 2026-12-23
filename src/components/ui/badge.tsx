import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { CheckCircle2, AlertTriangle, XCircle, Info, CircleDot, LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-error-border bg-error-subtle text-error hover:bg-error-subtle/80",
        outline: "text-foreground border-border bg-surface",
        success:
          "border-success-border bg-success-subtle text-success hover:bg-success-subtle/80",
        warning:
          "border-warning-border bg-warning-subtle text-warning hover:bg-warning-subtle/80",
        info:
          "border-info-border bg-info-subtle text-info hover:bg-info-subtle/80",
        accent:
          "border-transparent bg-accent text-accent-foreground hover:bg-accent/80",
        hackathon:
          "border-info-border bg-info-subtle text-info",
        competition:
          "border-warning-border bg-warning-subtle text-warning",
        workshop:
          "border-transparent bg-primary/10 text-primary",
        seminar:
          "border-success-border bg-success-subtle text-success",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export type StatusType = "success" | "warning" | "error" | "info" | "neutral";

const STATUS_MAP: Record<StatusType, { variant: VariantProps<typeof badgeVariants>["variant"]; icon: LucideIcon }> = {
  success: { variant: "success", icon: CheckCircle2 },
  warning: { variant: "warning", icon: AlertTriangle },
  error: { variant: "destructive", icon: XCircle },
  info: { variant: "info", icon: Info },
  neutral: { variant: "secondary", icon: CircleDot },
};

export interface StatusBadgeProps extends Omit<BadgeProps, "variant"> {
  status: StatusType;
  label: string;
  icon?: LucideIcon;
  hideIcon?: boolean;
}

function StatusBadge({ status, label, icon, hideIcon = false, className, ...props }: StatusBadgeProps) {
  const mapped = STATUS_MAP[status];
  const Icon = icon || mapped.icon;
  return (
    <Badge variant={mapped.variant} className={cn("font-medium", className)} {...props}>
      {!hideIcon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </Badge>
  );
}

export { Badge, StatusBadge, badgeVariants };
