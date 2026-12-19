import { describe, expect, it } from "vitest";

import { TIMED_SUCCESS_MS, toastOptions, type ToastOptions } from "@/components/ui/toast-policy";

/**
 * Base UI 1.9.0 adds a toast again by id the way `toast/store.js` does: merged into the open one,
 * `{ ...prev, ...updates }`.
 */
function upsert(open: Map<string, ToastOptions>, options: ToastOptions) {
  const id = options.id ?? String(open.size + 1);
  open.set(id, { ...open.get(id), ...options, id });
  return id;
}

describe("toastOptions", () => {
  it("closes a success the page also shows after 6 s", () => {
    expect(toastOptions({ tone: "success", title: "Saved", confirms: "elsewhere" })).toEqual({
      type: "success",
      title: "Saved",
      timeout: TIMED_SUCCESS_MS,
      priority: "low",
    });
    expect(TIMED_SUCCESS_MS).toBe(6000);
  });

  it("keeps a success that is the only confirmation until closed", () => {
    expect(toastOptions({ tone: "success", title: "Sent", confirms: "only" }).timeout).toBe(0);
    // Not saying is the safe default: no confirmation vanishes unless the caller says it may.
    expect(toastOptions({ tone: "success", title: "Sent" }).timeout).toBe(0);
  });

  it("keeps every error until closed, in the accessibility tree (polite, not Base UI's high)", () => {
    const options = toastOptions({ tone: "error", title: "Refused", confirms: "elsewhere" });
    expect(options.timeout).toBe(0);
    expect(options.priority).toBe("low");
    expect(options.type).toBe("error");
  });

  it("passes the id, the description and the action through", () => {
    const onClick = () => {};
    expect(
      toastOptions({
        tone: "success",
        title: "Removed from your wishlist",
        description: "Linen Wrap Dress",
        id: "wishlist",
        confirms: "elsewhere",
        action: { label: "Undo", onClick },
      }),
    ).toEqual({
      id: "wishlist",
      type: "success",
      title: "Removed from your wishlist",
      description: "Linen Wrap Dress",
      timeout: TIMED_SUCCESS_MS,
      priority: "low",
      actionProps: { children: "Undo", onClick },
    });
  });
});

describe("replacing a toast by its id", () => {
  it("clears the old description and action, as Base UI merges the new options into the old", () => {
    const open = new Map<string, ToastOptions>();
    upsert(
      open,
      toastOptions({
        id: "wishlist",
        tone: "success",
        title: "Removed",
        description: "Linen Wrap Dress",
        confirms: "elsewhere",
        action: { label: "Undo", onClick: () => {} },
      }),
    );
    upsert(open, toastOptions({ id: "wishlist", tone: "error", title: "Could not remove" }));
    const toast = open.get("wishlist");
    expect(open.size).toBe(1);
    expect(toast?.title).toBe("Could not remove");
    expect(toast?.type).toBe("error");
    expect(toast?.timeout).toBe(0);
    expect(toast?.description).toBeUndefined();
    expect(toast?.actionProps).toBeUndefined();
  });
});
