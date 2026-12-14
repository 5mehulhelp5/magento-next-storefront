"use client";

import { createContext, use, useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { inMorphWindow } from "@/components/listing/image-morph";

// The one morph in flight (spec 07 section 8, D-134): the product card's link starts it in the
// click, before the navigation's transition renders, and the product page's gallery reads it in
// that render. Nothing else carries the pair's name, so a product shown twice, a related card or the
// page left behind never takes part.

type Morph = {
  /** The pair's view transition name. */
  readonly name: string;
  /** `performance.now()` at the click. */
  readonly at: number;
  /** The card's image as the browser loaded it (its `currentSrc`), or null if it has none. */
  readonly from: string | null;
  /** The card's image as Magento names it (its `small_image`), to compare with the gallery's. */
  readonly image: string | null;
};

/**
 * The gallery's side of a morph: the card's image as loaded (`from`), which the gallery shows until
 * its own loads, and as Magento names it (`image`), so it does so only for the same file.
 */
export type MorphTarget = { readonly from: string | null; readonly image: string | null };

type Value = {
  readonly morph: Morph | null;
  readonly start: (morph: Morph) => void;
  readonly end: () => void;
};

const MorphContext = createContext<Value>({ morph: null, start: () => {}, end: () => {} });

/** A morph that never ran (the navigation was dropped, or its page came too late) ends anyway. */
const UNUSED_MS = 1000;

export function ImageMorphProvider({ children }: { children: ReactNode }) {
  const [morph, setMorph] = useState<Morph | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const end = useCallback(() => {
    clearTimeout(timer.current);
    setMorph(null);
  }, []);
  const start = useCallback((next: Morph) => {
    clearTimeout(timer.current);
    setMorph(next);
    timer.current = setTimeout(() => setMorph(null), UNUSED_MS);
  }, []);
  const value = useMemo(() => ({ morph, start, end }), [morph, start, end]);
  return <MorphContext value={value}>{children}</MorphContext>;
}

/** Starts a morph: for the card's link, in its click. */
export function useStartMorph(): (morph: Morph) => void {
  return use(MorphContext).start;
}

/** Ends the morph once it has run: for the card's image, when the pair has formed. */
export function useEndMorph(): () => void {
  return use(MorphContext).end;
}

/**
 * For the gallery: whether its image joins the morph, decided once when it first renders: the
 * morph's name is its own, and it renders within the window of the click. Joining, it also gets the
 * card's image URL (#544, D-190); null when it does not join.
 */
export function useMorphTarget(name: string | undefined): MorphTarget | null {
  const { morph } = use(MorphContext);
  const [target] = useState(() =>
    name !== undefined && morph?.name === name && inMorphWindow(morph.at, performance.now())
      ? { from: morph.from, image: morph.image }
      : null,
  );
  return target;
}
