import { migrate } from "@puckeditor/core/rsc";
import type { Config, Data } from "@puckeditor/core";

import { migrateTo, needsPuckMigration } from "@/blocks/migrations";
import type { StoredTree } from "@/blocks/migrations";
import { BLOCKS } from "@/blocks/registry";
import type { BlockDefinition } from "@/blocks/registry";
import { PAGE_DEFAULT, PLACEMENT_KEYS } from "@/blocks/shared/placement";
import { isRecord } from "@/lib/is-record";
import { logEvent } from "@/lib/platform/log";

// A stored tree made ready for the live renderer (spec 04, section 4.2, steps 1 and 2): parsed,
// migrated by Puck's `migrate()` and then by ours, and validated block by block. Puck's `<Render>`
// adds a `puck` prop and turns slots into components, so props are checked here, on the stored tree,
// and never inside a block's `server.tsx` (section 4.1).

/** A tree every block of which the code knows and whose props passed their schema. */
export type BlockTree = Data;

type Block = { readonly type: string; readonly props: Record<string, unknown> & { id: string } };

type Detail = Parameters<typeof logEvent>[2];

/** Where a tree comes from, for the warnings: `cms_p_<id>`, `cms_b_<id>` or an identifier. */
export type TreeSource = string;

/** A CMS block's tree source: `cms_b_<id>`, else its identifier. */
export function blockSource(block: { readonly id: number | null; readonly identifier: string }) {
  return block.id === null ? block.identifier : `cms_b_${block.id}`;
}

function warn(source: TreeSource, message: string, detail: Detail = {}): void {
  logEvent("warn", "cms.invalid", { source, message, ...detail });
}

/**
 * A slot's or the root's blocks, keeping the valid ones; each dropped one is logged. A slot's blocks
 * (`nested`) take the page's default width and space whatever they store: a block in a column keeps
 * to its column (D-133).
 */
function validBlocks(
  items: readonly unknown[],
  source: TreeSource,
  blocks: Readonly<Record<string, BlockDefinition>>,
  nested = false,
): Block[] {
  const kept: Block[] = [];
  for (const item of items) {
    const block = validBlock(item, source, blocks, nested);
    if (block) kept.push(block);
  }
  return kept;
}

function validBlock(
  item: unknown,
  source: TreeSource,
  blocks: Readonly<Record<string, BlockDefinition>>,
  nested: boolean,
): Block | null {
  if (!isRecord(item) || typeof item.type !== "string" || !isRecord(item.props)) {
    warn(source, "a block without a type or props renders nothing");
    return null;
  }
  const { type, props } = item;
  const id = typeof props.id === "string" ? props.id : null;
  const definition = Object.hasOwn(blocks, type) ? blocks[type] : undefined;
  if (!definition) {
    warn(source, "an unknown block type renders nothing", { block: id, type });
    return null;
  }
  const slots = definition.slots ?? [];
  const own: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(props)) if (!slots.includes(name)) own[name] = value;
  const parsed = definition.schema.safeParse(own);
  if (!parsed.success || !isRecord(parsed.data) || typeof parsed.data.id !== "string") {
    warn(source, "a block whose props do not match its schema renders nothing", {
      block: id,
      type,
      issues: parsed.success
        ? []
        : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    });
    return null;
  }
  const valid: Record<string, unknown> & { id: string } = { ...parsed.data, id: parsed.data.id };
  if (nested) for (const key of PLACEMENT_KEYS) if (key in valid) valid[key] = PAGE_DEFAULT;
  for (const slot of slots) {
    const value = props[slot];
    valid[slot] = Array.isArray(value) ? validBlocks(value, source, blocks, true) : [];
  }
  return { type, props: valid };
}

/**
 * A stored tree parsed and migrated (Puck's `migrate()` where it needs it, then ours), not yet
 * validated; or why it could not be.
 */
export function migratedTree(
  json: string,
  schemaVersion: number,
  config: Config,
):
  | { readonly ok: true; readonly tree: StoredTree }
  | { readonly ok: false; readonly why: string; readonly detail?: Detail } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, why: "the stored tree is not JSON" };
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.content)) {
    return { ok: false, why: "the stored tree has no content list" };
  }
  try {
    const stored = parsed as unknown as StoredTree;
    const puck = needsPuckMigration(parsed)
      ? (migrate(parsed as unknown as Data, config) as unknown as StoredTree)
      : stored;
    return { ok: true, tree: migrateTo(puck, schemaVersion) };
  } catch (error) {
    return {
      ok: false,
      why: "the stored tree could not be migrated",
      detail: { schemaVersion, error: String(error) },
    };
  }
}

/**
 * The stored tree as `<Render>` may take it, or null when it is not a tree at all (logged). Every
 * unknown or invalid block is left out with a warning naming the source and the block's ID; the
 * root's props and Puck's legacy `zones` are not used by our blocks and are dropped.
 */
export function readTree(
  json: string,
  schemaVersion: number,
  source: TreeSource,
  {
    config,
    blocks = BLOCKS,
  }: { config: Config; blocks?: Readonly<Record<string, BlockDefinition>> },
): BlockTree | null {
  const migrated = migratedTree(json, schemaVersion, config);
  if (!migrated.ok) {
    warn(source, migrated.why, migrated.detail);
    return null;
  }
  return { root: { props: {} }, content: validBlocks(migrated.tree.content, source, blocks) };
}
