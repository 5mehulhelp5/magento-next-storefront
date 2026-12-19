/**
 * What a toast is (research 20, the Toast README of the design system; #546): the timing,
 * priority and replacing rules, kept apart from Base UI so they are unit-tested. Toasts live only
 * in the page's region: the cart drawer has none, and a dialog's messages stay inside it (#546,
 * the owner's second round).
 */

/** At most three toasts per region; Base UI keeps the oldest mounted and `inert` past the limit. */
export const TOAST_LIMIT = 3;

/** A success whose result the page also shows closes after 6 s (paused on hover, focus, blur). */
export const TIMED_SUCCESS_MS = 6000;

export type ToastTone = "success" | "error";

export interface NotifyInput {
  tone: ToastTone;
  /** One sentence from the message catalogue, or Magento's own message, word for word. */
  title: string;
  description?: string;
  /** The same id replaces its toast (and restarts its timer) instead of stacking a second one. */
  id?: string;
  /**
   * A success only: `elsewhere` when the page also shows the result (the saved values), so it
   * closes after 6 s; `only` when the toast is the only confirmation (a
   * message sent, a password changed), so it stays until closed. Errors always stay.
   */
  confirms?: "elsewhere" | "only";
  /** A small outline button, such as Undo. */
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
  /**
   * Always `low`, errors included: Base UI renders a `high` toast `aria-hidden` and announces only a
   * separate `role="alert"` copy, so its Close button could not be found in a screen reader's
   * browse mode, and an error stays until closed. Every toast is announced politely by the shop
   * frame's live region (`toaster.tsx`).
   */
  priority: "low";
  actionProps?: { children: string; onClick: () => void };
}

export function toastOptions(input: NotifyInput): ToastOptions {
  const error = input.tone === "error";
  return {
    ...(input.id === undefined ? {} : { id: input.id }),
    type: input.tone,
    title: input.title,
    timeout: error || input.confirms !== "elsewhere" ? 0 : TIMED_SUCCESS_MS,
    priority: "low",
    // Both keys always, even when empty: Base UI merges a toast added again by id into the open one
    // (`{ ...prev, ...updates }`), so a missing key would keep the old description or action.
    description: input.description,
    actionProps:
      input.action === undefined
        ? undefined
        : { children: input.action.label, onClick: input.action.onClick },
  };
}
