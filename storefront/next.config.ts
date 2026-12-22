import { withBotId } from "botid/next/config";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

import type { CacheProfile, CacheProfileTimes } from "./lib/cache/profiles";
import { currentDeployment, env, validateEnv } from "./lib/config/env";
import { contentSecurityPolicyHeaders } from "./lib/config/security-headers";
import { IMAGE_CONFIG_SIZES, IMAGE_QUALITY } from "./lib/image/url";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Spec 01, section 3.1. Every profile but stock keeps stale and expire at 300 s or more, so its
// entries can be part of the static shell; stock is deliberately too short to be prerendered.
const cacheLife: Record<CacheProfile, CacheProfileTimes> = {
  catalog: { stale: 5 * MINUTE, revalidate: HOUR, expire: 7 * DAY },
  price: { stale: 5 * MINUTE, revalidate: 5 * MINUTE, expire: HOUR },
  cms: { stale: 5 * MINUTE, revalidate: DAY, expire: 30 * DAY },
  config: { stale: 5 * MINUTE, revalidate: HOUR, expire: 7 * DAY },
  stock: { stale: 30, revalidate: 60, expire: 2 * MINUTE },
};

// Spec 03, section 7: every image goes through the resizer, never Vercel's optimiser. The shop's
// Image (components/ui/image.tsx, D-110) renders next/image's <img> props from lib/image/props.ts,
// which reads the widths from IMAGE_CONFIG_SIZES, as this config does: together exactly the ladder.
// With a custom loader Next.js serves no optimiser at /_next/image.
const images: NextConfig["images"] = {
  loader: "custom",
  loaderFile: "./lib/image/loader.ts",
  deviceSizes: [...IMAGE_CONFIG_SIZES.deviceSizes],
  imageSizes: [...IMAGE_CONFIG_SIZES.imageSizes],
  qualities: [IMAGE_QUALITY],
};

const nextConfig: NextConfig = {
  // `next dev` answers on the local hostname shop.test (CLAUDE.md), not localhost. Next.js blocks
  // its dev resources, the HMR socket included, for any other hostname, and the page then never
  // hydrates: menus, pickers and filters stay inert. Dev only; builds ignore it.
  allowedDevOrigins: ["shop.test"],
  // scripts/check-build-fixtures.mjs builds into its own folder, leaving .next alone.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  cacheLife,
  images,
  partialPrefetching: true,
  skipTrailingSlashRedirect: true,
  experimental: {
    globalNotFound: true,
    // The editor's draft save sends a tree of up to 2 MiB as JSON text (spec 04, section 3.3), which
    // its encoding as an action argument enlarges; Vercel refuses request bodies above 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
    // Only for the browser-test build (scripts/e2e.mjs): @next/playwright's instant() needs it.
    exposeTestingApiInProductionBuild: process.env.EXPOSE_TESTING_API === "1",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

/** The response headers, written once per build (`next dev`: at its start). */
function responseHeaders(phase: string): NonNullable<NextConfig["headers"]> {
  return async () => {
    const always = [
      // Spec 10, section 4, item 5: the Content Security Policy, reported and not yet enforced.
      ...contentSecurityPolicyHeaders({
        mediaOrigin: env.magentoMediaOrigin,
        development: phase === PHASE_DEVELOPMENT_SERVER,
      }),
      // Sign-out lands here (spec 05, section 3): a Server Action cannot set response headers, so
      // the page that follows it clears the browser's cache, and Back shows no signed-in page.
      { source: "/signed-out", headers: [{ key: "Clear-Site-Data", value: '"cache"' }] },
      // Magento's reset links carry the token in the query: it never leaves in a Referer header.
      {
        source: "/customer/account/createPassword/:rest*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      // So do its cancellation links, with the order's token and key (D-208).
      {
        source: "/sales/guest/:rest*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
    // Spec 09, section 5: every response outside production carries noindex (staging is public).
    // Evaluated when the build runs, where Vercel sets VERCEL_TARGET_ENV and the branch.
    if (currentDeployment() === "production") return always;
    return [...always, { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }];
  };
}

// Vercel BotID (spec 05, section 3; D-111): its script and its requests go through the shop's own
// origin, rewritten to Vercel's API. Its client half loads only on Vercel, at a coupon field.
export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) validateEnv("build");
  return withBotId({ ...nextConfig, headers: responseHeaders(phase) });
}
