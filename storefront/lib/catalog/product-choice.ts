import { MAX_LINE_QUANTITY } from "@/lib/cart/types";
import type {
  BundleOptions,
  DownloadableOptions,
  GroupedOptions,
  Product,
  StockState,
} from "@/lib/catalog/types";

// What the shopper has chosen on a bundle, grouped or downloadable product (spec 03, section 4.1),
// and whether the buy box can enable. Pure, so the option components and the buy box derive the
// same state, and unit tests cover it. Quantities are kept as typed and read with
// `parseQuantity`; nothing here computes a price or decides stock (rule 17): stock is Magento's,
// by SKU, from the stock entry.

/**
 * Whole numbers from 0 to this; above it the field is invalid. The cart's own limit for one line,
 * which the add-to-cart schema caps each child's and selection's quantity at, so the form never
 * builds an input the action refuses.
 */
export const MAX_QUANTITY = MAX_LINE_QUANTITY;

/** A field's quantity: a whole number from 0 to MAX_QUANTITY, else null. */
export function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= MAX_QUANTITY ? value : null;
}

/** A bundle's choice: the selection uids chosen per item uid, and each selection's quantity. */
export type BundleChoice = {
  readonly selected: Readonly<Record<string, readonly string[]>>;
  readonly quantities: Readonly<Record<string, string>>;
};

/** A grouped product's choice: each child's quantity by SKU, as typed. */
export type GroupedChoice = Readonly<Record<string, string>>;

/** A downloadable product's choice: the uids of the links chosen. */
export type DownloadableChoice = readonly string[];

/**
 * Whether the buy box can enable, and why not: `choose` while a required choice is missing,
 * `quantity` while a quantity field is invalid; otherwise the stock state of what is chosen,
 * null until stock is known.
 */
export type PurchaseState =
  | { readonly kind: "choose" }
  | { readonly kind: "quantity" }
  | { readonly kind: "ready"; readonly stock: StockState | null };

/** The stock the stock hole read: the product's own and its children's by SKU. */
export type PurchaseStock = {
  readonly own: StockState;
  readonly bySku: ReadonlyMap<string, StockState>;
};

const SOLD_OUT: StockState = { inStock: false, onlyLeft: null };

/**
 * A grouped child's field: empty reads as 0, as on Magento's own grouped form; otherwise as
 * `parseQuantity`.
 */
export function parseGroupedQuantity(text: string): number | null {
  return text.trim() === "" ? 0 : parseQuantity(text);
}

/** Magento's default quantity (a decimal where the product allows one) as a whole-number field. */
function defaultField(quantity: number, min: number): string {
  return String(Math.min(MAX_QUANTITY, Math.max(min, Math.round(quantity))));
}

/**
 * Magento's defaults: each item's default selections (one for a single-choice input), and each
 * selection's default quantity, rounded to a whole number of at least 1.
 */
export function initialBundleChoice(options: BundleOptions): BundleChoice {
  const selected: Record<string, readonly string[]> = {};
  const quantities: Record<string, string> = {};
  for (const item of options.items) {
    const defaults = item.selections.filter((selection) => selection.isDefault);
    const single = item.input === "select" || item.input === "radio";
    selected[item.uid] = (single ? defaults.slice(0, 1) : defaults).map(
      (selection) => selection.uid,
    );
    for (const selection of item.selections) {
      quantities[selection.uid] = defaultField(selection.quantity, 1);
    }
  }
  return { selected, quantities };
}

/** The choice with an item's selections replaced (an empty list clears it). */
export function chooseBundle(
  choice: BundleChoice,
  itemUid: string,
  selectionUids: readonly string[],
): BundleChoice {
  return { ...choice, selected: { ...choice.selected, [itemUid]: [...new Set(selectionUids)] } };
}

/** The choice with a selection's quantity field set to `text`. */
export function setBundleQuantity(
  choice: BundleChoice,
  selectionUid: string,
  text: string,
): BundleChoice {
  return { ...choice, quantities: { ...choice.quantities, [selectionUid]: text } };
}

/**
 * A bundle's buy-box state: every required item needs a selection, a selection whose quantity the
 * shopper sets needs a whole number of at least 1, and the bundle is sold out when it or any chosen
 * selection's product is (a product the stock entry does not list counts as sold out, D-073).
 */
