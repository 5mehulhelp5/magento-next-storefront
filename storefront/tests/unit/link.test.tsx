import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { isSitePath, Link } from "@/components/ui/link";

// The Link wrapper decides between next/link and a plain anchor (#346): callers pass any href.
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch, ...props }: Record<string, unknown>) => (
    <a data-next-link={String(prefetch)} {...props} />
  ),
}));

describe("Link", () => {
  it("prefetches a site path through next/link", () => {
    expect(renderToStaticMarkup(<Link href="/women">Women</Link>)).toBe(
      '<a data-next-link="auto" href="/women">Women</a>',
    );
  });

  it("prefetches a link into the account area only on hover (D-121)", () => {
    // next/link's prefetch={false}: nothing until the link is hovered, focused or touched.
    for (const href of [
      "/account",
      "/account/orders",
      "/sign-in?next=%2Fcart",
      "/register",
      "/customer/account/createPassword",
    ]) {
      expect(renderToStaticMarkup(<Link href={href}>Account</Link>)).toContain(
        'data-next-link="false"',
      );
    }
    for (const href of ["/accounting", "/sign-in-help", "/women"]) {
      expect(renderToStaticMarkup(<Link href={href}>Other</Link>)).toContain(
        'data-next-link="auto"',
      );
    }
    // An explicit choice other than the default stays the caller's.
    expect(
      renderToStaticMarkup(
        <Link href="/account" prefetch="full">
          Account
        </Link>,
      ),
    ).toContain('data-next-link="true"');
  });

  it("renders anything else as a plain anchor, without next/link's props", () => {
    for (const href of [
      "https://example.com/",
      "mailto:a@example.com",
      "tel:+15550100",
      "//example.com/",
    ]) {
      expect(
        renderToStaticMarkup(
          <Link href={href} as="/x" prefetch="hover" scroll={false} replace className="x">
            Out
          </Link>,
        ),
      ).toBe(`<a href="${href}" class="x">Out</a>`);
    }
    for (const href of ["/a", "?page=2", "#x", "women/dresses", "./a"])
      expect(isSitePath(href)).toBe(true);
    for (const href of ["//a", "https://a", "HTTP://a", "mailto:a", "tel:1", "javascript:x"]) {
      expect(isSitePath(href)).toBe(false);
    }
  });
});
