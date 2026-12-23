import * as React from "react";
import { cn } from "@/lib/utils";
import { SimpleBreadcrumbs, SimpleBreadcrumbItem } from "@/components/ui/breadcrumb";

export interface SectionHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  breadcrumbs?: SimpleBreadcrumbItem[];
  actions?: React.ReactNode;
  as?: "h1" | "h2" | "h3";
  className?: string;
}

export function SectionHeader({
  title,
  description,
  eyebrow,
  breadcrumbs,
  actions,
  as = "h2",
  className,
}: SectionHeaderProps) {
  const HeadingTag = as;
  const headingClass =
    as === "h1" ? "type-h1" : as === "h2" ? "text-base sm:text-lg font-semibold tracking-tight text-foreground" : "type-h3";

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {breadcrumbs && breadcrumbs.length > 0 && <SimpleBreadcrumbs items={breadcrumbs} />}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {eyebrow && <p className="label">{eyebrow}</p>}
          <HeadingTag className={headingClass}>{title}</HeadingTag>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </div>
  );
}
