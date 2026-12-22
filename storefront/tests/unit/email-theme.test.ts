import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// The customer e-mails' Magento theme (P6-16, D-214) writes the design tokens' light values as hex,
// because mail clients read neither CSS variables nor oklch(). Every colour in it is one of them.

const theme = new URL("../../../magento/app/design/frontend/Shubo/north-loom/", import.meta.url);
const tokens = JSON.parse(
  readFileSync(new URL("../../design/source/design-system/tokens.json", import.meta.url), "utf8"),
) as { color: { tokens: { name: string; value: { light: string } }[] } };

function hex(oklch: string): string {
  const [l = 0, c = 0, h = 0] = (oklch.match(/[\d.]+/g) ?? []).map(Number);
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const [long, medium, short] = [
    (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    (l - 0.0894841775 * a - 1.291485548 * b) ** 3,
  ] as const;
  const channels = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ].map((value) => {
    const linear = Math.min(1, Math.max(0, value));
    const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

const files = readdirSync(theme, { recursive: true, encoding: "utf8" }).filter((file) =>
  /\.(html|phtml)$/.test(file),
);

describe("the customer e-mails' theme", () => {
  const colours = new Map(
    tokens.color.tokens
      .filter(({ value }) => !value.light.includes("/"))
      .map(({ name, value }) => [hex(value.light), name]),
  );

  it("has the header, the footer and the templates", () => {
    expect(files).toContain("Magento_Email/email/header.html");
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(files)("%s uses only the design tokens' light colours", (file) => {
    const used = readFileSync(new URL(file, theme), "utf8").match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    expect(used.filter((colour) => !colours.has(colour))).toEqual([]);
  });
});
