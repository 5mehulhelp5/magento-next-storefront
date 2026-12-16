"use client";

import { createContext, use, useCallback, useId, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { customOptionProblems, customOptionsChoice } from "@/lib/catalog/custom-options";
import type { CustomOptionProblem, CustomValues } from "@/lib/catalog/custom-options";
import type { CustomOption } from "@/lib/catalog/types";
import type { CartLineOption, CustomOptionsInput } from "@/lib/cart/types";

// What the shopper has filled in of a product's custom options (spec 03, section 4; D-150). Client
// state that spans the option form and the buy box, which sit in different holes, like a bundle's
// choice (`purchase-choice.tsx`). Add to cart reads it: it adds the options when they can be sent,
// and otherwise shows what is missing on the form and focuses it, so the button is never disabled
// for an option (the shopper learns what to fill in by pressing it).

type CustomOptionsState = {
  readonly options: readonly CustomOption[];
  readonly values: CustomValues;
  readonly setValue: (uid: string, value: string | readonly string[]) => void;
  /** The problems the form shows: none until Add to cart was pressed once. */
  readonly problems: ReadonlyMap<string, CustomOptionProblem>;
  /** The id of an option's control (its first one, for a group), for labels and focus. */
  readonly fieldId: (uid: string) => string;
  /**
   * The options as the add carries them, or null after showing why they cannot go (the first
   * such option focused).
   */
  readonly check: (
    locale: string,
  ) => { input: CustomOptionsInput; labels: CartLineOption[] } | null;
};

const CustomOptionsContext = createContext<CustomOptionsState | null>(null);

const NO_PROBLEMS: ReadonlyMap<string, CustomOptionProblem> = new Map();

export function CustomOptionsProvider({
  options,
  initial,
  children,
}: {
  options: readonly CustomOption[];
  /** What is filled in to begin with: a cart line's options in its editor (#547); else nothing. */
  initial?: CustomValues;
  children: ReactNode;
}) {
  const id = useId();
  const [values, setValues] = useState<CustomValues>(initial ?? {});
  const [checked, setChecked] = useState(false);
  const setValue = useCallback(
    (uid: string, value: string | readonly string[]) =>
      setValues((current) => ({ ...current, [uid]: value })),
    [],
  );
  const fieldId = useCallback(
    (uid: string) => `${id}-${options.findIndex((option) => option.uid === uid)}`,
    [id, options],
  );
  const state = useMemo((): CustomOptionsState => {
    const problems = checked ? customOptionProblems(options, values) : NO_PROBLEMS;
    return {
      options,
      values,
      setValue,
      problems,
      fieldId,
      check: (locale) => {
        const choice = customOptionsChoice(options, values, locale);
        if (choice) return choice;
        setChecked(true);
        const now = customOptionProblems(options, values);
        const first = options.find((option) => now.has(option.uid));
        if (first) document.getElementById(fieldId(first.uid))?.focus();
        return null;
      },
    };
  }, [options, values, checked, setValue, fieldId]);
  return <CustomOptionsContext value={state}>{children}</CustomOptionsContext>;
}

/** The product's custom options, or null for a product without any. */
export function useCustomOptions(): CustomOptionsState | null {
  return use(CustomOptionsContext);
}
