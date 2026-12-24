import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const PAGE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const PAGE_DURATION_S = 1.04;
const PAGE_DISTANCE_PX = 44;

function isSkippable(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (
    tag === "HEADER" ||
    tag === "NAV" ||
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "NOSCRIPT" ||
    tag === "DIALOG"
  ) {
    return true;
  }
  if (el.hasAttribute("data-scroll-reveal") || el.hasAttribute("data-page-animated")) {
    return true;
  }
  if (el.getAttribute("role") === "dialog" || el.closest("[role='dialog']")) {
    return true;
  }
  const style = window.getComputedStyle(el);
  if (style.position === "fixed" || style.position === "sticky" || style.display === "none") {
    return true;
  }
  const rect = el.getBoundingClientRect();
  return rect.width < 12 || rect.height < 12;
}

function collectRevealTargets(root: HTMLElement): HTMLElement[] {
  const candidates: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  const pushUnique = (el: HTMLElement) => {
    if (seen.has(el) || isSkippable(el)) return;
    // Skip container if it directly wraps existing explicit ScrollReveal islands
    if (el.querySelector("[data-scroll-reveal]")) return;
    seen.add(el);
    candidates.push(el);
  };

  // Top-level page wrapper inside #main-content
  const pageRoot = root.firstElementChild as HTMLElement | null;
  if (!pageRoot) return candidates;

  const walkLevel = (container: HTMLElement, depth: number) => {
    for (const child of Array.from(container.children) as HTMLElement[]) {
      if (isSkippable(child)) continue;

      const style = window.getComputedStyle(child);
      const isGrid =
        style.display === "grid" ||
        child.className?.toString().includes("grid-cols-");

      if (isGrid && child.children.length >= 2 && child.children.length <= 24) {
        for (const item of Array.from(child.children) as HTMLElement[]) {
          pushUnique(item);
        }
        continue;
      }

      const hasNestedStructure =
        depth < 2 &&
        (child.tagName === "MAIN" ||
          child.classList.contains("container") ||
          child.querySelector(":scope > .container, :scope > section, :scope > main, :scope > [class*='grid-cols-']"));

      if (hasNestedStructure && child.children.length > 0) {
        walkLevel(child, depth + 1);
      } else {
        pushUnique(child);
      }
    }
  };

  walkLevel(pageRoot, 0);
  return candidates;
}

/**
 * Applies a calm, slightly slower (1.04s) once-only fade + rise entrance across all
 * interior pages on initial load and first viewport entry — never re-triggering when
 * scrolling back up or mutating UI filters. Skips "/" (custom Home choreography),
 * "/auth" (custom interactive Auth reveal), test mode, and reduced-motion users.
 */
export function useRoutePageMotion() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (import.meta.env.MODE === "test") return;
    if (pathname === "/" || pathname === "/auth") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    if (typeof IntersectionObserver === "undefined") return;

    const root = document.getElementById("main-content");
    if (!root) return;

    let cancelled = false;
    let routeWatcher: MutationObserver | null = null;
    let scrollObserver: IntersectionObserver | null = null;
    const timers: number[] = [];
    const rafs: number[] = [];
    const armedElements: HTMLElement[] = [];

    const clearElementMotion = (el: HTMLElement) => {
      el.style.opacity = "";
      el.style.transform = "";
      el.style.transition = "";
      el.style.willChange = "";
      el.setAttribute("data-page-animated", "done");
    };

    const revealElement = (el: HTMLElement, delaySec: number) => {
      el.setAttribute("data-page-animated", "entering");
      el.style.transition = `opacity ${PAGE_DURATION_S}s ${PAGE_EASE} ${delaySec}s, transform ${PAGE_DURATION_S}s ${PAGE_EASE} ${delaySec}s`;
      el.style.opacity = "1";
      el.style.transform = "translate3d(0, 0, 0) scale(1)";

      const cleanupTimer = window.setTimeout(
        () => {
          if (!cancelled) clearElementMotion(el);
        },
        Math.round((PAGE_DURATION_S + delaySec) * 1000) + 90
      );
      timers.push(cleanupTimer);
    };

    const runRouteEntrance = () => {
      if (cancelled) return;
      const targets = collectRevealTargets(root);
      if (targets.length === 0) return;

      const vh = window.innerHeight || 900;
      const aboveFold: HTMLElement[] = [];
      const belowFold: HTMLElement[] = [];

      for (const el of targets) {
        const rect = el.getBoundingClientRect();
        if (rect.top < vh * 0.92) {
          aboveFold.push(el);
        } else {
          belowFold.push(el);
        }
      }

      // Arm every target cleanly before next paint
      for (const el of [...aboveFold, ...belowFold]) {
        el.setAttribute("data-page-animated", "armed");
        el.style.willChange = "opacity, transform";
        el.style.opacity = "0";
        el.style.transform = `translate3d(0, ${PAGE_DISTANCE_PX}px, 0) scale(0.955)`;
        armedElements.push(el);
      }

      if (belowFold.length > 0) {
        let batchOrder = 0;
        scrollObserver = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const target = entry.target as HTMLElement;
              scrollObserver?.unobserve(target);
              const delay = Math.min(batchOrder, 3) * 0.1;
              batchOrder += 1;
              revealElement(target, delay);
            }
          },
          {
            threshold: 0.04,
            rootMargin: "0px 0px -32px 0px",
          }
        );

        for (const el of belowFold) {
          scrollObserver.observe(el);
        }
      }

      if (aboveFold.length > 0) {
        const raf1 = window.requestAnimationFrame(() => {
          const raf2 = window.requestAnimationFrame(() => {
            if (cancelled) return;
            aboveFold.forEach((el, idx) => {
              const delay = Math.min(idx, 4) * 0.095;
              revealElement(el, delay);
            });
          });
          rafs.push(raf2);
        });
        rafs.push(raf1);
      }
    };

    const hasRealPageContent = () => {
      // Wait for Suspense fallback spinner to swap into actual page layout
      if (root.querySelector(".animate-spin") && !root.querySelector("h1, h2, header, section")) {
        return false;
      }
      return Boolean(root.querySelector("h1, h2, section, main, .container"));
    };

    if (hasRealPageContent()) {
      const startTimer = window.setTimeout(runRouteEntrance, 16);
      timers.push(startTimer);
    } else {
      routeWatcher = new MutationObserver(() => {
        if (hasRealPageContent()) {
          routeWatcher?.disconnect();
          routeWatcher = null;
          const startTimer = window.setTimeout(runRouteEntrance, 16);
          timers.push(startTimer);
        }
      });
      routeWatcher.observe(root, { childList: true, subtree: true });
    }

    return () => {
      cancelled = true;
      routeWatcher?.disconnect();
      scrollObserver?.disconnect();
      rafs.forEach((id) => window.cancelAnimationFrame(id));
      timers.forEach((id) => window.clearTimeout(id));
      armedElements.forEach((el) => {
        if (el.isConnected) clearElementMotion(el);
      });
    };
  }, [pathname]);
}
