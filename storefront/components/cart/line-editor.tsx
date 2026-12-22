import { CircleAlertIcon } from "lucide-react";
import { Suspense, use, useMemo, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

import { useCart } from "@/components/cart/cart-provider";
import { focusLine, linesOf } from "@/components/cart/line-focus";
import { BundleOptionsForm } from "@/components/product/bundle-options";
import {
  CustomOptionsProvider,
  useCustomOptions,
} from "@/components/product/custom-options-context";
import { CustomOptionsForm } from "@/components/product/custom-options-form";
import { DownloadableOptionsForm } from "@/components/product/downloadable-options";
import { OptionPickerView } from "@/components/product/option-picker";
import {
  PurchaseChoiceProvider,
  purchaseStock,
  useChoice,
} from "@/components/product/purchase-choice";
import { ProductSelectionProvider, PublishStock } from "@/components/product/product-selection";
import { StockBadge } from "@/components/product/buy-box-view";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Spinner } from "@/components/ui/spinner";
import { changeLine, loadLineEditor } from "@/lib/cart/action";
import type { LineEditorData } from "@/lib/cart/action";
import type { ViewLine } from "@/lib/cart/browser";
import { bundleItem, downloadableItem } from "@/lib/cart/buy-item";
import type { LineChoiceInput } from "@/lib/cart/input";
import { initialBundleChoice, initialSelection, sameChoice } from "@/lib/cart/line-edit";
import type { AddedProduct, CustomOptionsInput } from "@/lib/cart/types";
import { customOptionsChoice } from "@/lib/catalog/custom-options";
import { bundleState, downloadableState } from "@/lib/catalog/product-choice";
import type { BundleChoice, DownloadableChoice } from "@/lib/catalog/product-choice";
import type {
  BundleOptions,
  ConfigurableOptions,
  DownloadableOptions,
  StockState,
} from "@/lib/catalog/types";
import { choose, selectedVariant } from "@/lib/catalog/variant-selection";
import type { Selection } from "@/lib/catalog/variant-selection";
import { formatMoney } from "@/lib/format/money";
import type { ClientTranslate } from "@/lib/i18n/translate";

// A cart line's editor (#547), as the approved Cart boards draw it: the product page's own option
// controls inside the line, with Magento's stock of what is chosen and its price, then Save changes
// and Cancel. Save waits for a choice that differs from the line's, and is off while what is
// chosen is sold out (the line says why). Saving sends the line's new choice to `changeLine` through
// the cart's store, which shows the line and the totals as "Updating…" meanwhile. A refusal leaves
// the editor open with the choice and Magento's message; the line keeps its options. Loaded with
// `React.lazy` on the first Edit (spec 00 section 3.1, Lazy loading): the cart page's first load
// carries none of it.

type Props = {
  readonly line: ViewLine;
  readonly compact: boolean;
  readonly onClose: () => void;
};

const NO_CUSTOM: CustomOptionsInput = { selected: [], entered: [] };
const SOLD_OUT: StockState = { inStock: false, onlyLeft: null };

/**
 * The editor of one opening: it mounts when Edit is pressed and reads the line's product once,
 * here rather than in the line, so the cart's first load carries none of the read either.
 */
export default function LineEditor({ line, compact, onClose }: Props) {
  const [data] = useState(() => loadLineEditor({ urlKey: line.urlKey }).catch(() => null));
  return (
    // Nothing until the product's options arrive: no board draws a frame without them, and the
    // read is a cached one.
    <Suspense fallback={null}>
      <LoadedEditor line={line} compact={compact} data={data} onClose={onClose} />
    </Suspense>
  );
}

/** Closes the editor from its Cancel, whose focus goes back to the line's Edit (#82). */
function cancelFrom(button: HTMLElement, uid: string, onClose: () => void) {
  const list = linesOf(button);
  flushSync(onClose);
  focusLine(list, uid);
}

function LoadedEditor({
  line,
  compact,
  data,
  onClose,
}: Props & {
  /** The line's product; null when it could not be read. */
  readonly data: Promise<LineEditorData | null>;
}) {
  const t = useTranslator();
  const product = use(data);
  if (!product) {
    return (
      <EditorFrame line={line} compact={compact} t={t}>
        <Alert message={t("cart.editUnavailable")} />
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={buttonVariants({ variant: "ghost" })}
            onClick={(event) => cancelFrom(event.currentTarget, line.uid, onClose)}
          >
            {t("cart.cancel")}
          </button>
        </div>
      </EditorFrame>
    );
  }
  return (
    <CustomOptionsProvider options={product.customOptions} initial={line.choice.custom}>
      <KindEditor line={line} compact={compact} product={product} onClose={onClose} />
    </CustomOptionsProvider>
  );
}

