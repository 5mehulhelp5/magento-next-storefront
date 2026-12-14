"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { PickerPage } from "@/lib/cms/types";
import { MAX_SEARCH_LENGTH } from "@/lib/cms/limits";
import { createTranslator } from "@/lib/i18n/translate";
import { en } from "@/messages/en";

import type { ApiResult } from "./editor-api";

// A picker's search (spec 04, section 4.5): debounced search through the editor's own route
// handlers, a page at a time. With `multiple`, results are ticked and added together, in the order
// ticked; otherwise a click picks one and closes the dialog.

const t = createTranslator(en);
const DEBOUNCE_MS = 300;

export type SearchRow = {
  readonly key: string;
  readonly title: string;
  readonly detail: string;
  readonly imageUrl?: string | null;
};

type State<T> =
  | { readonly kind: "idle" }
  | { readonly kind: "loading"; readonly items: readonly T[] }
  | {
      readonly kind: "done";
      readonly items: readonly T[];
      readonly page: number;
      readonly totalPages: number;
    }
  | { readonly kind: "error"; readonly message: string };

export function SearchDialog<T>({
  open,
  onOpenChange,
  title,
  placeholder,
  minLength = 2,
  search,
  row,
  picked,
  multiple,
  remaining,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  placeholder: string;
  /** The shortest text searched: 3 for products, Magento's search minimum (D-066). */
  minLength?: number;
  search: (query: string, page: number, signal: AbortSignal) => Promise<ApiResult<PickerPage<T>>>;
  row: (item: T) => SearchRow;
  /** Keys already in the field, shown but not selectable again. */
  picked: ReadonlySet<string>;
  multiple: boolean;
  /** How many more the field holds. */
  remaining: number;
  onPick: (items: T[]) => void;
}) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [current, setState] = useState<State<T>>({ kind: "idle" });
  const [selected, setSelected] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const text = query.trim();
    controller.current?.abort();
    if (text.length < minLength) return;
    const abort = new AbortController();
    controller.current = abort;
    const timer = setTimeout(
      async () => {
        setState((previous) => ({
          kind: "loading",
          items: page > 1 && previous.kind === "done" ? previous.items : [],
        }));
        try {
          const result = await search(text, page, abort.signal);
          if (abort.signal.aborted) return;
          if (!result.ok) {
            setState({
              kind: "error",
              message:
                result.error === "expired" ? en.editor.fields.ended : en.editor.fields.failed,
            });
            return;
          }
          setState((previous) => ({
            kind: "done",
            items:
              page > 1 && previous.kind === "loading"
                ? [...previous.items, ...result.items]
                : result.items,
            page: result.page,
            totalPages: result.totalPages,
          }));
        } catch {
          // Aborted by a newer search.
        }
      },
      page > 1 ? 0 : DEBOUNCE_MS,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [open, query, page, search, minLength]);

  function close() {
    setQuery("");
    setSelected([]);
    setPage(1);
    setState({ kind: "idle" });
    onOpenChange(false);
  }

  // Under the minimum nothing is searched, and an earlier answer is not shown.
  const state = query.trim().length < minLength ? ({ kind: "idle" } as const) : current;
  const selectedKeys = new Set(selected.map((item) => row(item).key));
  const items = state.kind === "done" || state.kind === "loading" ? state.items : [];

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent
        closeLabel={en.editor.fields.close}
        className="sm:max-w-lg"
        data-slot="picker-dialog"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("editor.fields.searchHint", { min: minLength })}</DialogDescription>
        </DialogHeader>
        <label htmlFor={inputId} className="sr-only">
          {placeholder}
        </label>
        <Input
          id={inputId}
          size="sm"
          type="search"
          autoComplete="off"
          maxLength={MAX_SEARCH_LENGTH}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        <div aria-live="polite" className="text-xs text-muted-foreground">
          {state.kind === "loading" ? en.editor.fields.searching : null}
          {state.kind === "done" && items.length === 0 ? en.editor.fields.noResults : null}
          {state.kind === "error" ? (
            <span role="alert" className="text-destructive">
              {state.message}
            </span>
          ) : null}
          {multiple && remaining <= selected.length
            ? t("editor.fields.full", { max: picked.size + remaining })
            : null}
        </div>
        <ul data-slot="picker-results" className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {items.map((item) => {
            const view = row(item);
            const already = picked.has(view.key);
            const isSelected = selectedKeys.has(view.key);
            const full = !isSelected && selected.length >= remaining;
            return (
              <li key={view.key}>
                <button
                  // primitive-exception: a result row of the editor's picker list (image, name, SKU), not a button's look
                  // The ring is drawn 2 px inside the row: the list scrolls, so it clips anything outside (#568).
                  type="button"
                  data-result={view.key}
                  aria-pressed={multiple ? isSelected : undefined}
                  disabled={already || (multiple && full)}
                  onClick={() => {
                    if (!multiple) {
                      onPick([item]);
                      close();
                    } else {
                      setSelected((current) =>
                        isSelected
                          ? current.filter((other) => row(other).key !== view.key)
                          : [...current, item],
                      );
                    }
                  }}
                  className="flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:focus-ring focus-visible:-outline-offset-2 disabled:opacity-50 aria-pressed:border-foreground aria-pressed:bg-muted"
                >
                  {view.imageUrl ? (
                    // oxlint-disable-next-line nextjs/no-img-element -- an editor-only thumbnail of Magento's own URL
                    <img
                      src={view.imageUrl}
                      alt=""
                      width={32}
                      height={32}
                      className="size-8 rounded object-cover"
                    />
                  ) : null}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm">{view.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {already ? en.editor.fields.pickedAlready : view.detail}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {state.kind === "done" && state.page < state.totalPages ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setPage(state.page + 1)}>
            {en.editor.fields.loadMore}
          </Button>
        ) : null}
        {multiple ? (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {en.editor.fields.cancel}
            </Button>
            <Button
              type="button"
              disabled={selected.length === 0}
              onClick={() => {
                onPick(selected);
                close();
              }}
            >
              {t("editor.fields.addSelected", { count: selected.length })}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
