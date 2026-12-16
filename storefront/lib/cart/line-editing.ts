import type { CartLine } from "./types";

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