function KindEditor({
  line,
  compact,
  product,
  onClose,
}: {
  line: ViewLine;
  compact: boolean;
  product: LineEditorData;
  onClose: () => void;
}) {
  const options = product.options;
  if (options?.kind === "configurable" && line.kind === "configurable") {
    return (
      <ConfigurableEditor
        line={line}
        compact={compact}
        product={product}
        options={options}
        onClose={onClose}
      />
    );
  }
  if (options?.kind === "bundle" && line.kind === "bundle") {
    return (
      <ChoiceProviders product={product} initial={initialBundleChoice(options, line.choice)}>
        <BundleEditor
          line={line}
          compact={compact}
          product={product}
          options={options}
          onClose={onClose}
        />
      </ChoiceProviders>
    );
  }
  if (options?.kind === "downloadable" && line.kind === "downloadable") {
    const offered = new Set(options.links.map((link) => link.uid));
    const initial: DownloadableChoice = line.choice.links.filter((uid) => offered.has(uid));
    return (
      <ChoiceProviders product={product} initial={initial}>
        <DownloadableEditor
          line={line}
          compact={compact}
          product={product}
          options={options}
          onClose={onClose}
        />
      </ChoiceProviders>
    );
  }
  return (
    <Editor
      line={line}
      compact={compact}
      product={product}
      own={{ kind: "simple", sku: product.sku, custom: { selected: [], entered: [] } }}
      fields={null}
      stock={
        product.stock ? { inStock: product.stock.inStock, onlyLeft: product.stock.onlyLeft } : null
      }
      price={product.prices?.minimum ?? null}
      blocked={null}
      onClose={onClose}
    />
  );
}

/** A bundle's or downloadable product's choice and its products' stock, as the product page has them. */
function ChoiceProviders({
  product,
  initial,
  children,
}: {
  product: LineEditorData;
  initial: unknown;
  children: ReactNode;
}) {
  return (
    <ProductSelectionProvider options={product.options}>
      {product.stock && <PublishStock variants={product.stock.children} />}
      <PurchaseChoiceProvider initial={initial}>{children}</PurchaseChoiceProvider>
    </ProductSelectionProvider>
  );
}

function ConfigurableEditor({
  line,
  compact,
  product,
  options,
  onClose,
}: {
  line: ViewLine;
  compact: boolean;
  product: LineEditorData;
  options: ConfigurableOptions;
  onClose: () => void;
}) {
  const t = useTranslator();
  // The option the shopper chose last: a sold-out choice is named by it ("Size M is sold out in
  // Black"), whatever Magento's order of the options.
  const [lastChosen, setLastChosen] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>(() =>
    initialSelection(options, line.choice),
  );
  const stock = useMemo(
    () =>
      product.stock
        ? new Map(product.stock.variants.map((variant) => [variant.sku, variant as StockState]))
        : null,
    [product.stock],
  );
  const soldOut = useMemo(
    () =>
      stock
        ? new Set(options.variants.map((v) => v.sku).filter((sku) => !stock.get(sku)?.inStock))
        : null,
    [options, stock],
  );
  const variant = selectedVariant(options, selection);
  const variantStock = variant && stock ? (stock.get(variant.sku) ?? SOLD_OUT) : null;
  const selected = variant
    ? options.options.flatMap((option) => {
        const value = option.values.find((v) => v.id === variant.options[option.code]);
        return value ? [value.uid] : [];
      })
    : [];
  const own: LineChoiceInput | null =
    variant && selected.length === options.options.length
      ? { kind: "configurable", sku: product.sku, selected }
      : null;
  const blocked =
    variant && variantStock && !variantStock.inStock
      ? soldOutMessage(options, selection, lastChosen, t)
      : null;
  const price = variant
    ? (product.prices?.variants.find((entry) => entry.sku === variant.sku)?.final ?? null)
    : null;
  return (
    <Editor
      line={line}
      compact={compact}
      product={product}
      own={own}
      fields={
        // On the cart page the options share a row as the board draws them: each grows from its
        // basis (a row of swatches 260 px, a grid of values 280 px) and wraps below when the row
        // is too narrow. The picker's fieldsets sit in its `contents` wrapper, so they are this
        // row's items, in Magento's order of the options.
        <div
          className={
            compact
              ? "contents"
              : "flex flex-wrap items-start gap-x-8 gap-y-4 [&>*>*]:flex-[1_1_260px] [&>*>:has(>.grid)]:flex-[1_1_280px]"
          }
        >
          <OptionPickerView
            options={options}
            selection={selection}
            soldOut={soldOut}
            stock={stock}
            onChoose={(code, id) => {
              setLastChosen(code);
              setSelection((current) => choose(options, current, code, id));
            }}
          />
        </div>
      }
      stock={variantStock}
      price={price}
      blocked={blocked}
      onClose={onClose}
    />
  );
}

