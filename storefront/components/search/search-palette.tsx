"use client";

import { ChevronRightIcon, SearchIcon, XIcon } from "lucide-react";
import { Image } from "@/components/ui/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent, MouseEvent } from "react";

import { cn } from "cn";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import { Spinner } from "@/components/ui/spinner";
import { loadSuggestions } from "@/lib/search/browser";
import {
  isSearchable,
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
  normaliseQuery,
  SEARCH_PATH,
  searchUrl,
  SUGGEST_DEBOUNCE_MS,
  suggestQuery,
} from "@/lib/search/request";
import type { CatalogImage } from "@/lib/catalog/types";
import type { ClientTranslate } from "@/lib/i18n/translate";
import type { Suggestions } from "@/lib/search/types";

// The command palette (spec 03, section 5): ⌘K / Ctrl K, or the header's search button, opens the
// search in a dialog with suggestions from /api/search/suggest and an exact-SKU match first. The
// button is a link to the search page, so it works without the app's bundle.

type Option = {
  readonly key: string;
  readonly group: "sku" | "products" | "categories" | "all";
  readonly href: string;
  readonly label: string;
  readonly detail?: string;
  /** A code shown in the data face beside the label: a product's SKU. */
  readonly code?: string;
  /** A product's thumbnail (null: it has none). */
  readonly image?: CatalogImage | null;
};

