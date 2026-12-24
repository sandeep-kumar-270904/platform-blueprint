import { useEffect } from "react";

/**
 * Checks whether an element (or any ancestor up to document.body) is an
 * independently scrollable container that can consume the wheel delta cleanly.
 */
function hasScrollableAncestor(target: EventTarget | null, deltaY: number): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.hasAttribute("data-smooth-scroll-prevent")) return true;
    const tag = node.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;

    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      const atTop = node.scrollTop <= 0 && deltaY < 0;
      const atBottom =
        node.scrollTop + node.clientHeight >= node.scrollHeight - 1 && deltaY > 0;
      if (!atTop && !atBottom) return true;
    }

    node = node.parentElement;
  }
  return false;
}

/**
 * Global frame-rate-independent inertial wheel scrolling hook (Lenis-style feel).
 * Smooths discrete mouse-wheel notches at native monitor refresh rates while leaving
 * scrollbar dragging, touch swipes, keyboard navigation, and nested modals untouched.
 * Respects `prefers-reduced-motion: reduce`.
 */
export function useSmoothScroll() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) return;

    let enabled = true;
    let rafId: number | null = null;
    let lastTime = 0;
    let currentY = window.scrollY || window.pageYOffset || 0;
    let targetY = currentY;
    let lastProgrammaticY = currentY;

    const getMaxScroll = () =>
      Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
    };

    const tick = (now: number) => {
      rafId = null;
      if (!enabled) return;

      // If scroll moved externally (scrollbar drag, keyboard, BackToTop, route change), sync smoothly
      const liveY = window.scrollY || window.pageYOffset || 0;
      if (Math.abs(liveY - lastProgrammaticY) > 2) {
        currentY = liveY;
        targetY = liveY;
        lastProgrammaticY = liveY;
        return;
      }

      const dt = Math.min(Math.max((now - (lastTime || now)) / 1000, 0.001), 0.05);
      lastTime = now;

      const maxScroll = getMaxScroll();
      targetY = Math.min(Math.max(targetY, 0), maxScroll);

      // Exponential smoothing (~10.5 stiffness): crisp, liquid-smooth glide with tight responsiveness across 60/120/144Hz
      const alpha = 1 - Math.exp(-10.5 * dt);
      currentY += (targetY - currentY) * alpha;

      const remaining = Math.abs(targetY - currentY);
      if (remaining < 0.35) {
        currentY = targetY;
        lastProgrammaticY = currentY;
        window.scrollTo({ top: currentY, behavior: "instant" as ScrollBehavior });
        stopLoop();
        return;
      }

      lastProgrammaticY = currentY;
      window.scrollTo({ top: currentY, behavior: "instant" as ScrollBehavior });
      rafId = window.requestAnimationFrame(tick);
    };

    const onWheel = (e: WheelEvent) => {
      if (!enabled || e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      // Leave horizontal scrolling / trackpad horizontal swipes native
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (hasScrollableAncestor(e.target, e.deltaY)) return;

      // Normalize wheel delta across pixel/line/page modes
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 32;
      else if (e.deltaMode === 2) delta *= window.innerHeight * 0.85;

      // Sync with live position if user scrolled externally while loop was asleep
      const liveY = window.scrollY || window.pageYOffset || 0;
      if (rafId === null || Math.abs(liveY - lastProgrammaticY) > 2) {
        currentY = liveY;
        targetY = liveY;
      }

      const maxScroll = getMaxScroll();
      targetY = Math.min(Math.max(targetY + delta, 0), maxScroll);

      e.preventDefault();
      if (rafId === null) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onScrollExternal = () => {
      if (rafId !== null) return;
      const liveY = window.scrollY || window.pageYOffset || 0;
      currentY = liveY;
      targetY = liveY;
      lastProgrammaticY = liveY;
    };

    const onReducedChange = () => {
      enabled = !mq.matches;
      if (!enabled) stopLoop();
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScrollExternal, { passive: true });
    mq?.addEventListener?.("change", onReducedChange);

    return () => {
      stopLoop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScrollExternal);
      mq?.removeEventListener?.("change", onReducedChange);
    };
  }, []);
}
