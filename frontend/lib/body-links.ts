/**
 * Repairs links inside story bodies as they come from WordPress. Editors
 * pasted links in many shapes over the years; the link audit
 * (2026-11-29) found these on v2:
 *  - links to stories on the CMS host or the old site
 *    ("cms.thephotographicjournal.com/essays/oasis/"), which should be
 *    internal ("/essay/oasis");
 *  - a URL pasted after another ("instagram.com/https://instagram.com/x");
 *  - HTML swallowed into an href ("…/i-run-with-maud</p> <p>");
 *  - bare domains with no protocol ("www.jennypenas.com"), which a
 *    browser treats as a path on this site;
 *  - http:// links to platforms that only serve https.
 * Personal sites keep http://: an old site without TLS would break if
 * upgraded, and the browser handles http fine.
 */

const HREF_RE = /(<a\b[^>]*?\bhref\s*=\s*)(["'])(.*?)\2/gi;

/** Story links on the CMS or the old site, by their WordPress paths. */
const STORY_RE =
  /^https?:\/\/(?:cms\.|www\.)?thephotographicjournal\.com\/(essays?|interviews?|features?)\/([^/?#]+)\/?(?:[?#].*)?$/i;

const BARE_DOMAIN_RE = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]|$)/i;

/** Platforms that serve https only; their http:// links get upgraded. */
const HTTPS_HOSTS = /^http:\/\/(?:[a-z0-9-]+\.)*(instagram|facebook|twitter|x|tumblr|flickr|vimeo|youtube|vsco|bsky|threads|linkedin)\.(?:com|co|app|net)\b/i;

export function fixBodyHref(raw: string): string {
  let h = raw.trim();
  if (!h || /^(#|mailto:|tel:|\/|\.)/i.test(h)) return h;
  // HTML or text swallowed after the URL.
  h = h.split(/\s|<|&lt;/)[0];
  // A URL pasted after another: keep the last one. Web archive links are
  // the one shape that legitimately nests a URL.
  if (!/^https?:\/\/web\.archive\.org\//i.test(h)) {
    const starts = [...h.matchAll(/https?:\/\/?/gi)].map((m) => m.index ?? 0);
    const last = starts[starts.length - 1];
    if (starts.length > 1 && last !== undefined) h = h.slice(last).replace(/^(https?:)\/(?!\/)/i, "$1//");
  }
  const story = STORY_RE.exec(h);
  if (story) {
    const type = story[1].toLowerCase().replace(/s$/, "");
    return `/${type}/${story[2]}`;
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(h) && BARE_DOMAIN_RE.test(h)) h = `https://${h}`;
  if (HTTPS_HOSTS.test(h)) h = h.replace(/^http:/i, "https:");
  return h;
}

export function fixBodyLinks(html: string): string {
  return html.replace(HREF_RE, (all, pre: string, q: string, href: string) => {
    const fixed = fixBodyHref(href);
    return fixed === href ? all : `${pre}${q}${fixed}${q}`;
  });
}