/** Whether the visitor's keyboard has ⌘: Apple platforms, where the shortcut is ⌘ K, not Ctrl K. */
function isApplePlatform(): boolean {
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

const noSubscription = () => () => {};

/**
 * The shortcut's key cap: ⌘K on Apple platforms, Ctrl K elsewhere, read once the page hydrates;
 * `null` in the server HTML and before hydration (the server snapshot keeps hydration matching
 * the HTML), when the platform is not known.
 */
function useShortcutLabel(t: ClientTranslate): string | null {
  const apple = useSyncExternalStore<boolean | null>(noSubscription, isApplePlatform, () => null);
  if (apple === null) return null;
  return t(apple ? "search.shortcutKey" : "search.shortcutKeyOther");
}

function isShortcut(event: globalThis.KeyboardEvent): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return false;
  const key = event.key.toLowerCase();
  // On a non-Latin layout (Georgian, Russian) `key` is that layout's letter; `code` is the K key.
  return key === "k" || (!/^[a-z]$/.test(key) && event.code === "KeyK");
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** The header's search button and the palette it opens. */
export function SearchPalette() {
  const t = useTranslator();
  const shortcut = useShortcutLabel(t);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (!isShortcut(event)) return;
      event.preventDefault();
      setOpen((wasOpen) => !wasOpen);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <Link
        href={SEARCH_PATH}
        data-slot="search-link"
        aria-keyshortcuts="Control+K Meta+K"
        title={t("search.shortcut")}
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          // From lg the header has room for the box the canvas draws: an outlined field with the
          // word and the shortcut, which still opens the palette.
          "lg:w-60 lg:justify-start lg:border-input lg:bg-background lg:px-3.5 lg:py-1.5 lg:font-normal lg:text-muted-foreground",
        )}
        onClick={(event) => {
          if (!isPlainClick(event)) return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        <SearchIcon aria-hidden="true" className="size-5 lg:size-4" />
        <span className="sr-only lg:not-sr-only lg:flex-1 lg:text-left">{t("search.open")}</span>
        {/* Hidden until hydration shows the visitor's own label: the server HTML can only guess
            ⌘K, and swapping it for the wider Ctrl K once it was painted moved the cap by 28 px, a
            layout shift on every page outside Apple platforms. A box that was not visible before
            is not a shift when it appears. */}
        <kbd
          aria-hidden="true"
          className={cn(
            "hidden rounded-sm border px-1 figure text-xs leading-4 lg:inline",
            shortcut === null && "invisible",
          )}
        >
          {shortcut ?? t("search.shortcutKey")}
        </kbd>
      </Link>
      <Dialog open={open} onOpenChange={setOpen}>
        {/* As the canvas draws it (Search.dc.html): 64 px from the top, 640 px wide with 16 px
            beside it on phones, the field's row, the suggestions and the keyboard hints. */}
        <DialogContent
          data-slot="search-palette"
          aria-label={t("search.title")}
          className="top-16 flex max-h-[calc(100dvh-8rem)] w-[calc(100%-2rem)] max-w-160 translate-y-0 flex-col gap-0 overflow-hidden rounded-lg p-0 shadow-lg ring-0 transition-opacity sm:max-w-160 data-ending-style:scale-100 data-starting-style:scale-100"
        >
          <PaletteSearch close={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Whether the palette's field got focus from the keyboard (the shortcut, Enter on the header's
 * box, Tab) rather than the pointer. Opened by the pointer, the field is drawn as the canvas draws
 * it, borderless with no outline (the caret shows where typing goes); from the keyboard it has the
 * ink focus ring like every control (WCAG 2.4.7). Decided when the field takes focus, so typing
 * after a click does not ring it.
 */
function useKeyboardFocus() {
  const keyboard = useRef(false);
  useEffect(() => {
    const onKeyDown = () => {
      keyboard.current = true;
    };
    const onPointerDown = () => {
      keyboard.current = false;
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);
  return keyboard;
}

/** A product's 32 × 40 thumbnail, or an empty box of that size when it has no image. */
function Thumbnail({ image }: { image: CatalogImage | null }) {
  if (!image) {
    return (
      <span
        // placeholder-exception: the image slot of a product with no image, at the thumbnail's fixed size
        aria-hidden="true"
        className="h-10 w-8 shrink-0 bg-muted"
      />
    );
  }
  return (
    <Image
      src={image.url}
      alt=""
      width={32}
      height={40}
      sizes="32px"
      className="h-10 w-8 shrink-0 bg-muted object-cover"
    />
  );
}

/** The palette's input and suggestions; mounted while the dialog is open, so each opening starts empty. */
function PaletteSearch({ close }: { close: () => void }) {
  const t = useTranslator();
  const router = useRouter();
  const listId = useId();
  const fieldId = useId();
  const keyboard = useKeyboardFocus();
  const [ringed, setRinged] = useState(false);
  const [typed, setTyped] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  // The active option belongs to the answer it was chosen in: a newer answer starts at its first.
  const [active, setActive] = useState({ answer: "", index: 0 });

  const query = suggestQuery(typed);
  const searchable = isSearchable(query);
  const current = searchable && suggestions?.query === query ? suggestions : null;
  const pending = searchable && current === null;

  useEffect(() => {
    if (!searchable) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadSuggestions(query, controller.signal).then(setSuggestions, () => {
        if (!controller.signal.aborted)
          setSuggestions({ query, skuMatch: null, products: [], categories: [] });
      });
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchable]);

  // While a newer query loads, the last answer stays in view.
  const shown = searchable ? (current ?? suggestions) : null;
  const options: Option[] = shown
    ? [
        ...(shown.skuMatch
          ? [
              {
                key: `sku-${shown.skuMatch.uid}`,
                group: "sku" as const,
                href: shown.skuMatch.path,
                label: shown.skuMatch.name,
                detail: t("search.skuMatch", { sku: shown.skuMatch.sku }),
                image: shown.skuMatch.image,
              },
            ]
          : []),
        ...shown.products.map((product) => ({
          key: `product-${product.uid}`,
          group: "products" as const,
          href: product.path,
          label: product.name,
          code: product.sku,
          image: product.image,
        })),
        ...shown.categories.map((category) => ({
          key: `category-${category.uid}`,
          group: "categories" as const,
          href: category.path,
          label: category.name,
          detail: category.parent ?? undefined,
        })),
      ]
    : [];
  if (searchable) {
    options.push({
      key: "all",
      group: "all",
      href: searchUrl(typed),
      label: t("search.seeAll", { query: normaliseQuery(typed) }),
    });
  }
  // While a newer query loads, the options shown are the last answer's: only "see all" is current.
  const activeIndex = pending
    ? options.length - 1
    : active.answer === (shown?.query ?? "")
      ? Math.min(active.index, Math.max(options.length - 1, 0))
      : 0;
  const choose = (index: number) => setActive({ answer: shown?.query ?? "", index });
  const optionId = (index: number) => `${listId}-${index}`;

  function go(option: Option | undefined) {
    if (!option) return;
    close();
    router.push(option.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // The Enter that confirms an input method's candidate is not a search.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (options.length === 0) return;
      event.preventDefault();
      if (pending) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      choose((activeIndex + step + options.length) % options.length);
    } else if (event.key === "Enter") {
      if (!searchable) return;
      event.preventDefault();
      go(options[activeIndex]);
    }
  }

  const groups: { group: Option["group"]; label: string | null }[] = [
    { group: "sku", label: null },
    { group: "products", label: t("search.products") },
    { group: "categories", label: t("search.categories") },
    { group: "all", label: null },
  ];
  const noMatches =
    shown !== null &&
    !pending &&
    shown.skuMatch === null &&
    shown.products.length === 0 &&
    shown.categories.length === 0;
  let groupsBefore = 0;

  return (
    <>
      <div
        data-slot="search-palette-field"
        className="flex items-center gap-2.5 border-b px-3.5 py-3"
      >
        <SearchIcon aria-hidden="true" className="size-5 shrink-0" />
        <label htmlFor={fieldId} className="sr-only">
          {t("search.label")}
        </label>
        <Input
          id={fieldId}
          type="search"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={options.length > 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={MAX_QUERY_LENGTH}
          placeholder={t("search.label")}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setRinged(keyboard.current)}
          onBlur={() => setRinged(false)}
          data-ringed={ringed || undefined}
          // The shared field primitive (its code stays in the header's shared chunk; a plain input
          // left a copy of it in every route chunk that uses it, DS-9), drawn borderless.
          variant="bare"
          className="flex-1 not-data-ringed:focus-visible:outline-none"
        />
        {pending && <Spinner label={t("search.loading")} className="shrink-0" />}
        <kbd
          aria-hidden="true"
          className="hidden rounded-sm border px-1 figure text-xs/5 md:inline"
        >
          {t("search.escapeKey")}
        </kbd>
        <DialogClose className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
          <XIcon aria-hidden="true" className="size-4" />
          <span className="sr-only">{t("search.close")}</span>
        </DialogClose>
      </div>
      {!searchable && (
        <p className="px-3.5 py-3 text-muted-foreground">
          {t("search.prompt", { min: MIN_QUERY_LENGTH })}
        </p>
      )}
      {noMatches && (
        <p className="px-3.5 pt-3 pb-1 text-muted-foreground">
          {t("search.noSuggestions", { query: normaliseQuery(typed) })}
        </p>
      )}
      <div
        id={listId}
        role="listbox"
        aria-label={t("search.suggestions")}
        className={cn(
          "flex min-h-0 flex-col overflow-y-auto overscroll-contain",
          options.length > 0 && "py-1.5",
          pending && "opacity-60",
        )}
      >
        {groups.map(({ group, label }) => {
          const members = options.flatMap((option, index) =>
            option.group === group ? [{ option, index }] : [],
          );
          if (members.length === 0) return null;
          const labelId = `${listId}-${group}`;
          // A group after another is set off by a hairline, on its label or its option.
          const ruled = groupsBefore++ > 0;
          return (
            <div
              key={group}
              role="group"
              aria-labelledby={label ? labelId : undefined}
              className="flex flex-col"
            >
              {label && (
                // Presentational: the group takes its name from it; a listbox holds only options.
                <p
                  id={labelId}
                  role="presentation"
                  className={cn(
                    "px-3.5 pt-1.5 pb-1.5 text-xs font-medium text-muted-foreground",
                    ruled && "border-t pt-2.5",
                  )}
                >
                  {label}
                </p>
              )}
              {members.map(({ option, index }) => (
                <Link
                  key={option.key}
                  id={optionId(index)}
                  href={option.href}
                  role="option"
                  aria-selected={index === activeIndex}
                  tabIndex={-1}
                  onMouseMove={() => choose(index)}
                  onClick={(event) => {
                    if (isPlainClick(event)) close();
                  }}
                  data-slot="search-palette-option"
                  className={cn(
                    "flex min-w-0 items-center gap-2.5 px-3.5 py-2 aria-selected:bg-accent",
                    option.group === "all" && cn("py-2.5 font-medium", ruled && "mt-1 border-t"),
                    ruled && !label && option.group !== "all" && "border-t",
                  )}
                >
                  {option.group === "categories" && (
                    <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
                  )}
                  {option.group === "all" && (
                    <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
                  )}
                  {(option.group === "products" || option.group === "sku") && (
                    <Thumbnail image={option.image ?? null} />
                  )}
                  <span
                    className={cn("min-w-0 wrap-label", option.group !== "categories" && "flex-1")}
                  >
                    {option.label}
                  </span>
                  {option.detail && (
                    <span className="min-w-0 text-xs/5 text-muted-foreground wrap-label">
                      {option.detail}
                    </span>
                  )}
                  {option.code && (
                    <span className="shrink-0 figure text-xs/5 text-muted-foreground">
                      {option.code}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      <div
        data-slot="search-palette-hints"
        className="hidden gap-4 border-t px-3.5 py-2 text-xs text-muted-foreground md:flex"
      >
        <span>
          <span className="figure">{t("search.moveKeys")}</span> {t("search.moveHint")}
        </span>
        <span>
          <span className="figure">{t("search.openKey")}</span> {t("search.openHint")}
        </span>
        <span>{t("search.skuFirst")}</span>
      </div>
    </>
  );
}
