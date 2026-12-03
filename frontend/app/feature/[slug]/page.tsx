import { NOT_FOUND_META } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { notFound } from "next/navigation";
import { ArticleEndMatter } from "@/components/ArticleEndMatter";
import { ArticlePrefooter } from "@/components/ArticlePrefooter";
import { ArticleBody } from "@/components/ArticleBody";
import { CameraSignoff } from "@/components/CameraSignoff";
import { EssayIntro } from "@/components/EssayIntro";
import { Hero } from "@/components/Hero";
import { StoryBarData } from "@/components/StoryBarData";
import { ContinueThread } from "@/components/ContinueThread";
import { buildThread, fetchArtistMore, fromRecent } from "@/lib/queries/related-stories";
import { hangPlates } from "@/lib/exhibition";
import { formatPhotographerNames } from "@/lib/photographer-types";
import { fetchFeatureBySlug } from "@/lib/queries/feature-by-slug";
import { previewTarget } from "@/lib/preview";
import { fetchRecentFeatures } from "@/lib/queries/recent-features";
import { normalizeSlug } from "@/lib/text-utils";
import type { Metadata } from "next";
import { describe, pageMetadata, articleJsonLd, isoDate } from "@/lib/seo";

// Render each page on its first visit, then serve it from Vercel's
// cache (refreshed hourly, or immediately when WordPress saves). Without
// this the route renders on every request and every view hits the CMS.
export const revalidate = 86400;

export async function generateStaticParams() {
  return [];
}


type Props = {
  params: Promise<{ slug: string }>;
};

/**
 * Feature byline. The writer and the photographer are separate credits:
 * "Words by W  ·  Photographs by P". A review credits only its writer
 * (the reviewed artist isn't linked). One person doing both reads
 * "By X". With no credit, it's just the date.
 */
function buildFeatureByline(
  writer: string | null,
  photographer: string | null,
  formattedDate: string
): string {
  const parts: string[] = [];
  if (writer && photographer && writer !== photographer) {
    parts.push(`Words by ${writer}`, `Photographs by ${photographer}`);
  } else if (writer && photographer) {
    parts.push(`By ${writer}`);
  } else if (writer) {
    parts.push(`Words by ${writer}`);
  } else if (photographer) {
    parts.push(`Photographs by ${photographer}`);
  }
  parts.push(formattedDate);
  return parts.join("  ·  ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = normalizeSlug((await params).slug);
  if (slug.startsWith("preview-")) return { robots: { index: false } };
  const a = await fetchFeatureBySlug(slug);
  if (!a) return NOT_FOUND_META;
  const names = a.photographers.map((p) => p.name).filter(Boolean);
  return pageMetadata({
    title: `${a.title} — The Photographic Journal`,
    description: describe(a.summary, a.intro, a.excerpt, a.body),
    path: `/feature/${a.slug}`,
    image: a.heroImage ?? a.featuredImage,
    type: "article",
    publishedTime: isoDate(a.date, a.dateGmt),
    authors: a.writer ? [a.writer] : names.length ? names : a.photographerName ? [a.photographerName] : undefined,
  });
}

export default async function FeaturePage({ params }: Props) {
  const slug = normalizeSlug((await params).slug);
  const [feature, recent] = await Promise.all([
    fetchFeatureBySlug(slug, await previewTarget("feature", slug)),
    fetchRecentFeatures(8),
  ]);

  if (!feature) notFound();

  const formattedDate = new Date(feature.date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // The artist's other work (for their bio's "more" link and the first
  // thread cards), then recent features.
  const here = `/feature/${feature.slug}`;
  const artists = await fetchArtistMore(feature.photographers, here);
  const related = buildThread({
    currentType: "feature",
    currentHref: here,
    artists,
    recent: recent.map((r) => fromRecent(r, "feature")),
    slots: 3,
  });

  const photographerDisplayName =
    formatPhotographerNames(feature.photographers.map((p) => p.name)) ??
    feature.photographerName;

  const byline = buildFeatureByline(
    feature.writer,
    photographerDisplayName,
    formattedDate
  );

  // Number the body photographs as plates (anchors + checklist).
  const { html: bodyHtml, plates } = hangPlates(feature.body);
  const year = new Date(feature.date).getFullYear() || null;

  return (
    <>
      <StoryBarData
        title={feature.title}
        artist={photographerDisplayName}
        hasArtist={feature.photographers.length > 0}
        nextHref={related[0]?.href}
      />
      <JsonLd
        data={articleJsonLd({
          title: feature.title,
          path: `/feature/${feature.slug}`,
          section: "Features",
          sectionPath: "/explore?type=feature",
          description: describe(feature.summary, feature.intro, feature.excerpt, feature.body),
          image: feature.heroImage ?? feature.featuredImage,
          datePublished: isoDate(feature.date, feature.dateGmt),
          people: [...(feature.writer ? [{ name: feature.writer }] : []), ...feature.photographers.map((p) => ({ name: p.name, slug: p.slug }))],
        })}
      />
      {/* Hero + body form the article Safari Reader extracts; end matter stays outside. */}
      <article className="story-article">
      <Hero
        contentTypeLabel="Feature"
        title={feature.title}
        byline={byline}
        backgroundImage={feature.heroImage ?? feature.featuredImage ?? undefined}
        wallLabel={{ photographer: photographerDisplayName, year, count: plates.length }}
      />

      <EssayIntro text={feature.intro} note={feature.editorialNote} />

      <ArticleBody html={bodyHtml} />
      </article>
      <CameraSignoff type="feature" />

      <ArticlePrefooter>
        <ArticleEndMatter
          photographers={feature.photographers}
          plates={plates}
          type="feature"
          credits={feature.credits}
          more={artists}
        />

        <ContinueThread variant="row" stories={related} currentHref={here} />
      </ArticlePrefooter>
    </>
  );
}
