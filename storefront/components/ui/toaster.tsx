"use client";

import {
  createContext,
  lazy,
  Suspense,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import type { NotifyInput } from "@/components/ui/toast-policy";

/**
 * The shop's toasts (#546; the design system's Toast README): one region at the bottom of the
 * window, around the whole shop frame. Only this provider and its queue are in the first load (the
 * cart's is at its budget, #618); the region and Base UI's toast (`toast.tsx`) load on the
 * shopper's first press or key, or at once when a toast is raised before that. A toast raised
 * meanwhile waits in the queue until the region is mounted, empty, so it is announced (WCAG 4.1.3).
 */

type Notify = (input: NotifyInput) => void;

const NotifyContext = createContext<Notify | null>(null);

const PageToaster = lazy(() => import("@/components/ui/toast"));

/** Raises a toast in the page's region. */
export function useNotify(): Notify {
  const notify = use(NotifyContext);
  if (notify === null) throw new Error("useNotify() needs a Toasts provider (the shop frame's)");
  return notify;
}

export function Toasts({ children }: { children: ReactNode }) {
  const t = useTranslator();
  const queue = useRef<NotifyInput[]>([]);
  const add = useRef<Notify | null>(null);
  const [load, setLoad] = useState(false);

  useEffect(() => {
    // The first press or key: every toast answers one, after a round trip at least, so the region
    // is in the page well before its first toast; a page nobody touches never loads it.
    const start = () => setLoad(true);
    const events = ["pointerdown", "keydown"] as const;
    for (const event of events)
      window.addEventListener(event, start, { once: true, capture: true });
    return () => {
      for (const event of events) window.removeEventListener(event, start, { capture: true });
    };
  }, []);

  const notify = useCallback<Notify>((input) => {
    if (add.current) {
      add.current(input);
      return;
    }
    queue.current.push(input);
    setLoad(true);
  }, []);

  // Called by the region once Base UI's provider listens: what waited is added a frame later, into
  // a live region that is already in the page.
  const ready = useCallback((next: Notify) => {
    add.current = next;
    const waiting = queue.current.splice(0);
    if (waiting.length > 0) requestAnimationFrame(() => waiting.forEach(next));
  }, []);

  return (
    <NotifyContext value={notify}>
      {children}
      {load && (
        <Suspense fallback={null}>
          <PageToaster
            closeLabel={t("toast.close")}
            regionLabel={t("toast.region")}
            onReady={ready}
          />
        </Suspense>
      )}
    </NotifyContext>
  );
}
