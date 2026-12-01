import {
  capWidths,
  CDN_BASE,
  CDN_PATH_PREFIX,
  cdnImageUrl,
  cdnSrcSet,
  isCdnEnabled,
  capDensity,
} from "./cdn";
import { decodeHtmlEntities } from "./text-utils";
import { fixBodyLinks } from "./body-links";

/** Any absolute (or protocol-relative) link into a WordPress uploads
 *  folder on the old hosts. After cutover the live domain serves this
 *  site, which has no uploads folder, so these must point at the CDN. */
const UPLOADS_ORIGIN_RE =
  /(?:https?:)?\/\/(?:www\.)?(?:thephotographicjournal\.com|tpj\.wpengine\.com|tpj\.local)\/wp-content\/uploads\//gi;

const PROD_ORIGIN = "https://thephotographicjournal.com";
const LOCAL_UPLOADS = "http://tpj.local/wp-content/uploads/";
const PROD_UPLOADS = `${PROD_ORIGIN}/wp-content/uploads/`;
const WPENGINE_UPLOADS = "http://tpj.wpengine.com/wp-content/uploads/";

/**
 * Local development reads the v1 production database, but the actual media
 * lives only on the production server. WordPress generates URLs against the
 * configured siteurl (tpj.local), which 404 locally. Rewrite those to the
 * production origin so images load.
 *
 * Also handles three legacy shapes that show up in older photographer
 * meta and article bodies:
 *   - bare `/wp-content/...` relative paths (no host)
 *   - `http://tpj.wpengine.com/...` from a prior staging host
 *   - protocol-relative `//thephotographicjournal.com/...`
 *
 * cms.thephotographicjournal.com URLs pass through untouched: the cms
 * server serves its own uploads and redirects archive files it doesn't
 * hold to the media origin (see cms-server/nginx-cms.conf).
 *
 * Remove once Cloudflare CDN cutover is complete and media URLs in the DB
 * point at media.thephotographicjournal.com directly.
 */
export function rewriteMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith(LOCAL_UPLOADS)) {
    return PROD_UPLOADS + url.slice(LOCAL_UPLOADS.length);
  }
  if (url.startsWith(WPENGINE_UPLOADS)) {
    return PROD_UPLOADS + url.slice(WPENGINE_UPLOADS.length);
  }
  if (url.startsWith("/wp-content/")) {
    return PROD_ORIGIN + url;
  }
  if (url.startsWith("//")) {
    return "https:" + url;
  }
  return url;
}

export function rewriteMediaUrlsInHtml(html: string): string {
  return html
    .split(LOCAL_UPLOADS)
    .join(PROD_UPLOADS)
    .split(WPENGINE_UPLOADS)
    .join(PROD_UPLOADS);
}

/**
 * Default `sizes` for WP-rendered article-body images. Conservative:
 * tells the browser the image renders up to ~1024 CSS px on desktop
 * so it picks a sharp variant on retina without burning bandwidth.
 * Full-bleed figure variants are slightly under-served; revisit if
 * the editor signals soft images on wide displays.
 */
/**
 * Body figures span the content area: viewport minus two gutters
 * (--gutter ≈ 0.5rem + 5vw), so about 90vw on desktop. Multi-image
 * figures split that. Matches ArticleBody/InterviewBody CSS, so the
 * browser picks a file at least as wide as the photo is drawn.
 */
const BODY_SIZES = {
  full: "(min-width: 640px) calc(90vw - 16px), 100vw",
  twoThirds: "(min-width: 768px) calc(60vw - 11px), 100vw",
  twoUp: "(min-width: 640px) calc(45vw - 40px), 50vw",
  threeUp: "(min-width: 768px) calc(30vw - 48px), 50vw",
  margin: "(min-width: 1024px) 280px, 100vw",
} as const;
const ARTICLE_BODY_SIZES = BODY_SIZES.full;
const SIZES_TOKEN = "__TPJ_SIZES__";
// Literal, not DEFAULT_WIDTHS: cdn.ts imports this file, so a module-level
// read of its exports here would run before they exist. Same as the ladder.
const BODY_WIDTHS = [640, 1200, 2400];

function sizesForFigure(cls: string): string {
  if (/fig-(two-?up)/.test(cls)) return BODY_SIZES.twoUp;
  if (/fig-three-up/.test(cls)) return BODY_SIZES.threeUp;
  if (/fig-two-?thirds/.test(cls)) return BODY_SIZES.twoThirds;
  if (/fig-margin/.test(cls)) return BODY_SIZES.margin;
  return BODY_SIZES.full;
}

