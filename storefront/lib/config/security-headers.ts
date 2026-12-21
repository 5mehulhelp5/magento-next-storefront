import { VIDEO_HOSTS } from "../../blocks/Video/hosts";
import { checkoutCspHosts } from "../checkout/adapters";
import type { CheckoutCspDirective } from "../checkout/payment/types";

// The Content Security Policy of spec 10, section 4, item 5 (D-201, D-212): one static header, built
// by next.config.ts, so this file and what it imports use relative imports only. No nonce and no
// hash: every route has a prerendered shell (D-025), and its inline flight scripts differ per
// request (docs/research/21-csp-script-policy.md). Every other directive lists only hosts the app
// itself uses. Reported and not enforced until staging has shown no violation (#78).

type PolicyOptions = {
  /** `MAGENTO_MEDIA_ORIGIN`: the images, the resizer's included, and the Hero's video. */
  readonly mediaOrigin: string;
  /** `next dev`: React's development build uses `eval` for its error stacks. */
  readonly development: boolean;
  /** The checkout adapters' hosts, on `/checkout` only (spec 06, section 5.3). */
  readonly adapterHosts?: (directive: CheckoutCspDirective) => readonly string[];
};

export function contentSecurityPolicy({
  mediaOrigin,
  development,
  adapterHosts = () => [],
}: PolicyOptions): string {
  const directives: Record<string, readonly string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(development ? ["'unsafe-eval'"] : []),
      ...adapterHosts("script-src"),
    ],
    // Inline `style` attributes are on every template (research 21, section 3.2).
    "style-src": ["'self'", "'unsafe-inline'"],
    // data: the editor's stylesheet (Puck) draws an icon from one.
    "img-src": ["'self'", "data:", mediaOrigin, ...adapterHosts("img-src")],
    "media-src": [mediaOrigin],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...adapterHosts("connect-src")],
    "frame-src": ["'self'", ...Object.values(VIDEO_HOSTS), ...adapterHosts("frame-src")],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    // 'self', not 'none': Vercel BotID's own files, under a path of the shop's origin, expect to be
    // framed by it (botid/next/config sends them the same value).
    "frame-ancestors": ["'self'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...new Set(sources)].join(" "))
    .join("; ");
}

const HEADER = "Content-Security-Policy-Report-Only";

/** next.config.ts's `headers()` entries: the later one replaces the first's header on `/checkout`. */
export function contentSecurityPolicyHeaders(options: Omit<PolicyOptions, "adapterHosts">) {
  return [
    {
      // Everything but the build's own files: a policy on a script, style or font does nothing.
      source: "/:path((?!_next/static/).*)",
      headers: [{ key: HEADER, value: contentSecurityPolicy(options) }],
    },
    {
      // With or without a trailing slash: the proxy serves the page at both.
      source: "/checkout{/}?",
      headers: [
        {
          key: HEADER,
          value: contentSecurityPolicy({ ...options, adapterHosts: checkoutCspHosts }),
        },
      ],
    },
  ];
}