/**
 * "Size M is sold out in Black. Choose another size or colour.": the option chosen last (else the
 * last of Magento's) with the values of the others, as the boards say it.
 */
function soldOutMessage(
  options: ConfigurableOptions,
  selection: Selection,
  lastChosen: string | null,
  t: ClientTranslate,
): string {
  const chosen = options.options.flatMap((option) => {
    const value = option.values.find((v) => v.id === selection[option.code]);
    return value ? [{ code: option.code, option: option.label, value: value.label }] : [];
  });
  const last = chosen.find((entry) => entry.code === lastChosen) ?? chosen.at(-1);
  if (!last) return "";
  const others = chosen.filter((entry) => entry !== last);
  const names = [last, ...others.toReversed()].map((entry) => entry.option.toLocaleLowerCase());
  const values = {
    option: last.option,
    value: last.value,
    options: names.join(t("cart.optionsJoin")),
  };
  return others.length > 0
    ? t("cart.choiceSoldOut", { ...values, others: others.map((entry) => entry.value).join(", ") })
    : t("cart.choiceSoldOutAlone", values);
}

function BundleEditor({
  line,
  compact,
  product,
  options,
  onClose,
}: {
  line: ViewLine;
  compact: boolean;
  product: LineEditorData;
  options: BundleOptions;
  onClose: () => void;
}) {
  const { money } = useCart();
  const [choice] = useChoice<BundleChoice>();
  const state = bundleState(options, choice, purchaseStock(product.stock));
  const item = bundleItem(addedProduct(line), options, choice);
  const own: LineChoiceInput | null =
    state.kind === "ready" && item?.input.kind === "bundle"
      ? {
          kind: "bundle",
          sku: product.sku,
          selections: item.input.selections.map(({ uid, quantity }) =>
            quantity === undefined ? { uid } : { uid, quantity },
          ),
        }
      : null;
  return (
    <Editor
      line={line}
      compact={compact}
      product={product}
      own={own}
      fields={
        <BundleOptionsForm
          options={options}
          prices={product.prices?.options ?? null}
          money={money}
        />
      }
      stock={state.kind === "ready" ? state.stock : null}
      price={null}
      blocked={null}
      onClose={onClose}
    />
  );
}

function DownloadableEditor({
  line,
  compact,
  product,
  options,
  onClose,
}: {
  line: ViewLine;
  compact: boolean;
  product: LineEditorData;
  options: DownloadableOptions;
  onClose: () => void;
}) {
  const { money } = useCart();
  const [choice] = useChoice<DownloadableChoice>();
  const state = downloadableState(options, choice, purchaseStock(product.stock));
  const item = downloadableItem(addedProduct(line), options, choice);
  const own: LineChoiceInput | null =
    state.kind === "ready" && item?.input.kind === "downloadable"
      ? { kind: "downloadable", sku: product.sku, links: [...item.input.links] }
      : null;
  return (
    <Editor
      line={line}
      compact={compact}
      product={product}
      own={own}
      fields={
        <DownloadableOptionsForm
          options={options}
          prices={product.prices?.options ?? null}
          money={money}
        />
      }
      stock={state.kind === "ready" ? state.stock : null}
      price={null}
      blocked={null}
      onClose={onClose}
    />
  );
}

/** The line as the buy-item helpers take a product: only its SKU and name are read here. */
function addedProduct(line: ViewLine): AddedProduct {
  return {
    sku: line.sku,
    variantSku: line.variantSku,
    name: line.name,
    urlKey: line.urlKey ?? "",
    image: line.image,
    options: line.options,
  };
}

/** The choice with the product's custom options as the form has them; null while they cannot go. */
function withCustom(own: LineChoiceInput, custom: CustomOptionsInput | null): LineChoiceInput {
  const given = custom ?? NO_CUSTOM;
  const copy = {
    selected: [...given.selected],
    entered: given.entered.map(({ uid, value }) => ({ uid, value })),
  };
  if (own.kind === "simple") return { ...own, custom: copy };
  return copy.selected.length === 0 && copy.entered.length === 0 ? own : { ...own, custom: copy };
}

