import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  CSSProperties,
} from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type ScrollRevealDirection = "up" | "down" | "left" | "right" | "scale";

export interface UseScrollRevealOptions {
  delay?: number;
  direction?: ScrollRevealDirection;
  distance?: number;
  duration?: number;
}

const SILKY_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function getHiddenTransform(
  direction: ScrollRevealDirection,
  distance: number
): string {
  switch (direction) {
    case "down":
      return `translate3d(0, -${distance}px, 0)`;
    case "left":
      return `translate3d(${distance}px, 0, 0)`;
    case "right":
      return `translate3d(-${distance}px, 0, 0)`;
    case "scale":
      return "scale(0.96)";
    case "up":
    default:
      return `translate3d(0, ${distance}px, 0)`;
  }
}

/**
 * Progressive, once-only scroll-triggered reveal hook.
 * Renders visible by default when JS hasn't run, IntersectionObserver is unavailable,
 * or `prefers-reduced-motion: reduce` is active.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>({
  delay = 0,
  direction = "up",
  distance = 24,
  duration = 0.7,
}: UseScrollRevealOptions = {}) {
  const ref = useRef<T | null>(null);
  const [phase, setPhase] = useState<"visible" | "armed" | "entering">("visible");

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;

    const prefersReduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setPhase("visible");
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.94) {
      setPhase("visible");
      return;
    }

    setPhase("armed");

    let rafId: number | null = null;
    let settleTimer: number | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect();
            rafId = window.requestAnimationFrame(() => {
              setPhase("entering");
              settleTimer = window.setTimeout(
                () => setPhase("visible"),
                Math.round((duration + delay) * 1000) + 60
              );
            });
            break;
          }
        }
      },
      {
        threshold: 0.08,
        rootMargin: "0px 0px -36px 0px",
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [delay, duration]);

  const style: CSSProperties | undefined =
    phase === "visible"
      ? undefined
      : phase === "armed"
      ? {
          opacity: 0,
          transform: getHiddenTransform(direction, distance),
          willChange: "opacity, transform",
        }
      : {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
          transition: `opacity ${duration}s ${SILKY_EASE} ${delay}s, transform ${duration}s ${SILKY_EASE} ${delay}s`,
          willChange: "opacity, transform",
        };

  return { ref, style, phase };
}
