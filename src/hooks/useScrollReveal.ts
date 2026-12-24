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
  /** Masked clip-path baseline reveal (no blur or overshoot) for headings & body copy */
  masked?: boolean;
  /** Animate smoothly on initial mount instead of waiting for IntersectionObserver (for above-the-fold hero & nav) */
  triggerOnMount?: boolean;
}

/** Velvety Linear/Filmora-style ease-out deceleration curve */
const SILKY_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

function getHiddenTransform(
  direction: ScrollRevealDirection,
  distance: number
): string {
  switch (direction) {
    case "down":
      return `translate3d(0, -${distance}px, 0) scale(0.88)`;
    case "left":
      return `translate3d(${distance}px, 0, 0) scale(0.90)`;
    case "right":
      return `translate3d(-${distance}px, 0, 0) scale(0.90)`;
    case "scale":
      return "scale(0.84)";
    case "up":
    default:
      return `translate3d(0, ${distance}px, 0) scale(0.88)`;
  }
}

/**
 * Progressive, once-only scroll/mount reveal hook.
 * Attach `ref` to a non-clipped outer wrapper and apply `style` to the inner element
 * so IntersectionObserver always measures true layout bounds.
 * Keeps elements visible if JS hasn't run, IntersectionObserver is unavailable,
 * or `prefers-reduced-motion: reduce` is enabled.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>({
  delay = 0,
  direction = "up",
  distance = 88,
  duration = 0.84,
  masked = false,
  triggerOnMount = false,
}: UseScrollRevealOptions = {}) {
  const ref = useRef<T | null>(null);
  const [phase, setPhase] = useState<"visible" | "armed" | "entering">("visible");

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;

    const prefersReduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;

    if (prefersReduced) {
      setPhase("visible");
      return;
    }

    let rafId: number | null = null;
    let rafId2: number | null = null;
    let settleTimer: number | null = null;

    const startReveal = () => {
      rafId = window.requestAnimationFrame(() => {
        rafId2 = window.requestAnimationFrame(() => {
          setPhase("entering");
          settleTimer = window.setTimeout(
            () => setPhase("visible"),
            Math.round((duration + delay) * 1000) + 60
          );
        });
      });
    };

    if (triggerOnMount) {
      setPhase("armed");
      startReveal();
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        if (rafId2 !== null) window.cancelAnimationFrame(rafId2);
        if (settleTimer !== null) window.clearTimeout(settleTimer);
      };
    }

    if (typeof IntersectionObserver === "undefined") {
      setPhase("visible");
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.9) {
      setPhase("visible");
      return;
    }

    setPhase("armed");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect();
            startReveal();
            break;
          }
        }
      },
      {
        threshold: 0.06,
        rootMargin: "0px 0px -56px 0px",
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (rafId2 !== null) window.cancelAnimationFrame(rafId2);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [delay, duration, triggerOnMount]);

  const style: CSSProperties | undefined =
    phase === "visible"
      ? undefined
      : phase === "armed"
      ? {
          opacity: 0,
          transform: getHiddenTransform(direction, distance),
          ...(masked
            ? {
                clipPath: "inset(0 -4px 100% -4px)",
              }
            : {}),
          willChange: masked ? "opacity, transform, clip-path" : "opacity, transform",
        }
      : {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
          ...(masked
            ? {
                clipPath: "inset(0 -4px -12% -4px)",
                transition: `opacity ${duration}s ${SILKY_EASE} ${delay}s, transform ${duration}s ${SILKY_EASE} ${delay}s, clip-path ${duration}s ${SILKY_EASE} ${delay}s`,
                willChange: "opacity, transform, clip-path",
              }
            : {
                transition: `opacity ${duration}s ${SILKY_EASE} ${delay}s, transform ${duration}s ${SILKY_EASE} ${delay}s`,
                willChange: "opacity, transform",
              }),
        };

  return { ref, style, phase };
}