function Editor({
  line,
  compact,
  product,
  own,
  fields,
  stock,
  price,
  blocked,
  onClose,
}: {
  line: ViewLine;
  compact: boolean;
  product: LineEditorData;
  /** The type's own choice; null while it is not complete. */
  own: LineChoiceInput | null;
  fields: ReactNode;
  stock: StockState | null;
  price: number | null;
  /** Why Save is off although the choice is complete: what is chosen is sold out. */
  blocked: string | null;
  onClose: () => void;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const { store, money } = useCart();
  const custom = useCustomOptions();
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const filled = custom ? customOptionsChoice(custom.options, custom.values, locale) : null;
  // The line's own choice, as the editor first had it: Save waits for another.
  const [initial] = useState(() => (own ? withCustom(own, filled?.input ?? null) : null));
  const current = own ? withCustom(own, filled?.input ?? null) : null;
  const changed =
    current !== null && (initial === null || !sameChoice(current, initial) || !filled);
  const busy = saving || line.pending;
  const save = (button: HTMLElement) => {
    if (!own || busy) return;
    const options = custom ? custom.check(locale) : { input: NO_CUSTOM, labels: [] };
    if (!options) return;
    const choice = withCustom(own, options.input);
    setFailure(null);
    const editor = button.closest('[data-slot="cart-line-editor"]');
    const list = linesOf(button);
    let held = false;
    startSaving(async () => {
      const result = await store.change(
        line.uid,
        async () => {
          try {
            return await changeLine({ line: line.uid, choice });
          } finally {
            // Read before the answer takes the line, and this editor with it, off the page.
            held = editor?.contains(document.activeElement) ?? false;
          }
        },
        (answer) =>
          answer.ok
            ? null
            : answer.reason === "kept"
              ? t("cart.kept")
              : answer.reason === "raised"
                ? t("cart.raised")
                : null,
      );
      if (result === null) {
        flushSync(onClose);
        if (held) focusLine(list, store.get().changed ?? line.uid);
        return;
      }
      const message =
        !result.ok && result.reason === "stale"
          ? t("cart.stale")
          : (result.errors[0] ?? t("cart.unavailable"));
      // Magento's sentence, ended as the boards end it, then ours.
      setFailure(
        t("cart.lineUnchanged", { message: /[.!?]$/.test(message) ? message : `${message}.` }),
      );
    });
  };
  const stateBadge = stock && (
    <StockBadge
      state={!stock.inStock ? "sold-out" : stock.onlyLeft !== null ? "low" : "in-stock"}
      stock={stock}
      locale={locale}
      t={t}
    />
  );
  const priceText = price !== null && (
    <span className={`figure text-[13px] ${compact ? "ml-auto" : ""}`}>
      {t("cart.each", { price: formatMoney(price, money) })}
    </span>
  );
  const saveButton = (
    <button
      type="button"
      className={buttonVariants()}
      disabled={!changed || blocked !== null || own === null}
      // Not `disabled` while it sends: that would take the keyboard's focus away.
      aria-disabled={busy || undefined}
      onClick={(event) => save(event.currentTarget)}
    >
      {busy ? t("cart.saving") : t("cart.saveChanges")}
    </button>
  );
  const spinner = busy && (
    <span role="status" aria-label={t("cart.saving")} className="inline-flex text-muted-foreground">
      <Spinner />
    </span>
  );
  const cancel = (
    <button
      type="button"
      className={buttonVariants({ variant: "ghost" })}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        if (!busy) cancelFrom(event.currentTarget, line.uid, onClose);
      }}
    >
      {t("cart.cancel")}
    </button>
  );
  return (
    <EditorFrame line={line} compact={compact} t={t}>
      {fields}
      {product.customOptions.length > 0 && (
        <CustomOptionsForm prices={product.prices?.options ?? null} money={money} />
      )}
      {compact && (stateBadge || priceText) && (
        <div data-slot="line-editor-stock" className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {stateBadge}
          {priceText}
        </div>
      )}
      {(failure ?? blocked) && <Alert message={(failure ?? blocked) as string} />}
      {compact ? (
        <div data-slot="line-editor-actions" className="flex items-center gap-2">
          {saveButton}
          {spinner}
          {cancel}
        </div>
      ) : (
        <div data-slot="line-editor-row" className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {stateBadge}
          {priceText}
          <span className="ml-auto inline-flex items-center gap-2">
            {spinner}
            {cancel}
            {saveButton}
          </span>
        </div>
      )}
    </EditorFrame>
  );
}

function EditorFrame({
  line,
  compact,
  t,
  children,
}: {
  line: ViewLine;
  compact: boolean;
  t: ClientTranslate;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={t("cart.editLine", { name: line.name })}
      data-slot="cart-line-editor"
      className={
        compact
          ? "col-span-full flex flex-col gap-3.5 rounded-md border bg-background p-3.5"
          : "mt-1 flex flex-col gap-4 rounded-md border bg-card p-4"
      }
    >
      {children}
    </div>
  );
}

function Alert({ message }: { message: string }) {
  return (
    <p role="alert" className="m-0 flex items-start gap-1.5 text-xs font-medium text-destructive">
      <CircleAlertIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}
