// The navigation progress line (#553, D-193): which link's navigation waits for its page, if any,
// and the line itself, one element added to `<body>` while one does. Browser-only, written only in
// the Link wrapper's effects (spec 00 rule 14). The line belongs to no link, so it outlives the one
// that started it: a drawer closes on its link's click, and the link with it, while the page is
// still on its way. It is no React component in a layout: a layout that imports one gives its route
// its own copy of the Link wrapper's chunk (measured on #603: about 10 KB more on the 404 page).
type Waiting = { readonly id: string; readonly from: string };
let waiting: Waiting | null = null;
let orphanFrame = 0;
let limitTimer: ReturnType<typeof setTimeout> | undefined;
let line: HTMLSpanElement | null = null;
// The line's longest showing. A site path that answers with a file to save (`Content-Disposition:
// attachment`) leaves the page where it is, and Next.js keeps its link pending for good (#603).
const NAVIGATION_PENDING_LIMIT_MS = 15_000;

// A 2 px line in the shop's primary colour along the top of the window, shown only after 200 ms
// (`animate-navigation-pending`), so a quick navigation shows nothing; still under reduced motion.
const LINE_CLASSES =
  "pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 origin-left animate-navigation-pending bg-primary motion-reduce:animate-navigation-pending-static";

function setWaiting(next: Waiting | null) {
  cancelAnimationFrame(orphanFrame);
  orphanFrame = 0;
  clearTimeout(limitTimer);
  waiting = next;
  if (next) {
    limitTimer = setTimeout(() => {
      if (waiting === next) setWaiting(null);
    }, NAVIGATION_PENDING_LIMIT_MS);
    // One element for every link's wait: a link clicked while the line shows keeps it as it is.
    if (!line) {
      line = document.createElement("span");
      line.setAttribute("aria-hidden", "true");
      line.dataset.slot = "navigation-pending";
      line.className = LINE_CLASSES;
      document.body.append(line);
    }
  } else {
    line?.remove();
    line = null;
  }
}

/**
 * The waiting link is gone (its drawer closed on the click): keep the line until the address
 * changes, which is when the page has committed.
 */
export function orphanWaiting(id: string) {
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

/** A link's navigation waits for its page (Next.js's `useLinkStatus` says it is pending). */
export function startWaiting(id: string) {
  setWaiting({ id, from: location.href });
}

/** A link's navigation is done (pending no more), if it is still the one the line shows. */
export function leaveWaiting(id: string) {
  if (waiting?.id === id) setWaiting(null);
}
