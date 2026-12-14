/**
 * The active filters' row kept free while the chips are read (#577, D-188): one row of chips' height,
 * drawing nothing, so the chips arrive without moving what is below. The owner chose to reserve the
 * row's space on filtered pages only; a row of chips that wraps on a phone still grows below it. A
 * file of its own, so `FiltersSpace`, a client component, imports none of the chips' code.
 */
export function ActiveFiltersSpace() {
  return <div aria-hidden="true" data-slot="active-filters-space" className="h-8" />;
}
