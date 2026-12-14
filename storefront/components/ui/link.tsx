"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps, Ref } from "react";

// The only importer of next/link (spec 00, rule 6). Prefetching (spec 02, section 7), with
// partialPrefetching on: prefetch="auto" loads the destination's shared App Shell, prefetch={true}
// also resolves its cached URL-specific content (params, searchParams).

/**
 * - `"intent"` (default): the App Shell when the link enters the viewport; a full prefetch once
 *   the link is hovered, focused or touched, or is visible on screen when scrolling stops.
 * - `"full"`: a full prefetch as soon as the link is in the viewport (the first row of cards).
 * - `"shell"`: the App Shell only, never upgraded. For links that differ only in their query string
 *   (listing filters, sort, pages): a full prefetch of each would send one Magento request per link.
 * - `"hover"`: nothing until the link is hovered, focused or touched, then a full prefetch. For
 *   links that appear on demand (the menus' panels and drawer), so opening one sends no request
 *   (spec 11, section 1.1).
 * - `"ahead"`: as `"intent"`, and the full prefetch already when the link comes within one screen of
 *   the viewport, so it has answered by the time the shopper reaches it (a listing's cards below the
 *   first row: the card-to-product morph needs the product page's prefetch; #544, D-187).
 */
export type LinkPrefetch = "intent" | "full" | "shell" | "hover" | "ahead";

export type LinkProps = Omit<ComponentProps<typeof NextLink>, "prefetch" | "ref"> & {
  prefetch?: LinkPrefetch;
  ref?: Ref<HTMLAnchorElement>;
  /**
   * Called in the click, before the navigation starts, only when a prefetch of the link's page has
   * answered (spec 07 section 8, D-134): a successful response for the page's path (an `_rsc`
   * request) has completed in the browser, as Resource Timing reports it. A page the router fetches at the
   * click, or one whose prefetch is still on its way, never calls it.
   */
  onPrefetchedNavigate?: () => void;
};

const SCROLL_SETTLE_MS = 150;

/** next/link's `prefetch={true}` as `router.prefetch` takes it (`PrefetchKind.FULL`). */
const FULL_PREFETCH = { kind: "full" as PrefetchKind };

/** How far beyond the viewport an `"ahead"` link prefetches: one screen above and below. */
const AHEAD_MARGIN = "100% 0px";

// Browser-only (filled in effects, so empty during server rendering); holds no request data.
// One document listener for every link, instead of one per link (spec 00, rule 14).
const settleListeners = new Set<() => void>();
let settleTimer: ReturnType<typeof setTimeout> | undefined;

function onScroll() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    for (const listener of settleListeners) listener();
  }, SCROLL_SETTLE_MS);
}

/** Calls `listener` each time scrolling (of the page or any scroll container) has stopped. */
function onScrollSettled(listener: () => void): () => void {
  // Scroll events do not bubble; a capturing listener on the document sees every container's.
  if (settleListeners.size === 0) {
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  }
  settleListeners.add(listener);
  return () => {
    settleListeners.delete(listener);
    if (settleListeners.size === 0) {
      document.removeEventListener("scroll", onScroll, { capture: true });
      clearTimeout(settleTimer);
    }
  };
}

