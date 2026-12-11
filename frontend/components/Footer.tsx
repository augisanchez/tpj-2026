import { NavLink as Link } from "./SmartLink";
import { SOCIAL_LINKS } from "@/lib/social";
import { Icon, type IconName } from "./Icon";
import styles from "./Footer.module.css";
import { CookieSettingsButton } from "./Analytics";
import { READER_SURVEY_URL } from "@/lib/survey";

// Text-led: an icon, when given, sits before the word at text size.
const FOOTER_LINKS: { label: string; href: string; icon?: IconName }[] = [
  { label: "Explore", href: "/explore" },
  { label: "Artists", href: "/artists" },
  { label: "Themes", href: "/themes" },
  { label: "About", href: "/about" },
  { label: "Submit", href: "/submit" },
  { label: "Contact", href: "/contact" },
  { label: "Shop", href: "/shop" },
  { label: "Random", href: "/random", icon: "shuffle" },
];

// Typed on the account names, so a new entry in SOCIAL_LINKS fails the
// build until it has a glyph.
const SOCIAL_ICONS: Record<(typeof SOCIAL_LINKS)[number]["name"], IconName> = {
  Instagram: "instagram",
  X: "x",
  Facebook: "facebook",
};

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.row}>
        <nav className={styles.links} aria-label="Footer">
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={styles.link}
              // /random picks on every visit; a prefetch would fix the pick.
              prefetch={link.href === "/random" ? false : undefined}
            >
              {link.icon && <Icon name={link.icon} inline className={styles.icon} />}
              {link.label}
            </Link>
          ))}
          {/* Off-site: the survey runs on Hotjar's own page. */}
          <a
            href={READER_SURVEY_URL}
            className={styles.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Reader survey (opens in a new tab)"
          >
            Reader survey
          </a>
          {/* Reopens the consent banner, so a reader can change their mind. */}
          <CookieSettingsButton className={`${styles.link} ${styles.linkButton}`} />
        </nav>
        {/* The journal's own accounts. Quiet: ink outlines that fill on
            hover, the handle in the shared tooltip. */}
        <ul className={styles.social} aria-label="The Photographic Journal elsewhere">
          {SOCIAL_LINKS.map((account) => (
            <li key={account.name}>
              <a
                href={account.url}
                className={styles.socialLink}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`TPJ on ${account.name} (opens in a new tab)`}
                data-tip={`${account.handle} on ${account.name}`}
              >
                <Icon name={SOCIAL_ICONS[account.name]} size={20} />
              </a>
            </li>
          ))}
        </ul>
        <p className={styles.copyright}>
          &copy; {year}{" "}The Photographic Journal &middot; Est. 2012
        </p>
      </div>

      {/* The journal's name, oversized and cropped by the footer's bottom
          edge. Decorative: the copyright line already names the site. It
          rises into place once, as the footer enters view (MotionRoot). */}
      <div className={styles.crop} aria-hidden="true">
        <p className={styles.wordmark} data-reveal>
          <span>The</span> <span>Photographic</span> <span>Journal</span>
        </p>
      </div>
    </footer>
  );
}
