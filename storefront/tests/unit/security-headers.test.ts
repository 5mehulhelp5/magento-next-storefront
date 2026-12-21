import { describe, expect, it } from "vitest";

import { embedUrl } from "@/blocks/Video/schema";
import { checkoutCspHosts } from "@/lib/checkout/adapters";
import type { CheckoutCspDirective } from "@/lib/checkout/payment/types";
import { contentSecurityPolicy, contentSecurityPolicyHeaders } from "@/lib/config/security-headers";

// Spec 10, section 4, item 5 (D-201, D-212).
const MEDIA = "https://media.shop.example";

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((directive) => {
      const [name = "", ...sources] = directive.split(" ");
      return [name, sources];
    }),
  );
}

const shop = directives(contentSecurityPolicy({ mediaOrigin: MEDIA, development: false }));

describe("the Content Security Policy", () => {
  it("is exactly the settled policy, with the media host from the configuration", () => {
    expect(Object.fromEntries(shop)).toEqual({
      "default-src": ["'self'"],
      "script-src": ["'self'", "'unsafe-inline'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "data:", MEDIA],
      "media-src": [MEDIA],
      "font-src": ["'self'"],
      "connect-src": ["'self'"],
      "frame-src": ["'self'", "https://www.youtube-nocookie.com", "https://player.vimeo.com"],
      "object-src": ["'none'"],
      "base-uri": ["'self'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'self'"],
    });
  });

  it("allows eval in next dev only", () => {
    const dev = directives(contentSecurityPolicy({ mediaOrigin: MEDIA, development: true }));
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(shop.get("script-src")).not.toContain("'unsafe-eval'");
  });

  it("allows the Video block's players", () => {
    for (const provider of ["youtube", "vimeo"] as const) {
      expect(shop.get("frame-src")).toContain(new URL(embedUrl(provider, "abc")).origin);
    }
  });

  it("adds an adapter's hosts to their own directives only", () => {
    const policy = directives(
      contentSecurityPolicy({
        mediaOrigin: MEDIA,
        development: false,
        adapterHosts: (directive) => [`https://${directive}.psp.example`],
      }),
    );
    const adapterDirectives = ["script-src", "frame-src", "connect-src", "img-src"];
    for (const [name, sources] of policy) {
      const added = sources.filter((source) => !shop.get(name)?.includes(source));
      expect(added, name).toEqual(
        adapterDirectives.includes(name) ? [`https://${name}.psp.example`] : [],
      );
    }
  });

  it("is report-only on every route, /checkout's entry after the shop's so that it wins", () => {
    const entries = contentSecurityPolicyHeaders({ mediaOrigin: MEDIA, development: false });
    expect(entries.map((entry) => entry.source)).toEqual([
      "/:path((?!_next/static/).*)",
      "/checkout{/}?",
    ]);
    expect(entries.flatMap((entry) => entry.headers.map((header) => header.key))).toEqual([
      "Content-Security-Policy-Report-Only",
      "Content-Security-Policy-Report-Only",
    ]);
  });
});

// A document keeps the policy it was loaded with, and the cart's links to /checkout are client
// navigations: a provider's hosts would be missing after one. The adapter that declares the first
// host makes the way into /checkout a full page load, in the same change, and then removes this test
// (spec 06, section 5.3; D-212).
it("no registered adapter declares a host while /checkout can be entered by a client navigation", () => {
  const names: CheckoutCspDirective[] = ["script-src", "frame-src", "connect-src", "img-src"];
  expect(names.flatMap((directive) => checkoutCspHosts(directive))).toEqual([]);
});
