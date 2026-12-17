/**
 * What a toast is and where it goes (research 20, the Toast README of the design system; #546):
 * the timing, priority and routing rules, kept apart from Base UI so they are unit-tested. A
 * toast goes to the open modal's region (the cart drawer, a dialog) while one is mounted, else to
 * the page's; a modal's toasts move to the page's region with their remaining time when it closes.
 */

/** At most three toasts per region; Base UI keeps the oldest mounted and `inert` past the limit. */
export const TOAST_LIMIT = 3;

/** A success whose result the page also shows closes after 6 s (paused on hover, focus, blur). */
export const TIMED_SUCCESS_MS = 6000;

/** A moved toast keeps at least this long, so it is not gone in the frame it lands. */
export const MIN_MOVED_MS = 1000;

export type ToastTone = "success" | "error";

export interface NotifyInput {
  tone: ToastTone;
  /** One sentence from the message catalogue, or Magento's own message, word for word. */
  title: string;
  description?: string;
  /** The same id replaces its toast (and restarts its timer) instead of stacking a second one. */
  id?: string;
  /**
   * A success only: `elsewhere` when the page also shows the result (the added line and the count,
   * the saved values), so it closes after 6 s; `only` when the toast is the only confirmation (a
   * message sent, a password changed), so it stays until closed. Errors always stay.
   */
  confirms?: "elsewhere" | "only";
  /** A small outline button: Undo, View cart. */
  action?: { label: string; onClick: () => void };
}

/** The options Base UI's `toastManager.add` takes, as this module fills them. */
export interface ToastOptions {
  id?: string;
  type: ToastTone;
  title: string;
  description?: string;
  /** 0: stays until closed. */
  timeout: number;
  /** `low` is announced politely (`role="status"`), `high` urgently (`role="alert"`). */
  priority: "low" | "high";
  actionProps?: { children: string; onClick: () => void };
  onClose?: () => void;
}

export function toastOptions(input: NotifyInput): ToastOptions {
  const error = input.tone === "error";
  return {
    ...(input.id === undefined ? {} : { id: input.id }),
    type: input.tone,
    title: input.title,
    timeout: error || input.confirms !== "elsewhere" ? 0 : TIMED_SUCCESS_MS,
    priority: error ? "high" : "low",
    // Both keys always, even when empty: Base UI merges a toast added again by id into the open one
    // (`{ ...prev, ...updates }`), so a missing key would keep the old description or action.
    description: input.description,
    actionProps:
      input.action === undefined
        ? undefined
        : { children: input.action.label, onClick: input.action.onClick },
  };
}

/**
 * The time a toast moved from a closing modal to the page keeps: an untimed one stays untimed, a
 * timed one keeps what is left of its time (at least `MIN_MOVED_MS`). The modal's pauses are not
 * counted, so a toast that was hovered in the drawer may close a little early on the page.
 */
export function remainingTimeout(timeout: number, addedAt: number, now: number): number {
  if (timeout === 0) return 0;
  return Math.max(MIN_MOVED_MS, timeout - Math.max(0, now - addedAt));
}

/** The part of Base UI's toast manager the router uses. */
export interface ToastSink {
  add(options: ToastOptions): string;
  close(id: string): void;
}

interface Live {
  options: ToastOptions;
  addedAt: number;
}

interface Region {
  sink: ToastSink;
  live: Map<string, Live>;
}

/**
 * Sends each toast to the region on top: the newest mounted modal region, else the page's. It
 * remembers the toasts it sent to a modal region until they close, so `release` can move them to
 * the page when that region unmounts.
 */
export function createToastRouter(page: ToastSink, clock: () => number = Date.now) {
  const modals: Region[] = [];

  function addTo(region: Region | undefined, options: ToastOptions): string {
    if (!region) return page.add(options);
    let id = "";
    id = region.sink.add({
      ...options,
      onClose: () => {
        region.live.delete(id);
      },
    });
    region.live.set(id, { options: { ...options, id }, addedAt: clock() });
    return id;
  }

  return {
    notify(input: NotifyInput): string {
      const options = toastOptions(input);
      const modal = modals.at(-1);
      // The same id lives in one region at a time.
      if (modal && options.id !== undefined) page.close(options.id);
      return addTo(modal, options);
    },

    /** A modal's region mounted: new toasts go to it. */
    register(sink: ToastSink): void {
      modals.push({ sink, live: new Map() });
    },

    /** A modal's region is unmounting: its open toasts move down with their time left. */
    release(sink: ToastSink): void {
      const index = modals.findIndex((region) => region.sink === sink);
      if (index === -1) return;
      const [region] = modals.splice(index, 1);
      const now = clock();
      const below = modals.at(-1);
      for (const { options, addedAt } of region.live.values()) {
        addTo(below, { ...options, timeout: remainingTimeout(options.timeout, addedAt, now) });
      }
      region.live.clear();
    },

    /** How many modal regions are mounted (for tests). */
    get modalCount(): number {
      return modals.length;
    },
  };
}

export type ToastRouter = ReturnType<typeof createToastRouter>;