const IMG_TAG_RE = /<img\b([^>]*?)\s*\/?\s*>/gi;
const SRC_RE = /\bsrc\s*=\s*["']([^"']+)["']/i;
const SRCSET_RE = /\bsrcset\s*=\s*["'][^"']+["']/i;
const SIZES_RE = /\bsizes\s*=\s*["'][^"']+["']/i;
const LOADING_RE = /\bloading\s*=\s*["'][^"']+["']/i;

/**
 * Server-side: rewrite every `<img>` in WP-rendered article HTML to
 * route through Cloudflare Image Resizing and gain a responsive
 * `srcset` + `sizes` + lazy-loading.
 *
 * No-op when `NEXT_PUBLIC_CDN_BASE` is unset (matches `lib/cdn.ts`
 * pre-cutover behaviour). Pure regex because WP markup is trusted
 * and uniform; full DOM parsing isn't worth the dependency. Skips
 * tags that already declare `srcset` so an editor-set variant
 * isn't overridden.
 */
/**
 * Wrap a body <img> in a frame with the image's own proportions, so the
 * loading placeholder is exactly the photo's size and nothing below it
 * moves when the photo arrives. Without width/height the frame has no
 * ratio, and the CSS gives it a provisional one until the image loads.
 */
function frameImage(imgTag: string): string {
  const w = /\swidth=["']?(\d+)/i.exec(imgTag)?.[1];
  const h = /\sheight=["']?(\d+)/i.exec(imgTag)?.[1];
  const style = w && h && +w > 0 && +h > 0 ? ` style="aspect-ratio:${w}/${h}"` : "";
  return `<span class="img-frame"${style}>${imgTag}</span>`;
}

export function rewriteArticleBodyImages(html: string): string {
  if (!isCdnEnabled()) return html.replace(IMG_TAG_RE, (m) => frameImage(m));
  const out = html.replace(IMG_TAG_RE, (match, rawAttrs: string) => {
    const srcMatch = SRC_RE.exec(rawAttrs);
    if (!srcMatch) return frameImage(match);
    // WordPress's own srcset points at old-host sub-size files; replace
    // it with CDN widths so every body image is resized at the edge.
    rawAttrs = rawAttrs.replace(SRCSET_RE, "").replace(SIZES_RE, "");

    const originalSrc = srcMatch[1];
    // Candidates up to 3840 for full-bleed figures on big screens, never
    // wider than the file itself (Cloudflare doesn't upscale).
    const intrinsic = Number(/\swidth=["']?(\d+)/i.exec(rawAttrs)?.[1]) || undefined;
    const widths = capWidths(BODY_WIDTHS, intrinsic);
    const cdnSrc = cdnImageUrl(originalSrc, { width: Math.min(2560, widths[widths.length - 1]) });
    const srcSet = cdnSrcSet(originalSrc, widths);
    if (!cdnSrc || !srcSet) return frameImage(match);

    let attrs = rawAttrs.replace(SRC_RE, `src="${cdnSrc}"`);
    attrs += ` srcset="${srcSet}"`;
    attrs += ` sizes="${SIZES_TOKEN}"`;
    if (!LOADING_RE.test(attrs)) attrs += ` loading="lazy"`;
    return frameImage(`<img${attrs}>`);
  });
  // Each image's sizes follows the figure it sits in (full, two-up…).
  return out
    .replace(/<figure\b[^>]*\bclass=["']([^"']*)["'][^>]*>[\s\S]*?<\/figure>/gi, (fig, cls: string) =>
      fig.split(SIZES_TOKEN).join(capDensity(sizesForFigure(cls))),
    )
    .split(SIZES_TOKEN)
    .join(capDensity(ARTICLE_BODY_SIZES));
}

/**
 * Compose the two HTML transforms applied to every article body
 * before it reaches the client. URL canonicalisation runs first
 * (dev origins → prod), then the CDN srcset injection.
 */
/**
 * Empty alt text on body photos (most of the archive) means screen
 * readers skip the photographs entirely. Fill it from the order and the
 * story and credit: "Photograph 3 of 11 from Night Swim by Etienne
 * Perrone". The title ties each photo to the story for search and AI
 * tools that can't see the image. Real alt text wins.
 */
/** Alt text WordPress copied from the file name on upload
 *  ("wolf-alice-at-le-poisson-rouge2", "IMG_4021.jpg"): one token with
 *  dashes, underscores, a trailing number or an extension. Treated as
 *  empty. Single real words ("Scramble") pass. */
const FILENAME_ALT = /^(?=\S*(?:[-_]|\d$|\.(?:jpe?g|png|gif|webp|tiff?)$))\S+$/i;

function fillEmptyAlt(html: string, credit?: string | null, title?: string | null): string {
  const total = (html.match(IMG_TAG_RE) ?? []).length;
  let n = 0;
  return html.replace(IMG_TAG_RE, (tag) => {
    n += 1;
    const alt = /\salt\s*=\s*(["'])(.*?)\1/i.exec(tag);
    if (alt && alt[2].trim() && !FILENAME_ALT.test(alt[2].trim())) return tag;
    const label = `Photograph ${n} of ${total}${title ? ` from ${title}` : ""}${credit ? ` by ${credit}` : ""}`
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const withoutAlt = alt ? tag.replace(alt[0], "") : tag;
    return withoutAlt.replace(/^<img\b/i, `<img alt="${label}"`);
  });
}

/**
 * Classic-editor stories use blank lines ("&nbsp;") as spacers, which
 * WordPress wraps as <p>&nbsp;</p>. In the gapped story column each one
 * adds a full gap, so they are dropped here (the CMS keeps them).
 */
const BLANK_P_RE = /<p(?:\s[^>]*)?>(?:\s|&nbsp;|&#160;|\u00a0|<br\s*\/?>)*<\/p>/gi;
// Empty figures (a [fig] block with no image left in it) and line breaks
// sitting between figures: hidden or not, they break the sibling rhythm
// that spaces photographs, so a gap could double (96px instead of 32px).
const EMPTY_FIGURE_RE = /<figure(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>|<figcaption[^>]*>\s*<\/figcaption>)*<\/figure>/gi;
const BR_AFTER_FIGURE_RE = /(<\/figure>)(?:\s*<br\s*\/?>)+/gi;
const BR_BEFORE_FIGURE_RE = /(?:<br\s*\/?>\s*)+(?=<figure\b)/gi;
// A &nbsp; left beside an image inside a figure becomes its own line in
// the figure's flex/grid stack, adding a blank row under the photo.
const NBSP_RUN = "(?:\\s|&nbsp;|&#160;|\\u00a0)+";
const NBSP_AFTER_IMAGE_RE = new RegExp(`(<img\\b[^>]*>|<\\/a>)${NBSP_RUN}(?=<img\\b|<a\\b|<\\/figure>|<figcaption\\b)`, "gi");
const NBSP_AFTER_FIGURE_OPEN_RE = new RegExp(`(<figure\\b[^>]*>)${NBSP_RUN}`, "gi");
// Empty headings (sometimes holding only empty <b>s) and paragraphs that
// hold only an embed's <script> (it never runs from here) still add a gap.
const EMPTY_HEADING_RE = /<h([1-6])(?:\s[^>]*)?>(?:\s|&nbsp;|&#160;|\u00a0|<br\s*\/?>|<(b|strong|em|i|span)(?:\s[^>]*)?>\s*<\/\2>)*<\/h\1>/gi;
// Not the circletar marker: stripPhotographerBlob cuts the legacy bio there.
const EMPTY_DIV_RE = /<div(?:\s(?![^>]*circletar)[^>]*)?>\s*<\/div>/gi;
const SCRIPT_P_RE = /<p(?:\s[^>]*)?>\s*<script\b[^>]*>[\s\S]*?<\/script>\s*<\/p>/gi;
// A non-breaking space left between two blocks renders as a line of its
// own (an extra ~36px in the story's rhythm).
const NBSP_BETWEEN_BLOCKS_RE = new RegExp(`(<\\/(?:figure|p|h[1-6]|blockquote|ul|ol|div)>)${NBSP_RUN}(?=<(?:figure|p|h[1-6]|blockquote|ul|ol|div)\\b)`, "gi");
// HTML comments ("<!-- Video One -->") never show, but WordPress wraps
// them in paragraphs that sit in the rhythm as hidden blocks.
const COMMENT_RE = /<!--[\s\S]*?-->/g;
// A paragraph, heading or list item that opens on a (non-breaking)
// space, e.g. an interview question pasted as "<h2>&nbsp;It sounds",
// reads one space indented. Drop the space, keeping any inline tags
// the text starts with.
const LEADING_SPACE_RE = /(<(?:p|h[1-6]|li)\b[^>]*>(?:\s*<(?:strong|b|em|i|span)\b[^>]*>)*)(?:\s|&nbsp;|&#160;|\u00a0)+/gi;

export function dropBlankParagraphs(html: string): string {
  return html
    .replace(LEADING_SPACE_RE, "$1")
    .replace(COMMENT_RE, "")
    .replace(BLANK_P_RE, "")
    .replace(EMPTY_HEADING_RE, "")
    .replace(SCRIPT_P_RE, "")
    .replace(EMPTY_DIV_RE, "")
    .replace(EMPTY_FIGURE_RE, "")
    .replace(BR_AFTER_FIGURE_RE, "$1")
    .replace(BR_BEFORE_FIGURE_RE, "")
    .replace(NBSP_AFTER_IMAGE_RE, "$1")
    .replace(NBSP_AFTER_FIGURE_OPEN_RE, "$1")
    .replace(NBSP_BETWEEN_BLOCKS_RE, "$1\n");
}

// Caption paragraphs. The [fig] shortcode turns a blank line in a
// caption into <br /><br />, a full empty line at caption size, so
// "1. James Murphy" and "2. Daft Punk" sat a whole line apart. Split on
// those breaks into block spans (a half-line gap, in globals.css), and
// keep numbered items ("1." or "1)") on consecutive lines, so a list
// never gets the paragraph gap.
const FIGCAPTION_RE = /(<figcaption\b[^>]*>)([\s\S]*?)(<\/figcaption>)/gi;
const CAPTION_PARA_BREAK_RE = /(?:\s*<br\s*\/?>\s*){2,}/i;
const CAPTION_LINE_RE = /<br\s*\/?>/i;
const NUMBERED_ITEM_RE = /^(?:\s|&nbsp;|<[^>]+>)*\d{1,2}[.)]\s/;
export function tidyCaptions(html: string): string {
  return html.replace(FIGCAPTION_RE, (whole, open: string, inner: string, close: string) => {
    const parts = inner.split(CAPTION_PARA_BREAK_RE).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 2) return whole;
    const paras: string[] = [];
    for (const part of parts) {
      const prev = paras[paras.length - 1];
      const prevLastLine = prev?.split(CAPTION_LINE_RE).pop() ?? "";
      if (prev && NUMBERED_ITEM_RE.test(part) && NUMBERED_ITEM_RE.test(prevLastLine)) {
        paras[paras.length - 1] = `${prev}<br />${part}`;
      } else {
        paras.push(part);
      }
    }
    if (paras.length === 1) return `${open}${paras[0]}${close}`;
    return `${open}${paras.map((para) => `<span class="caption-para">${para}</span>`).join("")}${close}`;
  });
}

// Video embeds pasted with the padding trick (padding: 56.25% 0 0 0, or
// padding-top) size against the whole body, not their own column, so
// they come out too tall. Swap the padding for the aspect ratio it
// stood for; the body styles size every embed from there.
const PADDED_EMBED_RE = /<div\b([^>]*?)\sstyle="([^"]*\bposition:\s*relative[^"]*)"([^>]*)>/gi;
export function normalizeEmbeds(html: string): string {
  return html.replace(PADDED_EMBED_RE, (whole, before: string, style: string, after: string) => {
    const pad = style.match(/padding(?:-top)?:\s*([\d.]+)%/i);
    if (!pad) return whole;
    const rest = style
      .replace(/padding(?:-top)?:[^;]*;?/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    const ratio = `aspect-ratio: 100 / ${pad[1]};`;
    const attrs = `${before}${after}`;
    const cls = /\bclass="/.test(attrs) ? attrs.replace(/\bclass="/, 'class="embed ') : `${attrs} class="embed"`;
    return `<div${cls} style="${rest ? rest + " " : ""}${ratio}">`;
  });
}

// A <p> can't hold a block. WordPress wraps photographs (and paragraphs)
// in one anyway; the browser then leaves an empty <p> beside the block,
// hidden by the body styles but still the "next sibling" the spacing
// rules see, so the photo gap after it never applies. Drop the wrapper,
// and a close tag that no longer has an opener.
const P_BEFORE_BLOCK_RE = /<p(?:\s[^>]*)?>\s*(?=<(?:figure|p|div|h[1-6]|blockquote|ul|ol)\b)/gi;
const P_CLOSE_AFTER_BLOCK_RE = /(<\/(?:figure|p|div|h[1-6]|blockquote|ul|ol)>)\s*<\/p>/gi;
export function unwrapBlockParagraphs(html: string): string {
  return html.replace(P_BEFORE_BLOCK_RE, "").replace(P_CLOSE_AFTER_BLOCK_RE, "$1");
}

export function prepareArticleBodyHtml(html: string, opts: { credit?: string | null; title?: string | null } = {}): string {
  // Decoded here, escaped once when the label is written.
  const credit = opts.credit ? decodeHtmlEntities(opts.credit).trim() : null;
  let title = opts.title ? decodeHtmlEntities(opts.title).trim() : null;
  // Interviews are titled with the person's name: "by Sacha Lecca" alone.
  if (title && credit && title.toLowerCase().includes(credit.toLowerCase())) title = null;
  const withImages = normalizeEmbeds(unwrapBlockParagraphs(tidyCaptions(rewriteArticleBodyImages(fillEmptyAlt(fixBodyLinks(rewriteMediaUrlsInHtml(dropBlankParagraphs(html))), credit, title)))));
  if (!isCdnEnabled()) return withImages;
  // Everything else that links into uploads (full-size links, video
  // sources, posters) goes to the original file on the CDN.
  return withImages.replace(
    UPLOADS_ORIGIN_RE,
    `${CDN_BASE}${CDN_PATH_PREFIX}/wp-content/uploads/`,
  );
}
