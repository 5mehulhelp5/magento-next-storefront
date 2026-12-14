"use client";

import NextLink, { useLinkStatus } from "next/link";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
 */
export type LinkPrefetch = "intent" | "full" | "shell" | "hover";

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
    >
      {props.children}
      <PendingReporter />
    </NextLink>
  );
}

// The navigation progress line (#553, D-193): which link's navigation waits for its page, if any.
// Browser-only, written only in effects (spec 00 rule 14). The line is drawn once, by
// `NavigationPendingLine` in the store's layout, so it outlives the link that started it: a drawer
// closes on its link's click, and the link with it, while the page is still on its way.
type Waiting = { readonly id: string; readonly from: string };
let waiting: Waiting | null = null;
let orphanFrame = 0;
let limitTimer: ReturnType<typeof setTimeout> | undefined;
const waitingListeners = new Set<() => void>();
// The line's longest showing. A site path that answers with a file to save (`Content-Disposition:
// attachment`) leaves the page where it is, and Next.js keeps its link pending for good (#603).
const NAVIGATION_PENDING_LIMIT_MS = 15_000;

function setWaiting(next: Waiting | null) {
  cancelAnimationFrame(orphanFrame);
  orphanFrame = 0;
  clearTimeout(limitTimer);
  waiting = next;
  if (next) {
    limitTimer = setTimeout(() => {
      if (waiting === next) setWaiting(null);
    }, NAVIGATION_PENDING_LIMIT_MS);
  }
  for (const listener of waitingListeners) listener();
}

/** The waiting link is gone: keep the line until the address changes (the page has committed). */
function orphan(id: string) {
  if (waiting?.id !== id) return;
  const { from } = waiting;
  const watch = () => {
    if (waiting?.id !== id) return;
    if (location.href !== from) {
      setWaiting(null);
      return;
    }
    orphanFrame = requestAnimationFrame(watch);
  };
  orphanFrame = requestAnimationFrame(watch);
}

function subscribeWaiting(listener: () => void) {
  waitingListeners.add(listener);
  return () => {
    waitingListeners.delete(listener);
  };
}

/**
 * Reports this link's navigation to the line while Next.js says it is pending: only when its
 * prefetch had not answered, and only for the last link clicked.
 */
function PendingReporter() {
  const { pending } = useLinkStatus();
  const id = useId();
  const stillPending = useEffectEvent(() => pending);
  useEffect(() => {
    if (!pending) return;
    setWaiting({ id, from: location.href });
    return () => {
      // Unmounted while pending (its drawer closed): the navigation goes on without the link.
      if (stillPending()) orphan(id);
      else if (waiting?.id === id) setWaiting(null);
    };
  }, [pending, id]);
  return null;
}

/**
 * The navigation progress line (#553, D-193): a 2 px line in the shop's primary colour along the top
 * of the window while a link's navigation waits for its page, rendered once by the store's layout.
 * It appears only after 200 ms (`animate-navigation-pending`), so a quick navigation shows nothing.
 */
export function NavigationPendingLine() {
  const shown = useSyncExternalStore(
    subscribeWaiting,
    () => waiting !== null,
    () => false,
  );
  if (!shown) return null;
  return (
    <span
      aria-hidden
      data-slot="navigation-pending"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 origin-left animate-navigation-pending bg-primary motion-reduce:animate-navigation-pending-static"
    />
  );
}
