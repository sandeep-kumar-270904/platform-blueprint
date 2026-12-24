import { useEffect, useRef } from "react";

export type ParallaxMode = "viewport" | "scroll";

export interface SmoothParallaxOptions {
  /** "viewport" centers effect around viewport middle; "scroll" starts at 0 when scrollY=0 */
  mode?: ParallaxMode;
  /** Vertical pixel travel across full progress range (negative = slower background lag, positive = faster foreground drift) */
  travelY?: number;
  /** Horizontal pixel travel across full progress range */
  travelX?: number;
  /** Optional asymmetric entry->exit horizontal offset across scrub range */
  xFrom?: number;
  xTo?: number;
  /** Optional asymmetric entry->exit vertical offset across scrub range */
  yFrom?: number;
  yTo?: number;
  /** Fraction (0..1] of viewport transit over which arrival transforms settle (default 1; ~0.46 locks flat at viewport midpoint) */
  arrivalSpan?: number;
  /** Base scale applied continuously (useful for framed images so edges never reveal during travel) */
  baseScale?: number;
  /** Scale multiplier when entering / at start (defaults to baseScale) */
  scaleFrom?: number;
  /** Scale multiplier when leaving / at end (defaults to baseScale) */
  scaleTo?: number;
  /** Scroll distance in px over which mode="scroll" reaches full travel (defaults to 700) */
  rangePx?: number;
  /** Exponential damping stiffness — higher = tighter real-time tracking, lower = heavier coast (default 8.4) */
  stiffness?: number;
  /** Optional starting opacity (default 1) */
  opacityFrom?: number;
  /** Optional ending opacity (default 1) */
  opacityTo?: number;
  /** Optional 2D rotation in degrees at start */
  rotateFrom?: number;
  /** Optional 2D rotation in degrees at end */
  rotateTo?: number;
  /** Optional 3D rotateX tilt in degrees at start (adds perspective(1200px)) */
  rotateXFrom?: number;
  /** Optional 3D rotateX tilt in degrees at end */
  rotateXTo?: number;
  /** Minimum viewport width in px required for parallax to activate (e.g. 768 for desktop column stagger) */
  minWidth?: number;
  /** Disable parallax programmatically */
  disabled?: boolean;
}

interface ParallaxRegistration {
  measureEl: HTMLElement;
  targetEl: HTMLElement;
  options: ResolvedParallaxOptions;
  currentX: number;
  currentY: number;
  currentScale: number;
  currentOpacity: number;
  currentRotate: number;
  currentRotateX: number;
  targetX: number;
  targetY: number;
  targetScale: number;
  targetOpacity: number;
  targetRotate: number;
  targetRotateX: number;
  initialized: boolean;
}

const DEFAULT_OPTIONS = {
  mode: "viewport" as ParallaxMode,
  travelY: 0,
  travelX: 0,
  xFrom: undefined as number | undefined,
  xTo: undefined as number | undefined,
  yFrom: undefined as number | undefined,
  yTo: undefined as number | undefined,
  arrivalSpan: 1,
  baseScale: 1,
  scaleFrom: 1,
  scaleTo: 1,
  rangePx: 700,
  stiffness: 9.2,
  opacityFrom: 1,
  opacityTo: 1,
  rotateFrom: 0,
  rotateTo: 0,
  rotateXFrom: 0,
  rotateXTo: 0,
  minWidth: 0,
  disabled: false,
};

type ResolvedParallaxOptions = typeof DEFAULT_OPTIONS;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function lerp(start: number, end: number, factor: number): number {
  return start + (end - start) * factor;
}

class SmoothParallaxManager {
  private entries = new Set<ParallaxRegistration>();
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private listening = false;
  private reducedMotion = false;
  private mediaQuery: MediaQueryList | null = null;

  private updateReducedMotion = () => {
    this.reducedMotion = Boolean(this.mediaQuery?.matches);
    if (this.reducedMotion) {
      this.resetAll();
      this.stopLoop();
    } else {
      this.kick();
    }
  };

  private handleEvent = () => {
    this.kick();
  };

