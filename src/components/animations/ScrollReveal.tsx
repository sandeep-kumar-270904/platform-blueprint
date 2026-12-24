import { ReactNode } from "react";
import {
  useScrollReveal,
  UseScrollRevealOptions,
} from "@/hooks/useScrollReveal";

interface ScrollRevealProps extends UseScrollRevealOptions {
  children: ReactNode;
  className?: string;
}

export const ScrollReveal = ({
  children,
  delay = 0,
  direction = "up",
  distance = 44,
  duration = 1.04,
  masked = false,
  triggerOnMount = false,
  className = "",
}: ScrollRevealProps) => {
  const { ref, style } = useScrollReveal<HTMLDivElement>({
    delay,
    direction,
    distance,
    duration,
    masked,
    triggerOnMount,
  });

  return (
    <div
      ref={ref}
      data-scroll-reveal="true"
      className={`relative ${masked ? "overflow-hidden" : ""} ${className}`}
    >
      <div style={style} className="h-full">
        {children}
      </div>
    </div>
  );
};
