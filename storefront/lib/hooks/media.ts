import { useSyncExternalStore } from "react";

import { MEDIA } from "@/lib/hooks/queries";
import type { MediaName } from "@/lib/hooks/queries";

// The browser conditions components read, each named once (spec 00 section 3.1, #346; D-122).
// Read through `useSyncExternalStore`, whose server snapshot is false: the server and hydration
// render as if none holds, and the browser's answer follows right after hydration. No state of its
// own: each read asks the browser.

type Subscribe = (onChange: () => void) => () => void;

const never = () => false;

// One stable subscribe and snapshot per query, so `useSyncExternalStore` never resubscribes.
const QUERIES = Object.fromEntries(
  Object.entries(MEDIA).map(([name, query]) => [
    name,
    {
      subscribe: ((onChange) => {
        const list = window.matchMedia(query);
        list.addEventListener("change", onChange);
        return () => list.removeEventListener("change", onChange);
      }) satisfies Subscribe,
      matches: () => window.matchMedia(query).matches,
    },
  ]),
) as Record<MediaName, { subscribe: Subscribe; matches: () => boolean }>;

/** Whether the named media query holds now: for an event handler or an effect that reads it once. */
export function mediaMatches(name: MediaName): boolean {
  return QUERIES[name].matches();
}

/** Whether the named media query holds, kept current; false on the server and in hydration. */
export function useMediaQuery(name: MediaName): boolean {
  const query = QUERIES[name];
  return useSyncExternalStore(query.subscribe, query.matches, never);
}

type Connection = EventTarget & { readonly saveData?: boolean };

function connection(): Connection | undefined {
  return (navigator as { connection?: Connection }).connection;
}

const subscribeSaveData: Subscribe = (onChange) => {
  const current = connection();
  current?.addEventListener("change", onChange);
  return () => current?.removeEventListener("change", onChange);
};

const saveData = () => connection()?.saveData === true;

/** Whether the shopper asked to save data (Save-Data); false on the server and where unknown. */
export function useSaveData(): boolean {
  return useSyncExternalStore(subscribeSaveData, saveData, never);
}

const subscribeLoad: Subscribe = (onChange) => {
  window.addEventListener("load", onChange);
  return () => window.removeEventListener("load", onChange);
};

const loaded = () => document.readyState === "complete";

/** Whether the page's `load` event has fired; false on the server and in hydration. */
export function usePageLoaded(): boolean {
  return useSyncExternalStore(subscribeLoad, loaded, never);
}
