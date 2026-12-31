import localFont from "next/font/local";

// Cormorant Garamond 500, Latin only (23 KB): the wordmark, Latin headings and display numbers. Every other character
// falls through to the page language's system font (docs/ui.md, Type). OFL.txt is its license.
export const displayFace = localFont({
  src: "./cormorant-garamond-latin-500-normal.woff2",
  weight: "500",
  display: "swap",
  variable: "--font-display-face",
  adjustFontFallback: "Times New Roman",
});
