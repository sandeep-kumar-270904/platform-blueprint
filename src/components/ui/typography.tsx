import * as React from "react";
import { cn } from "@/lib/utils";

export type TypographyVariant =
  | "display"
  | "h1"
  | "h2"
  | "h3"
  | "body"
  | "supporting"
  | "label"
  | "caption"
  | "meta"
  | "numeric"
  | "code";

const VARIANT_CLASSES: Record<TypographyVariant, string> = {
  display: "type-display",
  h1: "type-h1",
  h2: "type-h2",
  h3: "type-h3",
  body: "type-body",
  supporting: "type-supporting",
  label: "type-label",
  caption: "type-caption",
  meta: "type-meta",
  numeric: "type-numeric",
  code: "type-code",
};

const DEFAULT_TAG: Record<TypographyVariant, React.ElementType> = {
  display: "h1",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  body: "p",
  supporting: "p",
  label: "span",
  caption: "span",
  meta: "span",
  numeric: "span",
  code: "code",
};

export interface TypographyProps extends React.HTMLAttributes<HTMLElement> {
  variant?: TypographyVariant;
  as?: React.ElementType;
}

export const Typography = React.forwardRef<HTMLElement, TypographyProps>(
  ({ variant = "body", as, className, children, ...props }, ref) => {
    const Component = as || DEFAULT_TAG[variant];
    return (
      <Component ref={ref} className={cn(VARIANT_CLASSES[variant], className)} {...props}>
        {children}
      </Component>
    );
  },
);
Typography.displayName = "Typography";

export const DisplayHeading = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="display" as="h1" {...props} />
);
export const PageHeading = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="h1" as="h1" {...props} />
);
export const SectionHeading = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="h2" as="h2" {...props} />
);
export const CardHeading = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="h3" as="h3" {...props} />
);
export const Text = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="body" {...props} />
);
export const Caption = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="caption" {...props} />
);
export const NumericText = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="numeric" {...props} />
);
export const CodeText = (props: Omit<TypographyProps, "variant">) => (
  <Typography variant="code" {...props} />
);