  private bindListeners() {
    if (this.listening || typeof window === "undefined") return;
    this.listening = true;

    this.mediaQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
    this.reducedMotion = Boolean(this.mediaQuery?.matches);
    this.mediaQuery?.addEventListener?.("change", this.updateReducedMotion);

    window.addEventListener("scroll", this.handleEvent, { passive: true });
    window.addEventListener("resize", this.handleEvent, { passive: true });
  }

  private unbindListeners() {
    if (!this.listening || typeof window === "undefined") return;
    this.listening = false;
    this.mediaQuery?.removeEventListener?.("change", this.updateReducedMotion);
    window.removeEventListener("scroll", this.handleEvent);
    window.removeEventListener("resize", this.handleEvent);
    this.stopLoop();
  }

  register(entry: ParallaxRegistration) {
    this.bindListeners();
    this.entries.add(entry);
    if (!this.reducedMotion) {
      this.kick();
    }
  }

  unregister(entry: ParallaxRegistration) {
    entry.targetEl.style.transform = "";
    entry.targetEl.style.willChange = "";
    this.entries.delete(entry);
    if (this.entries.size === 0) {
      this.unbindListeners();
    }
  }

  private resetAll() {
    for (const entry of this.entries) {
      entry.currentX = 0;
      entry.currentY = 0;
      entry.currentScale = 1;
      entry.currentOpacity = 1;
      entry.currentRotate = 0;
      entry.currentRotateX = 0;
      entry.targetEl.style.transform = "";
      entry.targetEl.style.opacity = "";
      entry.targetEl.style.willChange = "";
    }
  }

