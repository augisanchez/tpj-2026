/**
 * The story the reader is on, for the nav's story bar. A story page
 * renders <StoryBarData> (components/StoryBarData.tsx), which sets this
 * on mount and clears it on unmount; the nav lives in the root layout
 * and reads it with useSyncExternalStore, so it follows client-side
 * navigation without a provider around every page.
 */
export type StoryBarInfo = {
  title: string;
  /** Credit line, already deduped against the title (lib/credit). */
  artist: string | null;
  /** Whether the page has an About the artist block to jump to. */
  hasArtist: boolean;
  /** First Continue the thread card. */
  nextHref: string | null;
};

let current: StoryBarInfo | null = null;
const listeners = new Set<() => void>();

export function setStoryBar(info: StoryBarInfo | null) {
  current = info;
  listeners.forEach((l) => l());
}

export function subscribeStoryBar(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const getStoryBar = () => current;
export const getServerStoryBar = () => null;
