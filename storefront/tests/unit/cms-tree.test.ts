import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { serverConfig } from "@/blocks/config.server";
import { migrateTo, needsPuckMigration, SCHEMA_VERSION } from "@/blocks/migrations";
import type { StoredTree } from "@/blocks/migrations";
import { BLOCKS } from "@/blocks/registry";
import type { BlockDefinition } from "@/blocks/registry";
import { readTree } from "@/lib/cms/tree";

// The live renderer's preparation of a stored tree (spec 04, section 4.2, steps 1 and 2): parse,
// Puck's migrate() and ours, then each block's props against its Zod schema, slots included.

const config = serverConfig;
const warn = vi.spyOn(console, "warn");

beforeEach(() => warn.mockImplementation(() => undefined));
afterEach(() => warn.mockReset());

/** The fields of the nth warning, one JSON line each (lib/platform/log.ts). */
const warning = (n: number) =>
  JSON.parse(String(warn.mock.calls[n]?.[0])) as Record<string, unknown>;

function json(content: unknown[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ root: { props: { title: "ignored" } }, content, ...extra });
}

// A Hero with every prop P3-6, #227, #330 and #331 gave it (a P3-5 Hero gets the defaults:
// cms-blocks.test.tsx; a tree saved before #330 gets the page's default placement:
// cms-placement.test.tsx; one saved before #331 the look before it: cms-options.test.tsx).
const NO_ACTION = { label: "", link: null };
const hero = (id: string, title: unknown = "Hello") => ({
  type: "Hero",
  props: {
    id,
    eyebrow: "",
    title,
    subtitle: "",
    image: null,
    primary: { ...NO_ACTION, style: "primary" },
    secondary: { ...NO_ACTION, style: "secondary" },
    video: null,
    layout: "split",
    phoneImage: null,
    headingLevel: "h2",
    headingAlign: "start",
    width: "auto",
    spaceAbove: "auto",
    spaceBelow: "auto",
  },
});

describe("readTree", () => {
  it("keeps valid blocks with their stored props and empties the root", () => {
    const tree = readTree(json([hero("a"), hero("b", "World")]), 1, "cms_p_1", { config });
    expect(tree).toEqual({
      root: { props: {} },
      content: [hero("a"), hero("b", "World")],
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it("drops an unknown block type and logs the source and block", () => {
    const tree = readTree(json([{ type: "Gone", props: { id: "g" } }, hero("a")]), 1, "cms_p_1", {
      config,
    });
    expect(tree?.content).toEqual([hero("a")]);
    expect(warning(0)).toEqual({
      event: "cms.invalid",
      message: "an unknown block type renders nothing",
      source: "cms_p_1",
      block: "g",
      type: "Gone",
    });
  });

  it("drops a block whose props fail its schema, extra props included", () => {
    const extra = { type: "Hero", props: { id: "x", title: "T", subtitle: "", price: 10 } };
    const tree = readTree(json([hero("n", 42), extra, hero("ok")]), 1, "cms_b_3", { config });
    expect(tree?.content).toEqual([hero("ok")]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warning(0)).toMatchObject({ source: "cms_b_3", block: "n", type: "Hero" });
  });

  it("drops a type named like an object's own key", () => {
    const tree = readTree(json([{ type: "toString", props: { id: "t" } }]), 1, "cms_p_1", {
      config,
    });
    expect(tree?.content).toEqual([]);
  });

  it("runs Puck's migrate() for a root without props and for DropZone zones", () => {
    const legacy = JSON.stringify({ root: { title: "Old" }, content: [hero("a")] });
    expect(readTree(legacy, 1, "cms_p_1", { config })?.content).toEqual([hero("a")]);
    expect(needsPuckMigration({ root: { title: "Old" } })).toBe(true);
    expect(needsPuckMigration({ root: { props: {} }, zones: { "a:left": [] } })).toBe(true);
    expect(needsPuckMigration({ root: { props: {} }, zones: {} })).toBe(false);
    expect(needsPuckMigration({ root: {} })).toBe(false);
  });

  // Magento's publish refuses a block without a type or an ID (TreeValidator), so this is a damaged
  // row: Puck's migrate() cannot read it, and the whole tree renders nothing.
  it("answers null for a tree Puck's migrate() cannot read", () => {
    const damaged = JSON.stringify({ root: {}, content: [{ type: "Hero" }], zones: { "x:y": [] } });
    expect(readTree(damaged, 1, "cms_p_1", { config })).toBeNull();
    expect(warning(0)).toMatchObject({ message: "the stored tree could not be migrated" });
  });

  it("answers null for text that is not a tree", () => {
    expect(readTree("not json", 1, "cms_p_1", { config })).toBeNull();
    expect(readTree('{"root":{}}', 1, "cms_p_1", { config })).toBeNull();
    expect(readTree("[]", 1, "cms_p_1", { config })).toBeNull();
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it("validates the blocks inside a slot block's slots", () => {
    const blocks: Record<string, BlockDefinition> = {
      Hero: BLOCKS.Hero,
      Columns: { schema: z.strictObject({ id: z.string() }), slots: ["left", "right"] },
    };
    const columns = {
      type: "Columns",
      props: { id: "c", left: [hero("l"), hero("bad", 1)], right: "not a list" },
    };
    const tree = readTree(json([columns]), 1, "cms_p_1", { config, blocks });
    expect(tree?.content).toEqual([
      { type: "Columns", props: { id: "c", left: [hero("l")], right: [] } },
    ]);
  });
});

describe("migrateTo", () => {
  const tree: StoredTree = { root: { props: {} }, content: [] };

  it("leaves a tree of the current version, or a newer one, as it is", () => {
    expect(SCHEMA_VERSION).toBe(1);
    expect(migrateTo(tree, 1)).toBe(tree);
    expect(migrateTo(tree, 7)).toBe(tree);
  });

  it("runs each step from the stored version up to the target", () => {
    const step = (n: number) => (t: StoredTree) => ({ ...t, content: [...t.content, n] });
    const migrations = { 1: step(1), 2: step(2), 3: step(3) };
    expect(migrateTo(tree, 2, { to: 4, migrations }).content).toEqual([2, 3]);
    expect(() => migrateTo(tree, 1, { to: 3, migrations: { 1: step(1) } })).toThrow(
      "No migration from schema version 2",
    );
  });
});
