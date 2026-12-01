"use client";

import { useEffect, useRef, useState } from "react";
import cameras from "@/public/cameras/manifest.json";
import { CONTENT_TYPES, type ContentType } from "@/lib/content-types";
import styles from "./CameraSignoff.module.css";

/**
 * The end mark after a story's text: one of the camera sprites, picked
 * at random, turning slowly, over a small "End of photo essay" line.
 * The camera is decorative; the line is read out.
 *
 * Strips come from scripts/build-camera-sprites.py: one row of square
 * frames per camera, on white. Multiply drops the white on the site's
 * light grounds. The pick happens after mount, so the cached server HTML
 * is the same for everyone; the slot is sized up front, so nothing
 * shifts when the image arrives. The turn runs only while the mark is on
 * screen and stays on the front view under reduced motion.
 */
export function CameraSignoff({ type }: { type: ContentType }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<(typeof cameras)[number] | null>(null);
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Load and pick only when the reader nears the end of the story.
    const io = new IntersectionObserver(
      ([e]) => {
        setOnScreen(e.isIntersecting);
        if (e.isIntersecting) setPick((p) => p ?? cameras[Math.floor(Math.random() * cameras.length)]);
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={styles.mark}>
      <span
        className={styles.slot}
        aria-hidden="true"
        style={pick ? ({ "--inset": pick.top / pick.cell } as React.CSSProperties) : undefined}
      >
        {pick && (
          <span
            className={styles.sprite}
            data-run={onScreen ? "" : undefined}
            style={
              {
                backgroundImage: `url(${pick.src})`,
                "--frames": pick.frames,
              } as React.CSSProperties
            }
          />
        )}
      </span>
      <p className={styles.end}>End of {CONTENT_TYPES[type].one}</p>
    </div>
  );
}
