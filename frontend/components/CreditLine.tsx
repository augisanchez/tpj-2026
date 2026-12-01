import styles from "./CreditLine.module.css";

/** The separator the story pages and the homepage hero join credits with. */
const SEP = "  ·  ";

/**
 * A hero credit line ("Interview by A  ·  Photographs by B  ·  Date").
 * Each credit stays in one piece: on wide screens they run on one line
 * with dots between them; on phones each takes its own line and the dots
 * drop, so a name or a date never breaks in half.
 */
export function CreditLine({ text }: { text: string }) {
  const parts = text.split(SEP);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i} className={styles.part}>
          {i > 0 && (
            <span className={styles.sep} aria-hidden="true">
              {SEP}
            </span>
          )}
          {part}
        </span>
      ))}
    </>
  );
}
