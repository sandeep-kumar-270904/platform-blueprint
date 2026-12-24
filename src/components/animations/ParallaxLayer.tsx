import { ReactNode } from "react";
import {
  useSmoothParallax,
  SmoothParallaxOptions,
} from "@/hooks/useSmoothParallax";

interface ParallaxLayerProps extends SmoothParallaxOptions {
  children?: ReactNode;
  /** Applied to the untransformed outer measurement container */
  className?: string;
  /** Applied to the GPU-transformed inner layer */
  innerClassName?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

/**
 * Composable GPU-accelerated parallax wrapper.
 * Keeps layout measurement on the untransformed outer box while translating/scaling the inner layer
 * smoothly on the compositor thread.
 */
export const ParallaxLayer = ({
  children,
  className = "",
  innerClassName = "",
  "aria-hidden": ariaHidden,
  ...options
}: ParallaxLayerProps) => {
  const { measureRef, targetRef } = useSmoothParallax<HTMLDivElement, HTMLDivElement>(
    options
  );

  return (
    <div ref={measureRef} className={className} aria-hidden={ariaHidden}>
      <div ref={targetRef} className={innerClassName || undefined}>
        {children}
      </div>
    </div>
  );
};
