"use client";

import Link from "./SmartLink";
import { useEffect, useRef, useState } from "react";
import { ArticleCard } from "./ArticleCard";
import { ContentTypeChip } from "./ContentTypeChip";
import { ThemeThumbnail } from "./ThemeThumbnail";
import { THEMES } from "@/lib/themes";
import type { RecentEssay } from "@/lib/queries/recent-essays";
import { useRippleSwap } from "@/lib/use-ripple-swap";
import styles from "./ThemeBrowser.module.css";

type Props = {
  groups: Record<string, RecentEssay[]>;
  /** Covers beyond the 3 shown, for the count tile's 2×2 mosaic. */
  extras?: Record<string, RecentEssay[]>;
  /** Published articles per theme slug. */
  counts?: Record<string, number>;
};

// Switching themes runs the site's card swap (lib/use-ripple-swap.ts):
// the panel fades out, remounts, and the new cards ripple in.

const PANEL_ID = "theme-panel";
const tabId = (slug: string) => `theme-tab-${slug}`;

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function Cards({ essays }: { essays: RecentEssay[]; }) {
  return essays.map((essay) => (
    <div key={essay.id}>
      <ArticleCard
        variant="3up"
        article={{
          title: essay.title,
          date: essay.date,
          href: `/essay/${essay.slug}`,
          contentTypeLabel: "Photo Essay",
        }}
      />
    </div>
  ));
}

export function ThemeBrowser({ groups, extras = {}, counts = {} }: Props) {
  // activeSlug drives the tabs; shownSlug drives the panel and trails
  // activeSlug by the outgoing fade of the card swap.
  const [activeSlug, setActiveSlug] = useState(THEMES[0].slug);
  const { shown: shownSlug, gridKey, ref: panelRef } = useRippleSwap(activeSlug, activeSlug);

  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const mounted = useRef(false);

  const cards = groups[shownSlug] ?? [];
  const activeCount = counts[shownSlug] ?? 0;
  const shownTheme = THEMES.find((t) => t.slug === shownSlug) ?? THEMES[0];
  const remaining = activeCount - cards.length;
  const tileImages = (extras[shownSlug] ?? [])
    .map((e) => (e.featuredImage ? { src: e.featuredImage.src, alt: "" } : null))
    .filter((i): i is { src: string; alt: string } => i !== null)
    .slice(0, 4);

  const select = (slug: string) => setActiveSlug(slug);

  // Fade whichever edge of the tab row has more themes past it.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () => {
      const max = list.scrollWidth - list.clientWidth;
      list.toggleAttribute("data-more-start", list.scrollLeft > 2);
      list.toggleAttribute("data-more-end", max - list.scrollLeft > 2);
    };
    update();
    list.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  // Keep the active word in view in the scrolling row.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const list = listRef.current;
    const tab = tabRefs.current.get(activeSlug);
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const pad = parseFloat(getComputedStyle(list).scrollPaddingInlineStart) || 0;
    const left = tab.offsetLeft - pad;
    const right = tab.offsetLeft + tab.offsetWidth + pad;
    if (left >= list.scrollLeft && right <= list.scrollLeft + list.clientWidth) return;
    list.scrollTo({ left, behavior: reducedMotion() ? "auto" : "smooth" });
  }, [activeSlug]);

  // ARIA APG tablist: arrows move focus and select (selection follows
  // focus); Home/End jump to the ends.
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const len = THEMES.length;
    let next: number;
    if (e.key === "ArrowRight") next = (index + 1) % len;
    else if (e.key === "ArrowLeft") next = (index - 1 + len) % len;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = len - 1;
    else return;
    e.preventDefault();
    const slug = THEMES[next].slug;
    select(slug);
    tabRefs.current.get(slug)?.focus();
  };


  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <h2 id="themes-label" className={styles.label} data-reveal>
          Themes
        </h2>
        <Link href="/themes" className={styles.exploreLink} data-reveal>
          Explore themes
          <span className={styles.exploreArrow} aria-hidden="true">
            →
          </span>
        </Link>
      </div>

      <div
        ref={listRef}
        className={styles.list}
        role="tablist"
        aria-labelledby="themes-label"
        data-reveal-children
      >
        {THEMES.map((theme, index) => {
          const isActive = theme.slug === activeSlug;
          const count = counts[theme.slug];
          return (
            <button
              key={theme.slug}
              ref={(el) => {
                tabRefs.current.set(theme.slug, el);
              }}
              type="button"
              role="tab"
              id={tabId(theme.slug)}
              aria-selected={isActive}
              aria-controls={PANEL_ID}
              tabIndex={isActive ? 0 : -1}
              className={styles.tab}
              onClick={() => select(theme.slug)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              <span className={styles.word}>
                {theme.name}
                {count ? (
                  <span className={styles.count}>
                    <span className={styles.srOnly}>, </span>
                    {count}
                    <span className={styles.srOnly}> stories</span>
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* The live panel shares one grid cell with an invisible copy of
          every theme's cards, so the stage is always as tall as the
          tallest set and swapping never moves the page. */}
      <div className={styles.stage}>
        <div
          key={gridKey}
          ref={panelRef}
          id={PANEL_ID}
          role="tabpanel"
          aria-labelledby={tabId(activeSlug)}
          className={styles.cards}
          data-reveal-children
        >
          {cards.map((essay) => (
            <div key={essay.id}>
              <ArticleCard
                variant="3up"
                article={{
                  title: essay.title,
                  date: essay.date,
                  href: `/essay/${essay.slug}`,
                  contentTypeLabel: "Photo Essay",
                  featuredImage: essay.featuredImage ?? undefined,
                  photographer: essay.photographerName,
                }}
              />
            </div>
          ))}
          {remaining > 0 && (
            <div key="more">
              {/* The whole theme behind one link: the cover mosaic with the
                  count left, then the theme named like a card title, with
                  its one-line question. */}
              <Link href={`/theme/${shownSlug}`} className={styles.more}>
                <div className={styles.moreTile} data-pz>
                  <div className="pz-media" style={{ position: "absolute", inset: 0 }}>
                    <ThemeThumbnail images={tileImages} fillParent />
                  </div>
                  <span className={styles.moreCount} aria-hidden="true">+{remaining}</span>
                </div>
                <div className={styles.moreText}>
                  <ContentTypeChip label="Theme" size="medium" />
                  <h3 className={styles.moreTitle}>
                    Explore {shownTheme.name}
                    <span className={styles.srOnly}>, all {activeCount} stories</span>
                  </h3>
                  <p className={styles.morePrompt}>{shownTheme.prompt}</p>
                </div>
              </Link>
            </div>
          )}
        </div>
        {THEMES.map((theme) => (
          <div key={theme.slug} className={`${styles.cards} ${styles.sizer}`} aria-hidden="true" inert>
            <Cards essays={groups[theme.slug] ?? []} />
          </div>
        ))}
      </div>
    </section>
  );
}
