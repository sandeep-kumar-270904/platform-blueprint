import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface ListItemProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  meta?: string;
  to?: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  showChevron?: boolean;
  className?: string;
}

export function ListItem({
  title,
  description,
  icon: Icon,
  leading,
  trailing,
  meta,
  to,
  onClick,
  active = false,
  disabled = false,
  showChevron = false,
  className,
}: ListItemProps) {
  const interactive = Boolean((to || onClick) && !disabled);
  const content = (
    <>
      {leading ? (
        <div className="shrink-0">{leading}</div>
      ) : Icon ? (
        <div
          className={cn(
            "h-9 w-9 rounded-lg flex items-center justify-center shrink-0",
            active ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-foreground truncate">{title}</span>
          {meta && <span className="text-xs text-muted-foreground shrink-0 type-numeric">{meta}</span>}
        </div>
        {description && <p className="text-xs text-muted-foreground truncate mt-0.5">{description}</p>}
      </div>

      {trailing && <div className="shrink-0">{trailing}</div>}
      {showChevron && (
        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
      )}
    </>
  );

  const sharedClasses = cn(
    "w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors",
    active
      ? "border-primary/40 bg-primary/5"
      : "border-border bg-card",
    interactive && !active && "hover:border-border-strong hover:bg-accent/50",
    interactive && "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    disabled && "opacity-50 pointer-events-none",
    className,
  );

  if (to && !disabled) {
    return (
      <Link to={to} aria-current={active ? "page" : undefined} className={sharedClasses}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={active || undefined}
        className={sharedClasses}
      >
        {content}
      </button>
    );
  }

  return <div className={sharedClasses}>{content}</div>;
}