export function bundleState(
  options: BundleOptions,
  choice: BundleChoice,
  stock: PurchaseStock | null,
): PurchaseState {
  const chosen = options.items.flatMap((item) => {
    const uids = new Set(choice.selected[item.uid] ?? []);
    return item.selections.filter((selection) => uids.has(selection.uid));
  });
  for (const item of options.items) {
    if (!item.required) continue;
    const uids = new Set(choice.selected[item.uid] ?? []);
    if (!item.selections.some((selection) => uids.has(selection.uid))) return { kind: "choose" };
  }
  if (chosen.length === 0) return { kind: "choose" };
  for (const selection of chosen) {
    if (!selection.canChangeQuantity) continue;
    const quantity = parseQuantity(choice.quantities[selection.uid] ?? "");
    if (quantity === null || quantity < 1) return { kind: "quantity" };
  }
  if (!stock) return { kind: "ready", stock: null };
  const soldOut =
    !stock.own.inStock ||
    chosen.some((selection) => !(stock.bySku.get(selection.sku) ?? SOLD_OUT).inStock);
  return { kind: "ready", stock: soldOut ? SOLD_OUT : { inStock: true, onlyLeft: null } };
}

/** Magento's default quantity of each child, rounded to a whole number. */
export function initialGroupedChoice(options: GroupedOptions): GroupedChoice {
  return Object.fromEntries(
    options.children.map((child) => [child.sku, defaultField(child.quantity, 0)]),
  );
}

/**
 * A grouped product's buy-box state: every quantity field a whole number, at least one child
 * above zero, and none of those sold out (nor the grouped product itself). A sold-out child's
 * field is disabled and does not count.
 */
export function groupedState(
  options: GroupedOptions,
  choice: GroupedChoice,
  stock: PurchaseStock | null,
): PurchaseState {
  const isSoldOut = (sku: string) => stock !== null && !(stock.bySku.get(sku) ?? SOLD_OUT).inStock;
  let wanted = 0;
  for (const child of options.children) {
    if (isSoldOut(child.sku)) continue;
    const quantity = parseGroupedQuantity(choice[child.sku] ?? "");
    if (quantity === null) return { kind: "quantity" };
    if (quantity > 0) wanted += 1;
  }
  if (wanted === 0) return { kind: "choose" };
  if (!stock) return { kind: "ready", stock: null };
  return {
    kind: "ready",
    stock: stock.own.inStock ? { inStock: true, onlyLeft: null } : SOLD_OUT,
  };
}

/** No link is chosen when the page opens. */
export function initialDownloadableChoice(): DownloadableChoice {
  return [];
}

/**
 * A downloadable product's buy-box state: with links bought separately, at least one chosen; its
 * stock is the product's own, as for a simple product.
 */
export function downloadableState(
  options: DownloadableOptions,
  choice: DownloadableChoice,
  stock: PurchaseStock | null,
): PurchaseState {
  if (options.separately) {
    const chosen = new Set(choice);
    if (!options.links.some((link) => chosen.has(link.uid))) return { kind: "choose" };
  }
  return { kind: "ready", stock: stock ? stock.own : null };
}

type ChoiceOptions = BundleOptions | GroupedOptions | DownloadableOptions;

/** Whether Magento answered anything to choose: a product without it cannot be ordered here. */
export function hasChoices(options: ChoiceOptions): boolean {
  switch (options.kind) {
    case "bundle":
      return options.items.length > 0;
    case "grouped":
      return options.children.length > 0;
    case "downloadable":
      return options.links.length > 0;
  }
}

/**
 * Whether the product page offers the product for sale, with a buy box and its stock (spec 03,
 * section 4): a simple or virtual product, a configurable one with an option to choose, or a
 * bundle, grouped or downloadable one with something to choose, and no required custom option the
 * storefront does not take (D-150). Otherwise the page shows "not available online", and its
 * structured data states no availability (#563).
 */
export function sellsOnline(product: Product): boolean {
  if (product.unsupportedOption) return false;
  if (product.type === "simple" || product.type === "virtual") return true;
  const options = product.options;
  if (product.type === "configurable") {
    return options?.kind === "configurable" && options.options.length > 0;
  }
  return (
    options !== null &&
    options.kind !== "configurable" &&
    options.kind === product.type &&
    hasChoices(options)
  );
}
