import * as React from "react";
import { Check, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface FilterOption {
  id: string;
  label: string;
  count?: number;
}

export interface FilterGroupProps {
  title: string;
  options: FilterOption[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}

export function FilterGroup({ title, options, value, onChange, className }: FilterGroupProps) {
  return (
    <fieldset className={cn("space-y-2.5", className)}>
      <legend className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-1">
        {title}
      </legend>
      <div className="flex flex-col space-y-1">
        {options.map((opt) => {
          const isSelected = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(opt.id)}
              className={cn(
                "flex items-center justify-between px-3 py-2 min-h-[38px] text-sm rounded-lg transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span className="truncate">{opt.label}</span>
              <span className="flex items-center gap-1.5 shrink-0">
                {typeof opt.count === "number" && (
                  <span className="text-xs text-muted-foreground type-numeric">{opt.count}</span>
                )}
                {isSelected && <Check className="w-4 h-4 text-primary" aria-hidden="true" />}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface FilterPillBarProps {
  options: FilterOption[];
  value: string;
  onChange: (id: string) => void;
  onReset?: () => void;
  showReset?: boolean;
  className?: string;
}

export function FilterPillBar({
  options,
  value,
  onChange,
  onReset,
  showReset = false,
  className,
}: FilterPillBarProps) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} role="group" aria-label="Filters">
      {options.map((opt) => {
        const isSelected = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChange(opt.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 min-h-[36px] text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSelected
                ? "border-primary bg-primary text-primary-foreground shadow-xs"
                : "border-border bg-surface text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span className={cn("type-numeric", isSelected ? "opacity-90" : "text-muted-foreground")}>
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
      {showReset && onReset && (
        <Button type="button" variant="ghost" size="sm" onClick={onReset} className="h-8 gap-1 text-xs">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </Button>
      )}
    </div>
  );
}