  private stopLoop() {
    if (this.rafId !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestamp = 0;
  }

  kick() {
    if (typeof window === "undefined" || this.reducedMotion || this.entries.size === 0) {
      return;
    }
    if (this.rafId === null) {
      this.lastTimestamp = performance.now();
      this.rafId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.rafId = null;
    if (this.reducedMotion || this.entries.size === 0) {
      return;
    }

    const dt = Math.min(Math.max((now - (this.lastTimestamp || now)) / 1000, 0.001), 0.05);
    this.lastTimestamp = now;

    // 1. Batched DOM Read Phase (no style mutations here -> zero layout thrashing)
    const vw = window.innerWidth;
    const vh = window.innerHeight || 1;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const viewportMid = vh * 0.5;

    for (const entry of this.entries) {
      const { options, measureEl } = entry;

      if (options.disabled || vw < options.minWidth) {
        entry.targetX = 0;
        entry.targetY = 0;
        entry.targetScale = 1;
        entry.targetOpacity = 1;
        entry.targetRotate = 0;
        entry.targetRotateX = 0;
        continue;
      }

      if (options.mode === "scroll") {
        const progress = clamp(scrollY / Math.max(options.rangePx, 1), 0, 1);
        entry.targetX = options.travelX * progress;
        entry.targetY = options.travelY * progress;
        entry.targetScale = lerp(options.scaleFrom, options.scaleTo, progress);
        entry.targetOpacity = lerp(options.opacityFrom, options.opacityTo, progress);
        entry.targetRotate = lerp(options.rotateFrom, options.rotateTo, progress);
        entry.targetRotateX = lerp(options.rotateXFrom, options.rotateXTo, progress);
      } else {
        const rect = measureEl.getBoundingClientRect();
        const halfSpan = vh * 0.5 + rect.height * 0.5;
        const elCenter = rect.top + rect.height * 0.5;
        // +1 when entering from bottom, 0 at viewport midpoint, -1 when leaving past top
        const normalized = clamp((elCenter - viewportMid) / Math.max(halfSpan, 1), -1, 1);
        const unitProgress = (1 - normalized) * 0.5; // 0 (entering bottom) -> 1 (leaving top)
        const scrubProgress = clamp(unitProgress / clamp(options.arrivalSpan, 0.15, 1), 0, 1);

        const scrubX =
          options.xFrom !== undefined || options.xTo !== undefined
            ? lerp(options.xFrom ?? 0, options.xTo ?? 0, scrubProgress)
            : 0;
        const scrubY =
          options.yFrom !== undefined || options.yTo !== undefined
            ? lerp(options.yFrom ?? 0, options.yTo ?? 0, scrubProgress)
            : 0;

        entry.targetX = normalized * options.travelX + scrubX;
        entry.targetY = normalized * options.travelY + scrubY;
        entry.targetScale = lerp(options.scaleFrom, options.scaleTo, scrubProgress);
        entry.targetOpacity = lerp(options.opacityFrom, options.opacityTo, scrubProgress);
        entry.targetRotate = lerp(options.rotateFrom, options.rotateTo, scrubProgress);
        entry.targetRotateX = lerp(options.rotateXFrom, options.rotateXTo, scrubProgress);
      }
    }

    // 2. Batched Physics Integration + GPU Transform Write Phase
    let needsAnotherFrame = false;

    for (const entry of this.entries) {
      const alpha = 1 - Math.exp(-entry.options.stiffness * dt);

      if (!entry.initialized) {
        entry.currentX = entry.targetX;
        entry.currentY = entry.targetY;
        entry.currentScale = entry.targetScale;
        entry.currentOpacity = entry.targetOpacity;
        entry.currentRotate = entry.targetRotate;
        entry.currentRotateX = entry.targetRotateX;
        entry.initialized = true;
      } else {
        entry.currentX = lerp(entry.currentX, entry.targetX, alpha);
        entry.currentY = lerp(entry.currentY, entry.targetY, alpha);
        entry.currentScale = lerp(entry.currentScale, entry.targetScale, alpha);
        entry.currentOpacity = lerp(entry.currentOpacity, entry.targetOpacity, alpha);
        entry.currentRotate = lerp(entry.currentRotate, entry.targetRotate, alpha);
        entry.currentRotateX = lerp(entry.currentRotateX, entry.targetRotateX, alpha);
      }

      const dx = Math.abs(entry.targetX - entry.currentX);
      const dy = Math.abs(entry.targetY - entry.currentY);
      const ds = Math.abs(entry.targetScale - entry.currentScale);
      const dop = Math.abs(entry.targetOpacity - entry.currentOpacity);
      const dr = Math.abs(entry.targetRotate - entry.currentRotate);
      const drx = Math.abs(entry.targetRotateX - entry.currentRotateX);

      if (dx < 0.04 && dy < 0.04 && ds < 0.0002 && dop < 0.002 && dr < 0.01 && drx < 0.01) {
        entry.currentX = entry.targetX;
        entry.currentY = entry.targetY;
        entry.currentScale = entry.targetScale;
        entry.currentOpacity = entry.targetOpacity;
        entry.currentRotate = entry.targetRotate;
        entry.currentRotateX = entry.targetRotateX;
      } else {
        needsAnotherFrame = true;
      }

      const { options, targetEl } = entry;
      if (options.disabled || vw < options.minWidth) {
        targetEl.style.transform = "";
        targetEl.style.opacity = "";
        targetEl.style.willChange = "";
        continue;
      }

      const x = Math.round(entry.currentX * 100) / 100;
      const y = Math.round(entry.currentY * 100) / 100;
      const scale = Math.round(entry.currentScale * 10000) / 10000;
      const rot = Math.round(entry.currentRotate * 100) / 100;
      const rotX = Math.round(entry.currentRotateX * 100) / 100;
      const hasOpacityFade = options.opacityFrom !== 1 || options.opacityTo !== 1;

      const parts: string[] = [];
      if (rotX !== 0 || options.rotateXFrom !== 0 || options.rotateXTo !== 0) {
        parts.push("perspective(1400px)");
      }
      parts.push(`translate3d(${x}px, ${y}px, 0)`);
      if (rotX !== 0) parts.push(`rotateX(${rotX}deg)`);
      if (rot !== 0) parts.push(`rotate(${rot}deg)`);
      if (scale !== 1) parts.push(`scale(${scale})`);

      targetEl.style.willChange = hasOpacityFade ? "transform, opacity" : "transform";
      targetEl.style.transform = parts.join(" ");
      if (hasOpacityFade) {
        targetEl.style.opacity = String(Math.round(entry.currentOpacity * 1000) / 1000);
      } else if (targetEl.style.opacity) {
        targetEl.style.opacity = "";
      }
    }

    if (needsAnotherFrame) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else {
      this.lastTimestamp = 0;
    }
  };
}

const parallaxManager = new SmoothParallaxManager();

/**
 * Attaches frame-rate-independent, exponentially damped GPU parallax to `targetRef`,
 * measuring layout position from the untransformed `measureRef` so transforms never feed back
 * into scroll geometry. Automatically sleeps at rest and respects `prefers-reduced-motion`.
 */
export function useSmoothParallax<
  MeasureEl extends HTMLElement = HTMLDivElement,
  TargetEl extends HTMLElement = HTMLDivElement
>(options: SmoothParallaxOptions = {}) {
  const measureRef = useRef<MeasureEl | null>(null);
  const targetRef = useRef<TargetEl | null>(null);

  const mode = options.mode ?? DEFAULT_OPTIONS.mode;
  const travelY = options.travelY ?? DEFAULT_OPTIONS.travelY;
  const travelX = options.travelX ?? DEFAULT_OPTIONS.travelX;
  const xFrom = options.xFrom;
  const xTo = options.xTo;
  const yFrom = options.yFrom;
  const yTo = options.yTo;
  const arrivalSpan = options.arrivalSpan ?? DEFAULT_OPTIONS.arrivalSpan;
  const baseScale = options.baseScale ?? DEFAULT_OPTIONS.baseScale;
  const scaleFrom = options.scaleFrom ?? baseScale;
  const scaleTo = options.scaleTo ?? baseScale;
  const rangePx = options.rangePx ?? DEFAULT_OPTIONS.rangePx;
  const stiffness = options.stiffness ?? DEFAULT_OPTIONS.stiffness;
  const opacityFrom = options.opacityFrom ?? DEFAULT_OPTIONS.opacityFrom;
  const opacityTo = options.opacityTo ?? DEFAULT_OPTIONS.opacityTo;
  const rotateFrom = options.rotateFrom ?? DEFAULT_OPTIONS.rotateFrom;
  const rotateTo = options.rotateTo ?? DEFAULT_OPTIONS.rotateTo;
  const rotateXFrom = options.rotateXFrom ?? DEFAULT_OPTIONS.rotateXFrom;
  const rotateXTo = options.rotateXTo ?? DEFAULT_OPTIONS.rotateXTo;
  const minWidth = options.minWidth ?? DEFAULT_OPTIONS.minWidth;
  const disabled = options.disabled ?? DEFAULT_OPTIONS.disabled;

  const regRef = useRef<ParallaxRegistration | null>(null);

  useEffect(() => {
    const measureEl = measureRef.current;
    const targetEl = targetRef.current;
    if (!measureEl || !targetEl || typeof window === "undefined") return;

    const resolved: ResolvedParallaxOptions = {
      mode,
      travelY,
      travelX,
      xFrom,
      xTo,
      yFrom,
      yTo,
      arrivalSpan,
      baseScale,
      scaleFrom,
      scaleTo,
      rangePx,
      stiffness,
      opacityFrom,
      opacityTo,
      rotateFrom,
      rotateTo,
      rotateXFrom,
      rotateXTo,
      minWidth,
      disabled,
    };

    if (!regRef.current) {
      const registration: ParallaxRegistration = {
        measureEl,
        targetEl,
        options: resolved,
        currentX: 0,
        currentY: 0,
        currentScale: resolved.baseScale,
        currentOpacity: resolved.opacityFrom,
        currentRotate: resolved.rotateFrom,
        currentRotateX: resolved.rotateXFrom,
        targetX: 0,
        targetY: 0,
        targetScale: resolved.baseScale,
        targetOpacity: resolved.opacityFrom,
        targetRotate: resolved.rotateFrom,
        targetRotateX: resolved.rotateXFrom,
        initialized: false,
      };
      regRef.current = registration;
      parallaxManager.register(registration);
    } else {
      regRef.current.options = resolved;
      parallaxManager.kick();
    }
  }, [
    mode,
    travelY,
    travelX,
    xFrom,
    xTo,
    yFrom,
    yTo,
    arrivalSpan,
    baseScale,
    scaleFrom,
    scaleTo,
    rangePx,
    stiffness,
    opacityFrom,
    opacityTo,
    rotateFrom,
    rotateTo,
    rotateXFrom,
    rotateXTo,
    minWidth,
    disabled,
  ]);

  useEffect(() => {
    return () => {
      if (regRef.current) {
        parallaxManager.unregister(regRef.current);
        regRef.current = null;
      }
    };
  }, []);

  return { measureRef, targetRef };
}
