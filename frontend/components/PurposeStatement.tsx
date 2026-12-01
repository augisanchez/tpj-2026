import Link from "./SmartLink";
import { CONTENT_TYPES, type ContentType } from "@/lib/content-types";
import type { ArchiveCounts } from "@/lib/queries/archive-counts";
import styles from "./PurposeStatement.module.css";

const TYPES: ContentType[] = ["essay", "interview", "feature"];

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * What TPJ is, then what's in it: the purpose sentence heads the
 * latest-stories strip, with the archive's live counts under it, each
 * linking to that slice of Explore. The strip itself follows directly
 * (app/page.tsx), so the sentence, the counts and the stories read as
 * one block.
 */
export function PurposeStatement({ counts }: { counts?: ArchiveCounts | null }) {
  const items = counts
    ? [
        ...TYPES.filter((t) => counts[`${t}s` as const] > 0).map((t) => {
          const n = counts[`${t}s` as const];
          return { href: `/explore?type=${t}`, label: `${fmt(n)} ${n === 1 ? CONTENT_TYPES[t].one : CONTENT_TYPES[t].many}` };
        }),
        ...(counts.photographers > 0
          ? [{ href: "/artists", label: `${fmt(counts.photographers)} ${counts.photographers === 1 ? "artist" : "artists"}` }]
          : []),
      ]
    : [];

  return (
    <section className={styles.section} aria-label="About the publication">
      <p className={styles.statement} data-reveal>
        The Photographic Journal publishes photo essays, photographer
        interviews, and topical features that explore creativity and
        artistic intent.
      </p>
      <div className={styles.row} data-reveal>
        {items.length > 0 && (
          <ul className={styles.counts} aria-label="In the archive">
            {items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={styles.count}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/explore" className={styles.all}>
          Explore the archive
          <span className={styles.arrow} aria-hidden="true">
            →
          </span>
        </Link>
      </div>
    </section>
  );
}
