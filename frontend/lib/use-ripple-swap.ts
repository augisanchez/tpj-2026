"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/**
 * The one card-swap transition (filters, tabs, view switches, Shuffle).
 *
 * When `key` changes, the grid on screen fades out at the site's exit
 * timing (--dur-exit, --ease-in in globals.css). Then the new content
 * mounts under the new key, and MotionRoot plays the site's ripple on
 * its data-reveal-children: cards rise in a diagonal wave from the
 * top-left, the same as every grid on first view.
 *
 * Until the fade finishes, `shown` keeps the outgoing content, so cards
 * never change under a fading grid. While the key stays the same
 * (Load more, live search), `shown` follows `value` directly and new
 * cards ripple in on their own.
 *
 * Usage: render the grid from `shown`, with `key={gridKey}` and
 * `ref={ref}` on the element that carries data-reveal-children.
 * Reduced motion: no fade, the new grid appears at once.
 */
export const SWAP_EXIT_MS = 220; // --dur-exit
const EASE_IN = "cubic-bezier(0.7, 0, 0.84, 0)"; // --ease-in

export function useRippleSwap<T>(value: T, key: string) {
  const [state, setState] = useState({ key, value });
  // The newest value, for the commit at the end of the fade.
  const latest = useRef({ key, value });
  useLayoutEffect(() => {
    latest.current = { key, value };
  });
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (key === state.key) return;
    const commit = () => setState(latest.current);
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      commit();
      return;
    }
    // One keyframe: fades from wherever a running entrance has got to.
    el.animate([{ opacity: 0 }], { duration: SWAP_EXIT_MS, easing: EASE_IN, fill: "forwards" });
    const t = window.setTimeout(commit, SWAP_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [key, state.key]);

  return {
    shown: state.key === key ? value : state.value,
    gridKey: state.key,
    ref: ref as RefObject<never>,
  };
}
