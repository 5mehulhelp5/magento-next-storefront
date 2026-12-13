// Vercel project configuration (spec 09, sections 5 and 6). The CLI compiles this file on the machine
// that runs `vercel deploy`, where Vercel's system variables are unset, so it must not read them.
import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  // Hobby allows one function region (D-042): Frankfurt, next to staging Magento.
  regions: ["fra1"],
  // Which pushes deploy on their own (D-179). Hobby allows 100 deployments a day, and a build skipped
  // by `ignoreCommand` still counts as one, so: `staging` deploys on every push (the staging
  // storefront); `main` and the sessions' task branches (`claude/**`, minimatch: `**` also matches
  // a name with more slashes) do not. A preview of any branch is made on request (spec 09, section
  // 7). Branches not named here deploy, as Vercel's default. P7-1 turns `main` on again.
  git: {
    deploymentEnabled: {
      main: false,
      staging: true,
      "claude/**": false,
    },
  },
  // Production builds are skipped until production Magento exists (P7-1): exit 0 skips a build, so
  // only production is skipped. With `main` off this guards a production deployment made by hand
  // (D-060). P7-1 removes this line.
  ignoreCommand: '[ "$VERCEL_ENV" = production ]',
};
