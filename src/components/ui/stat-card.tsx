import * as React from "react";
import { Link } from "react-router-dom";
import { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  helper?: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "neutral";
  loading?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  helper,
  delta,
  deltaTone = "neutral",
  loading = false,
  href,
  onClick,
  className,
}: StatCardProps) {
  const interactive = Boolean(href || onClick);

  const inner = (
    <Card variant={interactive ? "interactive" : "default"} className={cn("h-full", className)}>
      <CardContent className="p-4 flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
            {label}
          </p>
          {loading ? (
            <Skeleton className="h-7 w-16 mt-1" />
          ) : (
            <div className="text-xl sm:text-2xl font-semibold type-numeric text-foreground">
              {value}
            </div>
          )}
          {(delta || helper) && !loading && (
            <div className="flex items-center gap-2 text-xs">
              {delta && (
                <span
                  className={cn(
                    "font-medium",
                    deltaTone === "positive" && "text-success",
                    deltaTone === "negative" && "text-destructive",
                    deltaTone === "neutral" && "text-muted-foreground",
                  )}
                >
                  {delta}
                </span>
              )}
              {helper && <span className="text-muted-foreground truncate">{helper}</span>}
            </div>
          )}
        </div>
        {Icon && (
          <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        to={href}
        className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {inner}
      </button>
    );
  }

  return inner;
}
