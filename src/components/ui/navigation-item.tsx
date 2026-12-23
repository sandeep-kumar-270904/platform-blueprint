import * as React from "react";
import { Link } from "react-router-dom";
import { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface NavigationItemProps {
  label: string;
  icon?: LucideIcon;
  to?: string;
  onClick?: () => void;
  active?: boolean;
  collapsed?: boolean;
  badge?: string | number;
  disabled?: boolean;
  className?: string;
}

export function NavigationItem({
  label,
  icon: Icon,
  to,
  onClick,
  active = false,
  collapsed = false,
  badge,
  disabled = false,
  className,
}: NavigationItemProps) {
  const classes = cn(
    "w-full flex items-center gap-3 rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
    collapsed ? "justify-center px-2 py-2.5" : "px-3.5 py-2",
    active
      ? "bg-primary text-primary-foreground shadow-xs"
      : "text-muted-foreground hover:bg-muted hover:text-foreground",
    disabled && "opacity-50 pointer-events-none",
    className,
  );

  const inner = (
    <>
      {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {!collapsed && <span className="truncate flex-1 text-left">{label}</span>}
      {!collapsed && badge !== undefined && (
        <span
          className={cn(
            "ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold type-numeric",
            active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {badge}
        </span>
      )}
    </>
  );

  const element = to ? (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={classes}
    >
      {inner}
    </Link>
  ) : (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={classes}
    >
      {inner}
    </button>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{element}</TooltipTrigger>
        <TooltipContent side="right">
          <p>{label}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return element;
}
