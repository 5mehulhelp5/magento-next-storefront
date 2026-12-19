"use client";

import { createContext, lazy, Suspense, use, useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import type { NotifyInput } from "@/components/ui/toast-policy";

/**
 * The shop's toasts (#546; the design system's Toast README): one region at the bottom of the
 * window, around the whole shop frame. Only this provider and its queue are in the first load (the
 * cart's is at its budget, #618); the region and Base UI's toast (`toast.tsx`) load when the first
 * toast is raised, so a page that raises none never fetches them. That toast waits in the queue
 * until the region is in the page, empty, and is then added, so it is announced (WCAG 4.1.3).
 */

type Notify = (input: NotifyInput) => void;

const NotifyContext = createContext<Notify | null>(null);

const PageToaster = lazy(() => import("@/components/ui/toast"));

/** How long the region is in the page, empty, before its first toast goes in. */
const LIVE_REGION_DELAY_MS = 250;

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

  const notify = useCallback<Notify>((input) => {
    if (add.current) {
      add.current(input);
      return;
    }
    queue.current.push(input);
    setLoad(true);
  }, []);

  // Called by the region once Base UI's provider listens: what waited is added once the empty live
  // region has had time to be registered by assistive technology, so its first toast is announced.
  const ready = useCallback((next: Notify) => {
    add.current = next;
    const waiting = queue.current.splice(0);
    if (waiting.length > 0) setTimeout(() => waiting.forEach(next), LIVE_REGION_DELAY_MS);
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
