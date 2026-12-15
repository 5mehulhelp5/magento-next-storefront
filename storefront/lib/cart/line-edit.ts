import type { BundleChoice } from "@/lib/catalog/product-choice";
import type { BundleOptions, ConfigurableOptions } from "@/lib/catalog/types";
import type { Selection } from "@/lib/catalog/variant-selection";

import type { LineChoiceInput } from "./input";
import type { CartLine, LineChoice } from "./types";

// A cart line's editor (#547): where it starts from the line's choice, by Magento's UIDs, and
// whether what the shopper chose differs from it. Pure, for the line editor and its tests.

/** Whether a line has options to edit, and where: a bundle's are edited on the cart page only. */
export function lineEditing(line: CartLine, compact: boolean): "editor" | "product" | null {
  switch (line.kind) {
    case "configurable":
      return "editor";
    case "downloadable":
      // Links bought one by one, or custom options: else every link comes with it (#618's review).
      return line.choice.links.length > 0 || Object.keys(line.choice.custom).length > 0
        ? "editor"
        : null;
    case "bundle":
      return compact ? "product" : "editor";
    case "simple":
      // A simple line has only its custom options to edit, and the line names only those it holds.
      return Object.keys(line.choice.custom).length > 0 ? "editor" : null;
  }
}

/** A configurable line's values as the option picker's selection, by attribute code. */
export function initialSelection(options: ConfigurableOptions, choice: LineChoice): Selection {
  const chosen = new Set(choice.selected);
  const selection: Record<string, string> = {};
  for (const option of options.options) {
    const value = option.values.find((candidate) => chosen.has(candidate.uid));
    if (value) selection[option.code] = value.id;
  }
  return selection;
}

/**
 * `bundle/<option>/<selection>` of a bundle selection's UID: the product's UID ends with the
 * selection's default quantity and the cart's with the line's, so only these two are compared.
 */
function bundleKey(uid: string): string | null {
  const decoded = decode(uid);
  const match = decoded && /^bundle\/(\d+)\/(\d+)(?:\/|$)/.exec(decoded);
  return match ? `${match[1]}/${match[2]}` : null;
}

function decode(uid: string): string | null {
  try {
    return atob(uid);
  } catch {
    return null;
  }
}

/** A bundle line's selections as the bundle form's choice, with the quantities it holds. */
export function initialBundleChoice(options: BundleOptions, choice: LineChoice): BundleChoice {
  const held = new Map<string, number>();
  for (const option of choice.bundle) {
    for (const value of option.values) {
      const key = bundleKey(value.uid);
      if (key) held.set(key, value.quantity);
    }
  }
  const selected: Record<string, readonly string[]> = {};
  const quantities: Record<string, string> = {};
  for (const item of options.items) {
    const chosen = item.selections.filter((selection) => {
      const key = bundleKey(selection.uid);
      return key !== null && held.has(key);
    });
    selected[item.uid] = chosen.map((selection) => selection.uid);
    for (const selection of chosen) {
      const key = bundleKey(selection.uid);
      if (selection.canChangeQuantity && key) quantities[selection.uid] = String(held.get(key));
    }
  }
  return { selected, quantities };
}

/**
 * Whether two choices are the same, whatever the order of their lists: the editor's Save waits
 * for a choice that differs from the line's (the approved boards).
 */
export function sameChoice(a: LineChoiceInput, b: LineChoiceInput): boolean {
  return canonical(a) === canonical(b);
}

function canonical(choice: LineChoiceInput): string {
  const sorted = (list: readonly string[]) => [...list].sort();
  const custom = choice.custom && {
    selected: sorted(choice.custom.selected),
    entered: [...choice.custom.entered].map((option) => `${option.uid}=${option.value}`).sort(),
  };
  const own =
    choice.kind === "configurable"
      ? sorted(choice.selected)
      : choice.kind === "downloadable"
        ? sorted(choice.links)
        : choice.kind === "bundle"
          ? choice.selections
              .map(
                (selection) =>
                  `${bundleKey(selection.uid) ?? selection.uid}×${selection.quantity ?? ""}`,
              )
              .sort()
          : [];
  const empty =
    !custom || (custom.selected.length === 0 && custom.entered.length === 0) ? null : custom;
  return JSON.stringify([choice.kind, choice.sku, own, empty]);
}
