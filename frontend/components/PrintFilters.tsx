/* SVG filter definitions shared by the whole site (app/layout.tsx).
   Used from CSS: photographs in globals.css. */

/**
 * Analog misregistration at the edge of every photograph (CSS
 * `filter: url(#tpj-misregister)` in globals.css). The DOM and alt text
 * stay as they are, and the photo inside stays in register: the effect
 * lives only in a band a few px wide at the outer edge.
 *
 * 1. Roughen: turbulence displaces the image's alpha, so the straight
 *    outer edge breaks up like ink bleeding into paper.
 * 2. Separate: three ink plates. Each reads ink coverage from one
 *    channel (cyan from R, magenta from G, yellow from B) and prints it
 *    in a coated process-ink colour, not a screen primary, so a lone
 *    plate at the rim reads as ink (cyan #009EDB, magenta #D61C80,
 *    yellow #FFE633), never neon #00FFFF / #FF00FF.
 * 3. Misregister: each plate is offset about 1px in its own direction
 *    and multiplied, so the edge picks up thin single-ink fringes and
 *    slivers of unprinted paper.
 * 4. Keep the photo: the untouched image, masked to its alpha eroded by
 *    4px and softened, is laid back over the top, so the misregistered
 *    version shows only at the rim and fades into the true picture.
 * sRGB interpolation keeps the plates from shifting the colours.
 */
export function PrintFilters() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: "absolute" }}>
      <filter id="tpj-misregister" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="7" result="noise" />
        <feDisplacementMap in="SourceAlpha" in2="noise" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="rough" />

        <feColorMatrix in="SourceGraphic" type="matrix" values="1.0 0 0 0 0.0  0.38 0 0 0 0.62  0.14 0 0 0 0.86  0 0 0 1 0" result="c0" />
        <feOffset in="c0" dx="-1" dy="-0.5" result="cyan" />
        <feColorMatrix in="SourceGraphic" type="matrix" values="0 0.16 0 0 0.84  0 0.89 0 0 0.11  0 0.5 0 0 0.5  0 0 0 1 0" result="m0" />
        <feOffset in="m0" dx="1" dy="0.5" result="magenta" />
        <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0.0 0 1.0  0 0 0.1 0 0.9  0 0 0.8 0 0.2  0 0 0 1 0" result="y0" />
        <feOffset in="y0" dx="0.5" dy="-1" result="yellow" />
        <feBlend in="cyan" in2="magenta" mode="multiply" result="cm" />
        <feBlend in="cm" in2="yellow" mode="multiply" result="plates" />
        <feComposite in="plates" in2="rough" operator="in" result="printed" />

        <feMorphology in="SourceAlpha" operator="erode" radius="4" result="inner0" />
        <feGaussianBlur in="inner0" stdDeviation="1.5" result="inner" />
        <feComposite in="SourceGraphic" in2="inner" operator="in" result="photo" />
        <feMerge>
          <feMergeNode in="printed" />
          <feMergeNode in="photo" />
        </feMerge>
      </filter>
    </svg>
  );
}
