import * as React from "react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge, StatusBadge, StatusType } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export interface ProfileCardBadge {
  label: string;
  status?: StatusType;
}

export interface ProfileCardProps {
  name: string;
  subtitle?: string;
  bio?: string;
  avatarUrl?: string | null;
  badges?: ProfileCardBadge[];
  tags?: string[];
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  href?: string;
  className?: string;
}

export function ProfileCard({
  name,
  subtitle,
  bio,
  avatarUrl,
  badges,
  tags,
  meta,
  actions,
  href,
  className,
}: ProfileCardProps) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "U";

  return (
    <Card variant={href ? "interactive" : "default"} className={cn("h-full", className)}>
      <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <Avatar size="lg">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} /> : null}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {href ? (
                  <Link
                    to={href}
                    className="text-base font-semibold text-foreground hover:text-primary transition-colors truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
                  >
                    {name}
                  </Link>
                ) : (
                  <h3 className="text-base font-semibold text-foreground truncate">{name}</h3>
                )}
                {badges?.map((b, i) =>
                  b.status ? (
                    <StatusBadge key={`${b.label}-${i}`} status={b.status} label={b.label} />
                  ) : (
                    <Badge key={`${b.label}-${i}`} variant="secondary">
                      {b.label}
                    </Badge>
                  ),
                )}
              </div>
              {subtitle && <p className="text-xs text-muted-foreground mt-0.5 truncate">{subtitle}</p>}
            </div>
          </div>

          {bio && <p className="text-sm text-muted-foreground line-clamp-2">{bio}</p>}

          {tags && tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.slice(0, 5).map((tag) => (
                <Badge key={tag} variant="outline" className="font-normal">
                  {tag}
                </Badge>
              ))}
            </div>
          )}
        </div>

        {(meta || actions) && (
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
            <div className="text-xs text-muted-foreground min-w-0">{meta}</div>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
