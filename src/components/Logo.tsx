/* eslint-disable @next/next/no-img-element */
/*
 * studydough brand. Files live in public/brand/:
 *   wordmark-light/-dark  horizontal "studydough" (dark letters for light themes, cream letters for dark themes)
 *   stacked-light/-dark   the scoop above the word (sign-in and privacy pages)
 *   mark                  the cookie-dough scoop on its own
 * The right version is picked by CSS (see .brand-on-light / .brand-on-dark in globals.css).
 */

/** The cookie-dough scoop on its own. */
export function Logo({ size = 24 }: { size?: number }) {
  return <img src="/brand/mark.png" alt="" width={size} height={Math.round(size * 0.8)} className="shrink-0" />;
}

/** The horizontal "studydough" wordmark. */
export function Wordmark({ height = 24 }: { height?: number }) {
  const width = Math.round((height * 512) / 112);
  return (
    <span className="inline-flex shrink-0" style={{ height }}>
      <img src="/brand/wordmark-light.png" alt="studydough" width={width} height={height} className="brand-on-light" />
      <img src="/brand/wordmark-dark.png" alt="studydough" width={width} height={height} className="brand-on-dark" />
    </span>
  );
}

/** The scoop above the word, for the sign-in and privacy pages. */
export function StackedLogo({ width = 200 }: { width?: number }) {
  const height = Math.round((width * 398) / 640);
  return (
    <span className="inline-flex shrink-0" style={{ width, height }}>
      <img src="/brand/stacked-light.png" alt="studydough" width={width} height={height} className="brand-on-light" />
      <img src="/brand/stacked-dark.png" alt="studydough" width={width} height={height} className="brand-on-dark" />
    </span>
  );
}
