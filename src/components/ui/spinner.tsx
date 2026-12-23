import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZE_CLASSES = {
  xs: "h-3.5 w-3.5",
  sm: "h-4 w-4",
  md: "h-6 w-6",
  lg: "h-8 w-8",
};

export interface SpinnerProps {
  size?: keyof typeof SIZE_CLASSES;
  label?: string;
  className?: string;
}

export function Spinner({ size = "md", label = "Loading...", className }: SpinnerProps) {
  return (
    <span role="status" aria-live="polite" className={cn("inline-flex items-center justify-center", className)}>
      <Loader2
        className={cn("animate-spin motion-reduce:animate-none text-primary", SIZE_CLASSES[size])}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
