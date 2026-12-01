"use client";

import { NavLink as Link } from "./SmartLink";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { getServerStoryBar, getStoryBar, subscribeStoryBar, type StoryBarInfo } from "@/lib/story-bar";
import { Icon } from "./Icon";
import { MobileDrawer, type DrawerLink, type DrawerPhotographer } from "./MobileDrawer";
import styles from "./Nav.module.css";

const NAV_LINKS = [
  { label: "Explore", href: "/explore" },
  { label: "Themes", href: "/themes" },
  { label: "Artists", href: "/artists" },
  { label: "About", href: "/about" },
  { label: "Shop", href: "/shop" },
  { label: "Submit", href: "/submit" },
];

// The menu also carries Contact and Random (the desktop header has no
// room for Contact; its Random is the shuffle icon beside Search). Random
// goes to a random story via /random.
const DRAWER_LINKS: DrawerLink[] = [
  ...NAV_LINKS,
  { label: "Contact", href: "/contact" },
  { label: "Random", href: "/random", icon: "shuffle" },
];

const DEAD_ZONE = 16;
const REVEAL_DELTA = 8;
/** On a story, scrolling down past this share of the screen (the hero)
 *  swaps in the story bar instead of hiding the nav. */
const STORY_AFTER = 0.75;

export function NavClient({ recent }: { recent: DrawerPhotographer[] }) {
  const [hidden, setHidden] = useState(false);
  // Watermark: on once the reader is past the top of the page, off
  // while the footer (which carries its own wordmark) is on screen.
  const [scrolled, setScrolled] = useState(false);
  const [footerInView, setFooterInView] = useState(false);
  // Story bar: set by the story page (StoryBarData), shown in the nav
  // slot while reading down a story; scrolling up brings the primary
  // bar back.
  const story = useSyncExternalStore(subscribeStoryBar, getStoryBar, getServerStoryBar);
  // The story the bar was switched on for; a new page starts on the
  // primary bar because the stored story no longer matches.
  const [storyOn, setStoryOn] = useState<StoryBarInfo | null>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();
  const lastY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    // Reading progress along the bar's bottom edge, written straight to
    // the element so scrolling doesn't re-render the nav.
    const updateProgress = () => {
      const el = progressRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      el.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0})`;
    };
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const dy = y - lastY.current;

        const current = getStoryBar();
        if (y < DEAD_ZONE) {
          setHidden(false);
          setStoryOn(null);
        } else if (dy > 0) {
          if (current && y > window.innerHeight * STORY_AFTER) {
            setStoryOn(current);
            setHidden(false);
          } else {
            setHidden(true);
          }
        } else if (dy < -REVEAL_DELTA) {
          setHidden(false);
          setStoryOn(null);
        }
        updateProgress();

        setScrolled(y > 320);
        lastY.current = y;
        ticking.current = false;
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updateProgress);
    const footer = document.querySelector("footer");
    const io = footer
      ? new IntersectionObserver(([e]) => setFooterInView(e.isIntersecting))
      : null;
    if (footer && io) io.observe(footer);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", updateProgress);
      io?.disconnect();
    };
  }, []);

  const showMark = scrolled && !footerInView;
  const showStory = story !== null && storyOn === story;

  return (
    <>
    {/* The TPJ mark sits in the bottom-right corner once the reader has
        scrolled (large screens only), so the brand is always on screen. */}
    <Link
      href="/"
      className={styles.watermark}
      data-on={showMark ? "" : undefined}
      aria-label="The Photographic Journal, front page"
      aria-hidden={showMark ? undefined : true}
      tabIndex={showMark ? undefined : -1}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/svg/tpj_white.svg" alt="" />
    </Link>
    <header className={`${styles.nav}${hidden ? " " + styles.hidden : ""}`} data-story={showStory ? "" : undefined}>
      <Link href="/" className={styles.brand} aria-label="The Photographic Journal" inert={showStory}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/svg/wordmark.svg"
          alt="The Photographic Journal"
          className={styles.wordmark}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/svg/tpj_black.svg" alt="TPJ" className={styles.mark} />
      </Link>

      <nav className={styles.links} aria-label="Primary" inert={showStory}>
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`${styles.link} ${styles.desktopLink}`}
          >
            {link.label}
          </Link>
        ))}
        {/* Prefetch off: /random answers router prefetches with an empty
            204 so each click lands on a fresh pick. */}
        <Link
          href="/random"
          prefetch={false}
          aria-label="Random"
          className={`${styles.search} ${styles.shuffle}`}
        >
          <Icon name="shuffle" />
        </Link>
        {/* Opens the search overlay (SearchOverlay); a modified click
            or no JavaScript still reaches /search. */}
        <Link href="/search" aria-label="Search (⌘K)" className={styles.search} data-open-search>
          <Icon name="search" />
        </Link>
        <MobileDrawer
          links={DRAWER_LINKS}
          recent={recent}
          trigger={
            <button type="button" aria-label="Open menu" className={styles.hamburger}>
              <span />
              <span />
              <span />
            </button>
          }
        />
      </nav>

      {story && (
        <div className={styles.story} data-on={showStory ? "" : undefined} inert={!showStory}>
          <Link href="/" className={styles.storyMark} aria-label="The Photographic Journal">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/svg/tpj_black.svg" alt="" />
          </Link>
          <p className={styles.storyTitle}>
            <span className={styles.storyName}>{story.title}</span>
            {story.artist && <span className={styles.storyArtist}> · {story.artist}</span>}
          </p>
          <div className={styles.storyJumps}>
            {story.hasArtist && (
              <a href="#about-heading" className={styles.link}>
                About the artist
              </a>
            )}
            {story.nextHref && (
              <Link href={story.nextHref} className={styles.link}>
                Next story <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
          <MobileDrawer
            links={DRAWER_LINKS}
            recent={recent}
            trigger={
              <button type="button" aria-label="Open menu" className={styles.hamburger}>
                <span />
                <span />
                <span />
              </button>
            }
          />
        </div>
      )}
      {/* Reading progress on every page, along the bar's bottom edge;
          it stays at the top of the window when the bar slides away.
          Keyed by page, so a new page starts it from zero. */}
      <span key={pathname} className={styles.progress} aria-hidden="true">
        <span ref={progressRef} />
      </span>
    </header>
    </>
  );
}
