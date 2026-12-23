import * as React from "react";
import { AlertCircle, CheckCircle2, Inbox, RefreshCw, WifiOff, LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FeedbackStateVariant = "empty" | "error" | "success" | "offline";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  variant?: FeedbackStateVariant;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: LucideIcon;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

const VARIANT_CONFIG: Record<
  FeedbackStateVariant,
  { icon: LucideIcon; iconBg: string; iconColor: string; role?: "alert" | "status" }
> = {
  empty: {
    icon: Inbox,
    iconBg: "bg-primary/10 border-primary/15",
    iconColor: "text-primary",
  },
  error: {
    icon: AlertCircle,
    iconBg: "bg-error-subtle border-error-border",
    iconColor: "text-error",
    role: "alert",
  },
  offline: {
    icon: WifiOff,
    iconBg: "bg-warning-subtle border-warning-border",
    iconColor: "text-warning",
    role: "alert",
  },
  success: {
    icon: CheckCircle2,
    iconBg: "bg-success-subtle border-success-border",
    iconColor: "text-success",
    role: "status",
  },
};

export function EmptyState({
  icon,
  title,
  description,
  variant = "empty",
  actionLabel,
  onAction,
  actionIcon: ActionIcon,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: EmptyStateProps) {
  const cfg = VARIANT_CONFIG[variant];
  const Icon = icon || cfg.icon;

  return (
    <div
      role={cfg.role}
      className={cn(
        "flex flex-col items-center justify-center py-10 px-4 text-center border rounded-xl bg-card shadow-xs",
        variant === "empty" ? "border-dashed border-border" : "border-border",
        className,
      )}
    >
      <div className={cn("mb-4 flex h-12 w-12 items-center justify-center rounded-full border", cfg.iconBg)}>
        <Icon className={cn("h-5 w-5", cfg.iconColor)} aria-hidden="true" />
      </div>
      <h3 className="mb-1.5 text-base font-semibold text-foreground">{title}</h3>
      <p className="mb-5 text-muted-foreground max-w-[460px] text-sm mx-auto">{description}</p>
      {(actionLabel || secondaryActionLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {actionLabel && onAction && (
            <Button
              type="button"
              variant={variant === "error" || variant === "offline" ? "default" : "default"}
              onClick={onAction}
            >
              {ActionIcon && <ActionIcon className="h-4 w-4" aria-hidden="true" />}
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <Button type="button" variant="outline" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this data right now. Please try again.",
  actionLabel = "Retry",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <EmptyState
      variant="error"
      icon={AlertCircle}
      title={title}
      description={description}
      actionLabel={onRetry ? actionLabel : undefined}
      actionIcon={RefreshCw}
      onAction={onRetry}
      className={className}
    />
  );
}

export function SuccessState({
  title,
  description,
  actionLabel,
  onAction,
  className,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <EmptyState
      variant="success"
      icon={CheckCircle2}
      title={title}
      description={description}
      actionLabel={actionLabel}
      onAction={onAction}
      className={className}
    />
  );
}
