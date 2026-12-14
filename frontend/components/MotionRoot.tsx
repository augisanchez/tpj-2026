"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoStage } from "./LogoStage";

/**
 * The site's motion system (docs/MOTION-PLAN.md), rebuilt 12/2026 to fail
 * open: content is visible by default and motion only ever adds to it.
 *
 * The rule: nothing is hidden by a static style that waits for a browser
 * signal. A hidden state exists only inside a CSS animation, whose end
 * state is the element's normal, visible style. If a signal never comes
 * (Safari pausing requestAnimationFrame, a missed load event, a stalled
 * script), the cost is a missing animation, never missing content.
 *
 *  1. Scroll reveals: blocks marked data-reveal / data-reveal-children /
 *     inside data-reveal-scope are visible in the HTML. When one is about
 *     to enter from below, it gets .rv-play: a rise, wipe or line-by-line
 *     entrance that starts hidden and ends visible. Blocks already on
 *     screen (first load, a jump, a restored scroll) never animate.
 *  2. Page to page: no click takeover and no exit. Next.js navigates as
 *     usual. When the new page's DOM lands, its first screen plays the
 *     entrance (before first paint, from a MutationObserver, so nothing
 *     flashes). The logo overlay shows only if the page takes over 250ms.
 *     Back/forward: no logo, no entrance.
 *  3. Images: always visible. Loading ones show the skeleton or blur-up
 *     behind them; on load they fade or focus in (data-anim + data-ld).
 *  4. Hover: [data-pz] frames get a pointer-driven zoom and drift (fine
 *     pointers only); CSS does the motion, this sets the vars.
 *
 * Reduced motion: no entrances, no logo hold, no pointer drift.
 */

const WAVE_MS = 650;
const WAVE_CAP_MS = 1100;
/** Longest entrance (line titles: 820ms + 60ms a line) plus the wave cap,
 *  after which .rv-play is removed so a later display change can't replay it. */
const PLAY_CLEANUP_MS = WAVE_CAP_MS + 2200;
/** The logo only appears when the next page takes longer than this. */
const LOGO_DELAY_MS = 250;
/** Give up on the logo if the page never arrives (CSS lifts it at 8s too). */
const LOGO_CAP_MS = 8000;
/** New first-screen blocks that stream in this soon after arrival still
 *  join the entrance. */
const ARRIVAL_WINDOW_MS = 400;
/** Reveal a block entering from below this far ahead of the viewport edge,
 *  so its hidden first frame is never on screen. */
const ENTER_MARGIN = "0px 0px 6% 0px";

const REVEAL_SELECTOR =
  "[data-reveal], [data-reveal-children] > *, [data-reveal-scope] figure";
const IMG_SELECTOR = "img[data-fade], [data-img-body] img";

const trimSlash = (p: string) => p.replace(/\/+$/, "") || "/";

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Wrap a text-only element's words into masked lines. Re-splits when
 *  React has replaced the text since (a reused title on a new page). */
function splitLines(el: HTMLElement) {
  if (el.dataset.rvSplit && el.querySelector(".rv-line")) return;
  if ([...el.childNodes].some((n) => n.nodeType !== Node.TEXT_NODE)) return;
  const text = el.textContent ?? "";
  const words = text.trim().split(/\s+/);
  if (!words.length || !words[0]) return;
  el.setAttribute("aria-label", text.trim());
  el.textContent = "";
  const spans = words.map((w, i) => {
    const s = document.createElement("span");
    s.textContent = w + (i < words.length - 1 ? " " : "");
    s.setAttribute("aria-hidden", "true");
    el.appendChild(s);
    return s;
  });
  const lines: HTMLSpanElement[][] = [];
  let top = -1;
  for (const s of spans) {
    if (s.offsetTop !== top) {
      lines.push([]);
      top = s.offsetTop;
    }
    lines[lines.length - 1].push(s);
  }
  el.textContent = "";
  lines.forEach((ws, li) => {
    const line = document.createElement("span");
    line.className = "rv-line";
    line.setAttribute("aria-hidden", "true");
    const inner = document.createElement("span");
    inner.className = "rv-line-inner";
    inner.style.setProperty("--rv-li", String(li));
    inner.textContent = ws.map((w) => w.textContent).join("");
    line.appendChild(inner);
    el.appendChild(line);
  });
  el.dataset.rvSplit = "1";
}

/** A split title whose text React replaced: drop the stale label. */
function unsplitIfReplaced(el: HTMLElement) {
  if (el.dataset.rvSplit && !el.querySelector(".rv-line")) {
    delete el.dataset.rvSplit;
    el.removeAttribute("aria-label");
  }
}