/** Not hidden by `visibility`, `opacity: 0`, `display: none` or `content-visibility`. */
function rendered(element: Element): boolean {
  if (typeof element.checkVisibility !== "function") return true;
  return element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

function assignRef(ref: Ref<HTMLAnchorElement> | undefined, element: HTMLAnchorElement | null) {
  if (typeof ref === "function") return ref(element);
  if (ref) ref.current = element;
  return undefined;
}

/**
 * A link within this site: a path (`/…`), a query or a hash on this page, or a relative path. An
 * href with a scheme (`https:`, `mailto:`, `tel:`) or a protocol-relative `//host/…` is not.
 */
export function isSitePath(href: string): boolean {
  return !href.startsWith("//") && !/^[a-z][a-z\d+.-]*:/i.test(href);
}

/**
 * A link: the prefetching next/link for a path on this site, a plain anchor for anything else (an
 * http(s) URL, `mailto:`, `tel:`), so callers never make that choice themselves (#346).
 */
export function Link(props: LinkProps) {
  if (typeof props.href === "string" && !isSitePath(props.href)) {
    return <ExternalLink {...props} href={props.href} />;
  }
  return <SiteLink {...props} />;
}

function ExternalLink({
  href,
  ref,
  as: _as,
  prefetch: _prefetch,
  replace: _replace,
  scroll: _scroll,
  shallow: _shallow,
  passHref: _passHref,
  locale: _locale,
  legacyBehavior: _legacyBehavior,
  onNavigate: _onNavigate,
  transitionTypes: _transitionTypes,
  onPrefetchedNavigate: _onPrefetchedNavigate,
  ...props
}: LinkProps & { href: string }) {
  // next/link reads `unstable_dynamicOnHover` too, though its props type omits it.
  delete (props as { unstable_dynamicOnHover?: boolean }).unstable_dynamicOnHover;
  // oxlint-disable-next-line jsx-a11y/anchor-has-content -- the caller's children, or a `render` prop's content, are its content
  return <a href={href} {...props} ref={ref} />;
}

/**
 * The account area's entry pages (`/account` and under it, `/sign-in`, `/register`, and the
 * e-mail links' pages such as `/customer/account/createPassword`): a guest's prefetch of `/account`
 * follows the redirect to `/sign-in`, whose forms load React Hook Form (about 14 KB). A link to one prefetches on hover, never because it is
 * in view, so no route carries the account forms' code for a link it shows (D-121; the header's and
 * the footer's account links).
 */
const ACCOUNT_ENTRY = /^\/(?:account|sign-in|register|customer\/account)(?:[/?#]|$)/;

function SiteLink({
  prefetch: asked = "intent",
  ref,
  onMouseEnter,
  onFocus,
  onTouchStart,
  onNavigate,
  onPrefetchedNavigate,
  ...props
}: LinkProps) {
  const prefetch =
    asked === "intent" && typeof props.href === "string" && ACCOUNT_ENTRY.test(props.href)
      ? "hover"
      : asked;
  const [intent, setIntent] = useState(false);
  const shellOnly = prefetch === "shell";
  const onHover = prefetch === "hover";
  const full = !shellOnly && (prefetch === "full" || intent);
  const [anchor, setAnchor] = useState<HTMLAnchorElement | null>(null);
  // Whether a response for the link's page has completed: read only by `onPrefetchedNavigate`.
  const answered = useRef(false);
  const wantsAnswer = onPrefetchedNavigate !== undefined;

  // The latest caller ref, so setRef stays the same function across renders and next/link does
  // not re-register the link each time (an inline callback ref would otherwise change it).
  const callerRef = useRef(ref);
  useEffect(() => {
    callerRef.current = ref;
  }, [ref]);

  const setRef = useCallback((element: HTMLAnchorElement | null) => {
    setAnchor(element);
    const cleanup = assignRef(callerRef.current, element);
    return () => {
      setAnchor(null);
      if (typeof cleanup === "function") cleanup();
      else assignRef(callerRef.current, null);
    };
  }, []);

  useEffect(() => {
    if (full || shellOnly || onHover || !anchor) return;
    // Intersection, not the bounding box, so a link clipped by an overflow container (a carousel,
    // a collapsed menu) does not count as on screen.
    let intersecting = false;
    const observer = new IntersectionObserver(([entry]) => {
      intersecting = entry?.isIntersecting ?? false;
    });
    observer.observe(anchor);
    const stop = onScrollSettled(() => {
      if (intersecting && rendered(anchor)) setIntent(true);
    });
    return () => {
      stop();
      observer.disconnect();
    };
  }, [full, shellOnly, onHover, anchor]);

  // Watches for an answer to a prefetch of the link's page: a successful response for its path (the
  // route's tree or a segment of the page, `_rsc` requests). The App Shell prefetch of a page whose
  // content is all static already holds the whole page, so a full prefetch after it sends nothing.
  const href = typeof props.href === "string" ? props.href : null;
  useEffect(() => {
    if (!wantsAnswer || !href || answered.current) return;
    const path = new URL(href, window.location.href).pathname;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
        // A refused or failed request has an entry too, without a successful status.
        if (entry.responseStatus < 200 || entry.responseStatus > 299) continue;
        const url = new URL(entry.name);
        if (url.pathname !== path || !url.searchParams.has("_rsc")) continue;
        answered.current = true;
        observer.disconnect();
        return;
      }
    });
    observer.observe({ type: "resource", buffered: true });
    return () => observer.disconnect();
  }, [wantsAnswer, href]);

  return (
    <>
      {prefetch === "ahead" && anchor && href ? (
        <PrefetchAhead anchor={anchor} href={href} />
      ) : null}
      <NextLink
        {...props}
        ref={setRef}
        prefetch={full ? true : onHover ? false : "auto"}
        onMouseEnter={(event) => {
          setIntent(true);
          onMouseEnter?.(event);
        }}
        onFocus={(event) => {
          setIntent(true);
          onFocus?.(event);
        }}
        onTouchStart={(event) => {
          setIntent(true);
          onTouchStart?.(event);
        }}
        onNavigate={(event) => {
          let prevented = false;
          onNavigate?.({
            preventDefault: () => {
              prevented = true;
              event.preventDefault();
            },
          });
          if (!prevented && answered.current) onPrefetchedNavigate?.();
        }}
      />
    </>
  );
}

/**
 * Sends the full prefetch of `href` once `anchor` comes within one screen of the viewport and is
 * rendered: `router.prefetch` with the kind `"full"`, the fetch strategy next/link's
 * `prefetch={true}` uses (its own viewport margin is only 200 px). A product card's App Shell
 * prefetch (`"auto"`) carries only the route tree, never the page, so it would answer without making
 * the page ready (measured, #544). Its own component, so only an `"ahead"` link reads the router.
 */
function PrefetchAhead({ anchor, href }: { anchor: HTMLAnchorElement; href: string }) {
  const router = useRouter();
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || !rendered(anchor)) return;
        observer.disconnect();
        router.prefetch(href, FULL_PREFETCH);
      },
      { rootMargin: AHEAD_MARGIN },
    );
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [anchor, href, router]);
  return null;
}
