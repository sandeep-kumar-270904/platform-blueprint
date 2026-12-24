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
  distance = 24,
  duration = 0.7,
  className = "",
}: ScrollRevealProps) => {
  const { ref, style } = useScrollReveal<HTMLDivElement>({
    delay,
    direction,
    distance,
    duration,
  });

  return (
    <div ref={ref} style={style} className={`relative ${className}`}>
      {children}
    </div>
  );
};
