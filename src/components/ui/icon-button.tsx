import * as React from "react";
import { Button, ButtonProps } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface IconButtonProps extends ButtonProps {
  /** Accessible name announced to screen readers and shown in optional tooltip. */
  label: string;
  /** Whether to wrap the button in a hover/focus tooltip. Defaults to true. */
  showTooltip?: boolean;
  tooltipSide?: "top" | "right" | "bottom" | "left";
}

const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, showTooltip = true, tooltipSide = "bottom", className, "aria-label": ariaLabel, variant = "ghost", ...props }, ref) => {
    const buttonEl = (
      <Button
        size="icon"
        variant={variant}
        aria-label={ariaLabel || label}
        className={cn("min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 shrink-0", className)}
        ref={ref}
        {...props}
      />
    );

    if (!showTooltip) {
      return buttonEl;
    }

    return (
      <Tooltip>
        <TooltipTrigger asChild>{buttonEl}</TooltipTrigger>
        <TooltipContent side={tooltipSide}>
          <p>{label}</p>
        </TooltipContent>
      </Tooltip>
    );
  },
);
IconButton.displayName = "IconButton";

export { IconButton };
