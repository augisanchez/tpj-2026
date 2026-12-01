"use client";

import { useEffect } from "react";
import { creditFor } from "@/lib/credit";
import { setStoryBar } from "@/lib/story-bar";

/** Hands the current story to the nav's story bar. Renders nothing. */
export function StoryBarData({
  title,
  artist,
  hasArtist,
  nextHref,
}: {
  title: string;
  artist: string | null | undefined;
  hasArtist: boolean;
  nextHref: string | null | undefined;
}) {
  useEffect(() => {
    setStoryBar({ title, artist: creditFor(title, artist), hasArtist, nextHref: nextHref ?? null });
    return () => setStoryBar(null);
  }, [title, artist, hasArtist, nextHref]);
  return null;
}
