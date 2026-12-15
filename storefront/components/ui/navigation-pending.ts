import "client-only";

// The navigation progress line (#553, D-193): which link's navigation waits for its page, if any,
// and the line itself, one element added to `<body>` while one does. Browser-only, written only in
// the Link wrapper's effects, and only the Link wrapper imports it (spec 00 rule 14). The line
// belongs to no link, so it outlives the one that started it: a drawer closes on its link's click,
// and the link with it, while the page is still on its way. It is no React component in a layout: a
// layout that imports one gives its route its own copy of the Link wrapper's chunk (measured on
// #603: about 10 KB more on the 404 page).

/** The link whose navigation waits, the address and history entry it started from. */
type Waiting = { readonly id: string; readonly from: string; readonly state: unknown };
let waiting: Waiting | null = null;
let orphanFrame = 0;
let removing = false;
let limitTimer: ReturnType<typeof setTimeout> | undefined;
let line: HTMLSpanElement | null = null;
let listening = false;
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
  if (!next) {
    // Removed after the commit's other effects, not at once: when one link's wait ends because
    // another link was clicked (Next.js keeps only the last one pending), the second starts in the
    // same commit and keeps the line as it is, its 200 ms delay already run.
    if (line && !removing) {
      removing = true;
      queueMicrotask(() => {
        removing = false;
        if (waiting) return;
        line?.remove();
        line = null;
      });
    }
    return;
  }
  limitTimer = setTimeout(() => {
    if (waiting === next) setWaiting(null);
  }, NAVIGATION_PENDING_LIMIT_MS);
  if (!listening) {
    // A page left for another document (a hard navigation) can come back from the back-forward
    // cache as it was: never with the line of a wait that is over.
    listening = true;
    addEventListener("pagehide", () => {
      setWaiting(null);
      line?.remove();
      line = null;
    });
  }
  if (!line) {
    line = document.createElement("span");
    line.setAttribute("aria-hidden", "true");
    line.dataset.slot = "navigation-pending";
    line.className = LINE_CLASSES;
    document.body.append(line);
  }
}

/**
 * The waiting link is gone (its drawer closed on the click): keep the line until the navigation is
 * recorded in the history. Next.js writes the history entry when the new page commits, so its
 * address changes, or, for a navigation that ends on the same address (the page's own link, a
 * redirect back to it), its state.
 */
export function orphanWaiting(id: string) {
  if (waiting?.id !== id) return;
  const { from, state } = waiting;
  const watch = () => {
    if (waiting?.id !== id) return;
    if (location.href !== from || history.state !== state) {
      setWaiting(null);
      return;
    }
    orphanFrame = requestAnimationFrame(watch);
  };
  orphanFrame = requestAnimationFrame(watch);
}

/** A link's navigation waits for its page (Next.js's `useLinkStatus` says it is pending). */
export function startWaiting(id: string) {
  setWaiting({ id, from: location.href, state: history.state });
}

/** A link's navigation is done (pending no more), if it is still the one the line shows. */
export function leaveWaiting(id: string) {
  if (waiting?.id === id) setWaiting(null);
}
