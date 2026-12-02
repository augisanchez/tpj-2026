import { ContentTypeChip } from "./ContentTypeChip";
import { TpjImage } from "./TpjImage";
import styles from "./Hero.module.css";
import { CreditLine } from "./CreditLine";

type Props = {
  contentTypeLabel: string;
  title: string;
  subtitle?: string;
  /** Small credit line set above the title, e.g. "Photographs by …". */
  byline?: string;
  /** Secondary credit under the title, e.g. the interview portrait credit. */
  credit?: string | null;
  backgroundImage?: { src: string; alt: string; width?: number; height?: number };
  /** Piece metadata from the article pages. Not rendered in the hero. */
  wallLabel?: { photographer?: string | null; year?: number | null; count: number };
};

/**
 * Exhibition scale by title length: short titles run at full size, longer
 * ones step down so they never need more lines than the card can hold.
 * The CSS also caps the size so the longest word always fits the width.
 */
function titleScale(title: string): "xl" | "l" | "m" | "s" {
  const n = title.trim().length;
  if (n <= 24) return "xl";
  if (n <= 40) return "l";
  if (n <= 64) return "m";
  return "s";
}

/** Lines a title is budgeted for: about 13 characters a line at
 *  exhibition size. Up to 13 characters is one line and the size rules
 *  above apply unchanged; past that, the CSS caps the title to 40% of
 *  the hero's height across this many lines, so a long title can never
 *  climb over the photograph. */
function titleLines(title: string): number {
  // Fractional on purpose: the size then falls smoothly with length
  // instead of jumping at each 13-character step.
  return Math.max(1, Math.round((title.trim().length / 13) * 100) / 100);
}

/** Longest word in "lowercase character widths"; capitals and wide
 *  glyphs (M, W) count extra so an all-caps word still fits. */
function longestWord(title: string): number {
  const width = (w: string) =>
    [...w].reduce((sum, c) => sum + (/[MWmw]/.test(c) ? 1.5 : /[A-Z0-9]/.test(c) ? 1.3 : 1), 0);
  return Math.max(4, ...title.trim().split(/\s+/).map((w) => Math.ceil(width(w))));
}

export function Hero({
  contentTypeLabel,
  title,
  subtitle,
  byline,
  credit,
  backgroundImage,
  wallLabel,
}: Props) {
  // The byline alone: no photo count in the hero (Nov 2026). wallLabel
  // is still passed by the pages but no longer shown here.
  void wallLabel;
  const meta = byline || null;
  return (
    <div className={styles.outer}>
      {/* The frame carries the scroll widening (Hero.module.css); the card
          keeps its own entrance wipe, so the two clips never collide. */}
      <div className={styles.frame}>
        <div className={styles.card} data-reveal="wipe">
          {backgroundImage && (
            <TpjImage
              className={styles.image}
              src={backgroundImage.src}
              alt={backgroundImage.alt}
              sizes="100vw"
              width={backgroundImage.width}
              priority
            />
          )}
          <div className={styles.gradient} aria-hidden="true" />
          <div className={styles.stack}>
            {/* Same order as the homepage hero card: tag, title, then
                the byline under the title (no blurb on detail pages). */}
            <div className={styles.eyebrowRow} data-reveal>
              <ContentTypeChip label={contentTypeLabel} size="large" />
            </div>
            <h1
              className={styles.title}
              data-scale={titleScale(title)}
              style={{ ["--lw" as string]: longestWord(title), ["--lines" as string]: titleLines(title) }}
              data-reveal="lines"
            >
              {title}
            </h1>
            {subtitle && <p className={styles.subtitle} data-reveal>{subtitle}</p>}
            {meta && <p className={`${styles.byline} ${styles.underTitle}`} data-reveal><CreditLine text={meta} /></p>}
            {credit && <p className={`${styles.byline} ${styles.portraitCredit}`} data-reveal>{credit}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
