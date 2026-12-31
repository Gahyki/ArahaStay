// The phone crop draws a wide photo wider than the screen, but a file for more than 1.6 screens costs the home page's
// mobile LCP more than it shows (docs/ui.md, HeroLayout).
const MAX_PHONE_SCREENS = 1.6;

/**
 * The hero photo's `sizes`. On phones its box is about 0.78 of the screen's width tall (36svh on a 390 × 844 phone),
 * so a photo wider than that box is drawn wider than the screen; from md up the box is wider than any photo it gets.
 */
export function heroSizes({ width, height }: { width: number; height: number }): string {
  const screens = Math.min(MAX_PHONE_SCREENS, Math.max(1, (0.78 * width) / height));
  return `(max-width: 767px) ${Math.round(screens * 100)}vw, 100vw`;
}
