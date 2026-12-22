/**
 * Where the keyboard's focus goes when what held it leaves with a cart line (#82), looked up in the
 * list the line was in, since a changed line comes back as another line.
 */

const LINES = '[data-slot="cart-lines"]';

export function linesOf(element: Element | null): HTMLElement | null {
  return element?.closest<HTMLElement>(LINES) ?? null;
}

/** The Edit button of the line `uid`; the list itself when that line has none (merged, or gone). */
export function focusLine(list: HTMLElement | null, uid: string) {
  const line = list?.querySelector(`[data-line="${CSS.escape(uid)}"]`);
  const edit = line?.querySelector<HTMLElement>('[data-slot="cart-line-edit"]');
  if (edit) edit.focus();
  else list?.focus({ preventScroll: true });
}
