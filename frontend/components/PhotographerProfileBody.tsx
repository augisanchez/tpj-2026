"use client";

import { useState } from "react";
import { useRippleSwap } from "@/lib/use-ripple-swap";
import { ArticleCard } from "./ArticleCard";
import { EmptyState } from "./EmptyState";
import { PhotographerAvatar } from "./PhotographerAvatar";
import styles from "./PhotographerProfile.module.css";
import type { Photographer } from "@/lib/queries/photographer-by-slug";
import type { PhotographerArticle } from "@/lib/queries/photographer-articles";
import { TYPE_LABELS, countByType, countOf } from "@/lib/content-types";

const TYPE_LABEL = TYPE_LABELS;

type Props = {
  photographer: Photographer;
  articles: PhotographerArticle[];
  /** Interviews this person conducted. Empty for photographer-only profiles. */
  interviewsConducted?: PhotographerArticle[];
  /** Pieces someone else shot that this photographer appears in. */
  appearsIn?: PhotographerArticle[];
  featuresWritten?: PhotographerArticle[];
};

type View = "photographs" | "interviews" | "writing" | "appears";

// Entrance: the same reveals as every other page (MotionRoot): the
// portrait wipes up, the text rises, the work grid ripples. Switching
// the Photographs / Interviews tabs runs the site's card swap.

export function PhotographerProfileBody({
  photographer,
  articles,
  interviewsConducted = [],
  appearsIn = [],
  featuresWritten = [],
}: Props) {
  const totalArticles = articles.length;
  const totalInterviews = interviewsConducted.length;
  const totalAppears = appearsIn.length;
  const totalWritten = featuresWritten.length;
  const isInterviewer = totalInterviews > 0;
  // Tabs appear only when there's more than one body of work to switch
  // between. Photographs always lead when they exist.
  const views = (
    [
      ["photographs", "Photographs", totalArticles],
      ["interviews", "Interviews conducted", totalInterviews],
      ["writing", "Writing", totalWritten],
      ["appears", "Appears in", totalAppears],
    ] as const
  ).filter(([key, , count]) => count > 0 || (key === "photographs" && totalInterviews + totalAppears + totalWritten === 0));
  const hasTabs = views.length > 1;
  const [view, setView] = useState<View>(views[0]?.[0] ?? "photographs");
  const shown =
    view === "interviews" ? interviewsConducted
      : view === "writing" ? featuresWritten
      : view === "appears" ? appearsIn
      : articles;
  // Tabs run the site's card swap: fade out, remount, ripple in.
  const { shown: swappedWork, gridKey, ref: gridRef } = useRippleSwap(shown, view);

  // Earliest article year for the "since YYYY" line. Articles are sorted
  // newest first, so the last entry is oldest.
  const startYear =
    articles.length > 0
      ? new Date(articles[articles.length - 1].date).getFullYear()
      : null;

  // Meta line: location · article count line. Location reads from
  // tpj_location postmeta (exposed as `location` on Photographer).
  const metaSegments: string[] = [];
  if (photographer.location) {
    metaSegments.push(photographer.location);
  }
  if (totalArticles > 0) {
    metaSegments.push(
      `${countByType(articles, ", ")}${startYear ? ` since ${startYear}` : ""}`
    );
  }
  if (isInterviewer) {
    metaSegments.push(
      `${countOf(totalInterviews, "interview")} conducted`
    );
  }
  if (totalWritten > 0) {
    metaSegments.push(`${countOf(totalWritten, "feature")} written`);
  }
  if (totalAppears > 0) {
    metaSegments.push(`appears in ${totalAppears}`);
  }
  const metaLine = metaSegments.join("  ·  ");

  // Eyebrow names only the roles this person actually has, in the same
  // terms as the Artists role filter. A writer is never "Photographer".
  const roles = [
    totalArticles > 0 && "Photographer",
    isInterviewer && "Interviewer",
    totalWritten > 0 && "Writer",
  ].filter((r): r is string => Boolean(r));
  // "Photographer", "Photographer & Writer", "Photographer, Interviewer & Writer".
  const roleLabel =
    roles.length > 1 ? `${roles.slice(0, -1).join(", ")} & ${roles[roles.length - 1]}` : roles[0] ?? "Artist";

  return (
    <div className={styles.page}>
      <section className={styles.profile}>
        <div className={styles.cover} data-reveal="wipe">
          <PhotographerAvatar
            name={photographer.name}
            portrait={photographer.portrait ?? undefined}
            className={styles.coverImage}
            sizes="(min-width: 1024px) 480px, 100vw"
            widths={[480, 768, 960, 1440]}
            priority
          />
        </div>

        <div className={styles.meta}>
          <div className={styles.identity}>
            <p className={styles.eyebrow} data-reveal>
              {roleLabel}
            </p>
            <h1 className={styles.name} data-reveal="lines">{photographer.name}</h1>
            {metaLine && <p className={styles.locationCount} data-reveal>{metaLine}</p>}
            {photographer.representedBy && (
              <p className={styles.representedBy} data-reveal>
                Represented by {photographer.representedBy}
              </p>
            )}
          </div>

          <div className={styles.bioColumn}>
            {photographer.bio && (
              <p className={styles.bio} data-reveal>{photographer.bio}</p>
            )}
            {photographer.socials.length > 0 && (
              <div className={styles.socials} data-reveal>
                {photographer.socials.map((s) => (
                  <a
                    key={s.label}
                    className={styles.social}
                    href={s.href}
                    target={s.external ? "_blank" : undefined}
                    rel={s.external ? "noopener noreferrer" : undefined}
                  >
                    {s.label}
                    {s.external ? " ↗" : ""}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className={styles.articles}>
        {hasTabs && (
          <div
            className={styles.viewSwitch}
            data-reveal
            role="tablist"
            aria-label={`${photographer.name}'s work`}
          >
            {views.map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`view-${key}`}
                aria-selected={view === key}
                aria-controls="photographer-work"
                className={styles.viewTab}
                onClick={() => setView(key)}
              >
                {label} <span className={styles.viewCount}>{count}</span>
              </button>
            ))}
          </div>
        )}
        <div
          id="photographer-work"
          role={hasTabs ? "tabpanel" : undefined}
          aria-labelledby={hasTabs ? `view-${view}` : undefined}
          className={styles.workPanel}
        >
          {swappedWork.length > 0 ? (
            <>
              {!hasTabs && (
                <p className={styles.articlesHead}>
                  {countByType(articles)}
                </p>
              )}
              <div className={styles.grid} key={gridKey} ref={gridRef} data-reveal-children>
                {swappedWork.map((a) => (
                  <ArticleCard
                    key={a.id}
                    variant="5up"
                    // The profile grid is three across the full width on
                    // desktop, two on tablets, one on phones.
                    sizes="(min-width: 1025px) 33vw, (min-width: 641px) 50vw, 100vw"
                    article={{
                      title: a.title,
                      date: a.date,
                      href: `/${a.contentType}/${a.slug}`,
                      contentTypeLabel: TYPE_LABEL[a.contentType],
                      featuredImage: a.featuredImage ?? undefined,
                    }}
                  />
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              heading={
                view === "interviews"
                  ? `No interviews by ${photographer.name} in the archive yet.`
                  : `No photographs by ${photographer.name} in the archive yet.`
              }
              note={
                hasTabs
                  ? undefined
                  : "Check back after the next issue ships."
              }
            />
          )}
        </div>
      </section>
    </div>
  );
}