export function MotionRoot() {
  const pathname = usePathname();
  const [logoVisible, setLogoVisible] = useState(false);

  // Page-change state, set by internal link clicks and back/forward.
  const nav = useRef<{
    from: string;
    kind: "push" | "pop";
    hash: boolean;
    arrivedAt: number | null;
  } | null>(null);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  /* ---------------- reveals + images ---------------- */

  useEffect(() => {
    const root = document.documentElement;
    const motion = !reducedMotion();
    const seen = new WeakSet<Element>();

    // Entrance: each block's delay grows with its distance from the
    // batch's top-left corner, so a grid ripples diagonally. Positions are
    // measured on the page, not the viewport, so it works mid-scroll.
    const play = (els: HTMLElement[]) => {
      if (!motion || !els.length) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pos = new Map(
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [el, { top: r.top + window.scrollY, left: r.left }];
        }),
      );
      const minTop = Math.min(...els.map((el) => pos.get(el)!.top));
      const minLeft = Math.min(...els.map((el) => pos.get(el)!.left));
      for (const el of els) {
        const p = pos.get(el)!;
        const wave = ((p.left - minLeft) / vw + (p.top - minTop) / vh) * WAVE_MS;
        const delay = Math.round(Math.min(wave, WAVE_CAP_MS));
        if (el.dataset.reveal === "lines") splitLines(el);
        el.style.setProperty("--rv-d", `${delay}ms`);
        if (el.classList.contains("rv-play")) {
          // Restart on a node React reused for the new page.
          el.classList.remove("rv-play");
          void el.offsetWidth;
        }
        el.classList.add("rv-play");
        window.setTimeout(() => el.classList.remove("rv-play"), delay + PLAY_CLEANUP_MS);
      }
    };

    // Blocks about to enter from below play as they come in. Anything that
    // reports in while already well inside the viewport (a jump link, a
    // fling) is left as it is: it has already been seen.
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              const vh = window.innerHeight;
              const batch: HTMLElement[] = [];
              for (const e of entries) {
                if (!e.isIntersecting) continue;
                io?.unobserve(e.target);
                if (e.boundingClientRect.top > vh * 0.8) batch.push(e.target as HTMLElement);
              }
              play(batch);
            },
            { rootMargin: ENTER_MARGIN },
          );

    const onScreen = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > 0;
    };
    // On the new page's first screen, by page position (the scroll may
    // not have reset yet when this runs).
    const onFirstScreen = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.top + window.scrollY < window.innerHeight && (r.width > 0 || r.height > 0);
    };

    // Watch blocks still below the viewport. Visible ones are left alone.
    const watch = (el: HTMLElement) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (!io || !motion) return;
      if (!onScreen(el)) io.observe(el);
    };

    // Images: shown at all times. Ones still loading get data-anim so they
    // fade (or, with a blur-up, focus) in when data-ld lands on load.
    const markImage = (img: HTMLImageElement, firstLoad: boolean) => {
      if (img.dataset.ldSeen) return;
      img.dataset.ldSeen = "1";
      if (img.complete) {
        img.dataset.ld = "1";
        return;
      }
      // First screen at boot streams in as it arrives (page speed), except
      // blur-ups, which focus in over their placeholder.
      if (firstLoad && onScreen(img) && img.dataset.lqip === undefined) return;
      img.dataset.anim = "";
    };
    const onLoaded = (e: Event) => {
      const t = e.target;
      if (t instanceof HTMLImageElement && t.matches(IMG_SELECTOR)) t.dataset.ld = "1";
    };
    document.addEventListener("load", onLoaded, true);
    document.addEventListener("error", onLoaded, true);

    // Article body photos carry their blur-up source as data-lqip-src
    // (lib/media.ts); apply it as each nears the viewport.
    const lqipIo =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              for (const e of entries) {
                if (!e.isIntersecting) continue;
                const img = e.target as HTMLImageElement;
                lqipIo?.unobserve(img);
                const u = img.dataset.lqipSrc;
                if (img.complete || !u || !u.startsWith("https://")) continue;
                img.style.setProperty("--lqip", `url("${u}")`);
                img.dataset.lqip = "";
              }
            },
            { rootMargin: "600px 0px" },
          );
    const watchLqip = (img: HTMLImageElement) => {
      if (!lqipIo || img.dataset.lqipSeen || !img.dataset.lqipSrc) return;
      img.dataset.lqipSeen = "1";
      if (!img.complete) lqipIo.observe(img);
    };

    // First load: everything is already visible; set up what comes next.
    document.querySelectorAll<HTMLImageElement>(IMG_SELECTOR).forEach((img) => markImage(img, true));
    document.querySelectorAll<HTMLImageElement>("img[data-lqip-src]").forEach(watchLqip);
    document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach(watch);
    root.classList.add("img-fade", "motion-ready");
    if (motion) root.classList.add("motion-on");

    // A new page's first screen, once per navigation.
    let arrivalTimer = 0;
    const arrive = () => {
      const n = nav.current;
      if (!n || n.arrivedAt !== null) return;
      if (trimSlash(window.location.pathname) === trimSlash(n.from)) return;
      const main = document.querySelector("main");
      if (!main || !main.children.length || main.querySelector('[data-logo-stage="inline"]')) return;
      n.arrivedAt = performance.now();
      clearTimers();
      setLogoVisible(false);
      // Next.js keeps the scroll position while the new page is in view,
      // so a link click lands mid-page unless we reset it. Before paint,
      // so the old position never shows. Back/forward keep the browser's
      // restore; links to an anchor keep their jump.
      if (n.kind === "push" && !n.hash) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      }
      if (n.kind === "pop" || !motion) return;
      const first: HTMLElement[] = [];
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        seen.add(el);
        if (onFirstScreen(el)) first.push(el);
        else if (io) io.observe(el);
      });
      document.body.classList.add("is-arriving");
      window.clearTimeout(arrivalTimer);
      arrivalTimer = window.setTimeout(() => document.body.classList.remove("is-arriving"), 320);
      play(first);
    };

    // New DOM (route changes, streamed content, client-rendered lists).
    // MutationObserver callbacks run before the next paint, so an entrance
    // added here starts hidden on its very first frame: no flash.
    const mo = new MutationObserver(() => {
      arrive();
      const n = nav.current;
      const inWindow =
        motion && n && n.kind === "push" && n.arrivedAt !== null &&
        performance.now() - n.arrivedAt < ARRIVAL_WINDOW_MS;
      const late: HTMLElement[] = [];
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        if (el.dataset.reveal === "lines") unsplitIfReplaced(el);
        if (seen.has(el)) return;
        if (inWindow && onFirstScreen(el)) {
          seen.add(el);
          late.push(el);
        } else {
          watch(el);
        }
      });
      play(late);
      document.querySelectorAll<HTMLImageElement>(IMG_SELECTOR).forEach((img) => markImage(img, false));
      document.querySelectorAll<HTMLImageElement>("img[data-lqip-src]:not([data-lqip-seen])").forEach(watchLqip);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io?.disconnect();
      lqipIo?.disconnect();
      window.clearTimeout(arrivalTimer);
      document.removeEventListener("load", onLoaded, true);
      document.removeEventListener("error", onLoaded, true);
    };
  }, []);

  /* ---------------- page to page ---------------- */

  // Note the page change; never intercept it. The logo covers a slow load.
  useEffect(() => {
    const start = (kind: "push" | "pop", hash = false) => {
      clearTimers();
      nav.current = { from: window.location.pathname, kind, hash, arrivedAt: null };
      if (kind === "pop" || reducedMotion()) return;
      const from = window.location.pathname;
      timers.current.push(
        window.setTimeout(() => {
          if (nav.current?.arrivedAt === null && window.location.pathname === from) setLogoVisible(true);
        }, LOGO_DELAY_MS),
        window.setTimeout(() => setLogoVisible(false), LOGO_CAP_MS),
      );
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as HTMLElement | null)?.closest("a");
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#") || /^(mailto|tel):/.test(href)) return;
      if (link.target === "_blank" || link.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || url.pathname.startsWith("/api/")) return;
      if (trimSlash(url.pathname) === trimSlash(window.location.pathname)) return;
      // Bubble phase, after React: a Next.js Link that takes over the click
      // calls preventDefault. Not prevented = a full page load (nothing to
      // do). A click stopped earlier (the carousel after a swipe) never
      // gets here.
      if (e.defaultPrevented) start("push", url.hash.length > 1);
    };
    const onPop = () => start("pop");
    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPop);
      clearTimers();
    };
  }, []);

  // Route committed and painted. arrive() normally ran first, from the
  // MutationObserver before paint. If it didn't, close the page change
  // here without an entrance: the page is already on screen, and starting
  // a hidden-first animation now would flash it.
  useEffect(() => {
    const n = nav.current;
    if (!n || n.arrivedAt !== null) return;
    if (trimSlash(window.location.pathname) === trimSlash(n.from)) return;
    n.arrivedAt = performance.now();
    clearTimers();
    setLogoVisible(false);
    if (n.kind === "push" && !n.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [pathname]);


  /* ---------------- pointer zoom ---------------- */

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (reducedMotion()) return;
    let current: HTMLElement | null = null;
    let raf = 0;
    let last: PointerEvent | null = null;

    const reset = (el: HTMLElement) => {
      el.classList.remove("pz-on");
      el.style.setProperty("--pz-x", "0");
      el.style.setProperty("--pz-y", "0");
    };

    const apply = () => {
      raf = 0;
      if (!last) return;
      const el = (last.target as HTMLElement | null)?.closest<HTMLElement>("[data-pz]") ?? null;
      if (el !== current) {
        if (current) reset(current);
        current = el;
        if (el) el.classList.add("pz-on");
      }
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (last.clientX - r.left) / r.width)) - 0.5;
      const y = Math.min(1, Math.max(0, (last.clientY - r.top) / r.height)) - 0.5;
      el.style.setProperty("--pz-x", x.toFixed(3));
      el.style.setProperty("--pz-y", y.toFixed(3));
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      last = e;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onLeaveDoc = () => {
      if (current) reset(current);
      current = null;
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeaveDoc);
    window.addEventListener("blur", onLeaveDoc);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeaveDoc);
      window.removeEventListener("blur", onLeaveDoc);
    };
  }, []);


  return <LogoStage variant="overlay" visible={logoVisible} />;
}
