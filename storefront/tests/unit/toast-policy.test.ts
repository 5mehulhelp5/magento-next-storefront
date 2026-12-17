import { describe, expect, it } from "vitest";

import {
  MIN_MOVED_MS,
  TIMED_SUCCESS_MS,
  createToastRouter,
  remainingTimeout,
  toastOptions,
  type ToastOptions,
  type ToastSink,
} from "@/components/ui/toast-policy";

/**
 * A stand-in for Base UI's manager: records what is open, closes by id, and adds again by id the way
 * Base UI 1.9.0 does (`toast/store.js`): merged into the open toast, `{ ...prev, ...updates }`.
 */
function sink(name: string) {
  let next = 0;
  const open = new Map<string, ToastOptions>();
  const added: ToastOptions[] = [];
  const s: ToastSink & { open: typeof open; added: typeof added; name: string } = {
    name,
    open,
    added,
    add(options) {
      const id = options.id ?? `${name}-${++next}`;
      open.set(id, { ...open.get(id), ...options, id });
      added.push({ ...options, id });
      return id;
    },
    close(id) {
      const options = open.get(id);
      open.delete(id);
      options?.onClose?.();
    },
  };
  return s;
}

describe("toastOptions", () => {
  it("closes a success the page also shows after 6 s, politely", () => {
    expect(toastOptions({ tone: "success", title: "Added", confirms: "elsewhere" })).toEqual({
      type: "success",
      title: "Added",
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

  it("keeps every error until closed and announces it urgently", () => {
    const options = toastOptions({ tone: "error", title: "Refused", confirms: "elsewhere" });
    expect(options.timeout).toBe(0);
    expect(options.priority).toBe("high");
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
    const page = sink("page");
    const router = createToastRouter(page);
    router.notify({
      id: "wishlist",
      tone: "success",
      title: "Removed",
      description: "Linen Wrap Dress",
      confirms: "elsewhere",
      action: { label: "Undo", onClick: () => {} },
    });
    router.notify({ id: "wishlist", tone: "error", title: "Could not remove" });
    const toast = page.open.get("wishlist");
    expect(toast?.title).toBe("Could not remove");
    expect(toast?.type).toBe("error");
    expect(toast?.description).toBeUndefined();
    expect(toast?.actionProps).toBeUndefined();
  });
});

describe("remainingTimeout", () => {
  it("keeps an untimed toast untimed", () => {
    expect(remainingTimeout(0, 0, 60_000)).toBe(0);
  });

  it("keeps what is left of a timed one, and at least a second", () => {
    expect(remainingTimeout(6000, 1000, 3500)).toBe(3500);
    expect(remainingTimeout(6000, 0, 5900)).toBe(MIN_MOVED_MS);
    expect(remainingTimeout(6000, 0, 60_000)).toBe(MIN_MOVED_MS);
    // A clock that went backwards counts as no time spent.
    expect(remainingTimeout(6000, 5000, 1000)).toBe(6000);
  });
});

describe("createToastRouter", () => {
  it("sends to the page's region while no modal region is mounted", () => {
    const page = sink("page");
    const router = createToastRouter(page);
    router.notify({ tone: "success", title: "Saved", confirms: "elsewhere" });
    expect(page.added.map((t) => t.title)).toEqual(["Saved"]);
    expect(router.modalCount).toBe(0);
  });

  it("sends to the newest modal region while one is mounted", () => {
    const page = sink("page");
    const drawer = sink("drawer");
    const dialog = sink("dialog");
    const router = createToastRouter(page);
    router.register(drawer);
    router.notify({ tone: "success", title: "Added", confirms: "elsewhere" });
    router.register(dialog);
    router.notify({ tone: "error", title: "Refused" });
    expect(page.added).toEqual([]);
    expect(drawer.added.map((t) => t.title)).toEqual(["Added"]);
    expect(dialog.added.map((t) => t.title)).toEqual(["Refused"]);
  });

  it("moves a modal's open toasts down with their time left when it unmounts", () => {
    let now = 10_000;
    const page = sink("page");
    const drawer = sink("drawer");
    const router = createToastRouter(page, () => now);
    router.register(drawer);
    router.notify({ tone: "success", title: "Added", confirms: "elsewhere", id: "cart-added" });
    router.notify({ tone: "error", title: "Refused" });
    now += 2000;
    router.release(drawer);
    expect(page.added.map((t) => [t.title, t.timeout, t.id])).toEqual([
      ["Added", TIMED_SUCCESS_MS - 2000, "cart-added"],
      ["Refused", 0, "drawer-1"],
    ]);
    expect(router.modalCount).toBe(0);
    // Later toasts go to the page again.
    router.notify({ tone: "success", title: "Saved", confirms: "elsewhere" });
    expect(page.added.at(-1)?.title).toBe("Saved");
  });

  it("does not move a toast that was closed in the modal", () => {
    const page = sink("page");
    const drawer = sink("drawer");
    const router = createToastRouter(page);
    router.register(drawer);
    const id = router.notify({ tone: "error", title: "Refused" });
    drawer.close(id);
    router.release(drawer);
    expect(page.added).toEqual([]);
  });

  it("moves a closing dialog's toasts into the drawer below it, which moves them on in turn", () => {
    let now = 0;
    const page = sink("page");
    const drawer = sink("drawer");
    const dialog = sink("dialog");
    const router = createToastRouter(page, () => now);
    router.register(drawer);
    router.register(dialog);
    router.notify({ tone: "error", title: "Refused" });
    router.release(dialog);
    expect(drawer.added.map((t) => t.title)).toEqual(["Refused"]);
    now += 500;
    router.release(drawer);
    expect(page.added.map((t) => [t.title, t.timeout])).toEqual([["Refused", 0]]);
  });

  it("keeps one copy of an id: a toast raised in a modal closes its page twin", () => {
    const page = sink("page");
    const drawer = sink("drawer");
    const router = createToastRouter(page);
    router.notify({
      tone: "success",
      title: "Added: one",
      confirms: "elsewhere",
      id: "cart-added",
    });
    router.register(drawer);
    router.notify({
      tone: "success",
      title: "Added: two",
      confirms: "elsewhere",
      id: "cart-added",
    });
    expect([...page.open.keys()]).toEqual([]);
    expect([...drawer.open.values()].map((t) => t.title)).toEqual(["Added: two"]);
  });

  it("ignores the release of a region it does not know", () => {
    const page = sink("page");
    const router = createToastRouter(page);
    router.release(sink("stranger"));
    expect(router.modalCount).toBe(0);
  });
});
