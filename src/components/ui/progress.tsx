import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const progressTrackVariants = cva("relative w-full overflow-hidden rounded-full bg-secondary", {
  variants: {
    size: {
      sm: "h-1.5",
      md: "h-2.5",
      lg: "h-4",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

const progressFillVariants = cva("h-full w-full flex-1 transition-transform duration-300", {
  variants: {
    variant: {
      default: "bg-primary",
      success: "bg-success",
      warning: "bg-warning",
      destructive: "bg-destructive",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export interface ProgressProps
  extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>,
    VariantProps<typeof progressTrackVariants>,
    VariantProps<typeof progressFillVariants> {}

const Progress = React.forwardRef<React.ElementRef<typeof ProgressPrimitive.Root>, ProgressProps>(
  ({ className, value = 0, size, variant, ...props }, ref) => {
    const safeValue = Math.min(100, Math.max(0, value || 0));
    return (
      <ProgressPrimitive.Root
        ref={ref}
        value={safeValue}
        className={cn(progressTrackVariants({ size }), className)}
        {...props}
      >
        <ProgressPrimitive.Indicator
          className={cn(progressFillVariants({ variant }))}
          style={{ transform: `translateX(-${100 - safeValue}%)` }}
        />
      </ProgressPrimitive.Root>
    );
  },
);
Progress.displayName = ProgressPrimitive.Root.displayName;

export interface ProgressIndicatorProps extends ProgressProps {
  label?: string;
  showValue?: boolean;
  helperText?: string;
}

function ProgressIndicator({
  label,
  value = 0,
  showValue = true,
  helperText,
  variant,
  size = "md",
  className,
  ...props
}: ProgressIndicatorProps) {
  const safeValue = Math.min(100, Math.max(0, Math.round(value || 0)));
  return (
    <div className={cn("space-y-1.5", className)}>
      {(label || showValue) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label ? <span className="font-medium text-foreground">{label}</span> : <span />}
          {showValue && <span className="type-numeric text-muted-foreground">{safeValue}%</span>}
        </div>
      )}
      <Progress value={safeValue} variant={variant} size={size} aria-label={label || "Progress"} {...props} />
      {helperText && <p className="text-xs text-muted-foreground">{helperText}</p>}
    </div>
  );
}

export { Progress, ProgressIndicator };
