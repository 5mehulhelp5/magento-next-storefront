### 2026-12-21 — #79 P7-5 Observability, part 1 (without the outside tool)

**Done** (D-211; spec 10 section 5): a span per Magento call with a keyed hash of its variables; the structured logs the spec lists, one JSON line each (`lib/platform/log.ts`); a Magento error's message without Magento's words, which could hold a customer's e-mail address or cart ID and were logged until now. New dependency: `@opentelemetry/api` 1.9.0 (the interface only). The outside tools are compared on #79, with a recommendation for the owner.

**Verified:** unit tests (`tests/unit/observability.test.ts`: the span; every kind of Magento error printed as we and Next.js print it; the checkout's and the cart's failures; a placement's states). Fixture-origin browser specs in the cloud session: see the pull request. Not verified: that a tool receives spans, since none is set up; nothing was run against local Magento.

**Not done, part 2 of #79:** the tool, its alerts (a forced Magento error and a failed webhook must each raise one), the uptime check, and stripping the query strings from Next.js's own spans.
