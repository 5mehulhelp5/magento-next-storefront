import { CART_LINES_COOKIE } from "./request";

// `sf_cart_lines` (D-123): how many lines the visitor's cart had when the browser last knew, a hint
// for the cart page's placeholder, never for anything Magento decides. Browser-safe: the browser
// writes and reads it here (a cookie set in a Server Action would render the page again, D-111),
// and `readCartLinesHint` in cookies.ts reads it on the server with the same parse.

/** The most lines a placeholder draws from the hint; a larger count reads as this many. */
const MAX_HINTED_LINES = 20;
const MAX_AGE = 30 * 24 * 60 * 60;

/** The cookie's value as a line count: a plain count, at most 20; null for anything else. */
export function parseCartLines(value: string | undefined): number | null {
  if (!value || !/^\d{1,4}$/.test(value)) return null;
  return Math.min(Number(value), MAX_HINTED_LINES);
}

/** In the browser: the count last written, or null. */
export function readCartLinesInBrowser(): number | null {
  const prefix = `${CART_LINES_COOKIE}=`;
  const entry = document.cookie.split("; ").find((part) => part.startsWith(prefix));
  return parseCartLines(entry?.slice(prefix.length));
}

/**
 * In the browser: writes the count for 30 days; an unchanged value is not written again. A 0 is
 * written only over a hint already there or for a visitor who has a cart (`hasCart`: the summary
 * or a cart action found one), so a visitor who never had a cart gets no cookie (spec 05 check 1,
 * D-181): the server reads no hint and no cart cookie as an empty cart.
 */
export function writeCartLinesInBrowser(lines: number, hasCart = false): void {
  const value = String(Math.max(0, Math.floor(lines)));
  if (document.cookie.split("; ").includes(`${CART_LINES_COOKIE}=${value}`)) return;
  if (value === "0" && !hasCart && readCartLinesInBrowser() === null) return;
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${CART_LINES_COOKIE}=${value}; path=/; max-age=${MAX_AGE}; samesite=lax${secure}`;
}
