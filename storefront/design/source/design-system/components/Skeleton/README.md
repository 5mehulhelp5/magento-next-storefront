# Skeleton

A placeholder with the exact dimensions of the content it replaces, so nothing shifts when a streamed hole resolves.

- **SkeletonText** (`width` in characters, or `index` for repeated items, `lines`): one line of the surrounding type (`1lh`) per line, with a bar `0.6em` tall and round ends centred in it, so it reads as text. In a heading it is the heading's own line, never a block the size of the font. A paragraph's lines are full width but the last.
- **Repeated items** (menu entries, link lists) take the widths 9, 7, 11, 6 and 8 characters in turn (`index`), so a list never reads as identical boxes.
- **SkeletonCount:** the cart count's own pill (20 × 18 at least), `muted`, before the count is known; never "0".
- **Skeleton:** a `muted` box at `radius-sm`, for shapes that are not text. `ProductCardSkeleton` keeps its bars.
- `muted` fill; the pulse (`nl-pulse`) starts after 300 ms and stops under reduced motion.
- Hidden from assistive tech; the waiting region carries `aria-busy` and announces once.
