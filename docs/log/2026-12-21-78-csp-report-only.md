### 2026-12-21 — #78 The Content Security Policy, reported and not enforced (P7-4, part 2)

Done: `lib/config/security-headers.ts` builds D-201's policy, and `next.config.ts` sends it as `Content-Security-Policy-Report-Only` on every route, with an entry for `/checkout` that adds the adapters' hosts (none today). D-212 has the hosts and the reasons; specs 06 (section 5.3) and 10 (section 4 item 5) follow it.

Found on the way: in the editor, Zod's probe `new Function` broke the policy on every open; `components/editor/no-eval.ts` turns it off in the browser.

Verified, in a cloud session against the fixture origin (Chromium 1243, not the 1255 the project pins, which CI runs):
- `csp.spec.ts`: the header on every route of the leak test's table; no violation on the first load of any page a visitor with no cookie can open, nor after 12 client navigations in one document; and a script from another host is reported, so the watch works.
- `failOnCspViolations` in 14 specs: checkout to the placed order, account pages with a session, cart, wishlist, downloads, contact, guest order, cancellation, the editor and its preview, the CMS acceptance page.
- Unit tests of the policy and of `next.config.ts`'s headers.

Not verified: a Vercel deployment (the toolbar, BotID at the coupon and the sign-in forms, the real image host), local Magento, Firefox and Safari. The pull request lists what the owner looks for on staging. The enforced header, with the other security headers, is the next pull request.

Later: none.
