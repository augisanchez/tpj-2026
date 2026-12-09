// Google Analytics 4, opt-in only. Nothing from Google loads, and no
// cookie is set, until the reader picks "Count me in" in the consent
// banner (components/Analytics.tsx). The choice lives in localStorage
// and the footer's "Cookie settings" reopens the banner to change it.
//
// GA runs on the production host only, so local dev, previews and the
// v2 test domain never count as readers.

export const GA_ID = "G-LPHV607G0W"; // property 370907502, web stream 5085943186
const GA_HOSTS = ["thephotographicjournal.com", "www.thephotographicjournal.com"];

export type Consent = "granted" | "denied";
const KEY = "tpj-analytics-consent";
const OPEN_EVENT = "tpj:consent-open";

type Gtag = (...args: unknown[]) => void;
type GaWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag };

// ---- Consent store (useSyncExternalStore) ----------------------------

const listeners = new Set<() => void>();
let reopened = false;

function emit() {
  listeners.forEach((l) => l());
}

export function readConsent(): Consent | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

/** "unset" | "granted" | "denied", plus "+open" while reopened. */
export function consentSnapshot(): string {
  return `${readConsent() ?? "unset"}${reopened ? "+open" : ""}`;
}

export const consentServerSnapshot = () => "server";

export function subscribeConsent(listener: () => void) {
  listeners.add(listener);
  const onOpen = () => {
    reopened = true;
    emit();
  };
  window.addEventListener(OPEN_EVENT, onOpen);
  return () => {
    listeners.delete(listener);
    window.removeEventListener(OPEN_EVENT, onOpen);
  };
}

export function openConsent() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function setConsent(value: Consent) {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Private mode: the choice holds for this page view only.
  }
  reopened = false;
  if (value === "granted") loadAnalytics();
  else revokeAnalytics();
  emit();
}

// ---- GA loading ----------------------------------------------------

function onGaHost() {
  return GA_HOSTS.includes(window.location.hostname);
}

export function loadAnalytics() {
  const w = window as GaWindow;
  if (!onGaHost() || w.gtag) return;
  w.dataLayer = w.dataLayer || [];
  // gtag.js reads the arguments object, not an array: keep `arguments`.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  w.gtag("js", new Date());
  // Page views are sent by trackPageView on every route change, so the
  // stream's own "page changes" setting must stay off (or views double).
  w.gtag("config", GA_ID, { send_page_view: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);
}

function revokeAnalytics() {
  const w = window as GaWindow;
  w.gtag?.("consent", "update", { analytics_storage: "denied" });
  // Drop the cookies GA already set (_ga, _ga_<stream>).
  const domains = ["", `; domain=.${window.location.hostname.replace(/^www\./, "")}`];
  document.cookie.split(";").forEach((c) => {
    const name = c.split("=")[0].trim();
    if (!name.startsWith("_ga")) return;
    domains.forEach((d) => {
      document.cookie = `${name}=; Max-Age=0; path=/${d}`;
    });
  });
}

// ---- Events ----------------------------------------------------------

/** No-op until the reader has said yes and GA has loaded. */
export function track(name: string, params?: Record<string, unknown>) {
  if (readConsent() !== "granted") return;
  (window as GaWindow).gtag?.("event", name, params);
}

export function trackPageView(path: string) {
  track("page_view", {
    page_location: window.location.href,
    page_path: path,
    page_title: document.title,
  });
}
