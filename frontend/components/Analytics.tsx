"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  consentServerSnapshot,
  consentSnapshot,
  loadAnalytics,
  openConsent,
  readConsent,
  setConsent,
  subscribeConsent,
  trackPageView,
} from "@/lib/analytics";
import styles from "./Analytics.module.css";

// Consent banner + GA page views. See lib/analytics.ts.
export function Analytics() {
  const pathname = usePathname();
  const snap = useSyncExternalStore(subscribeConsent, consentSnapshot, consentServerSnapshot);
  const show = snap !== "server" && (snap.startsWith("unset") || snap.endsWith("+open"));

  // A returning reader who said yes: load GA on the first page.
  useEffect(() => {
    if (readConsent() === "granted") loadAnalytics();
  }, []);

  // One page view per route, sent once consent is given (so the page the
  // reader said yes on counts too). Wait a tick so the new <title> is in.
  const sent = useRef<string | null>(null);
  const granted = snap.startsWith("granted");
  useEffect(() => {
    if (!granted || sent.current === pathname) return;
    const t = window.setTimeout(() => {
      sent.current = pathname;
      trackPageView(pathname);
    }, 0);
    return () => window.clearTimeout(t);
  }, [pathname, granted]);

  if (!show) return null;

  return (
    <section className={styles.banner} aria-labelledby="consent-heading">
      <p id="consent-heading" className={styles.eyebrow}>
        Cookies
      </p>
      <p className={styles.body}>
        We’d love to know which stories you linger on. Google Analytics does the counting, and it
        needs a few cookies for that. No ads. Nothing sold.
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.accept} onClick={() => setConsent("granted")}>
          Count me in
        </button>
        <button type="button" className={styles.decline} onClick={() => setConsent("denied")}>
          No thanks
        </button>
      </div>
    </section>
  );
}

export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={openConsent}
    >
      Cookie settings
    </button>
  );
}
