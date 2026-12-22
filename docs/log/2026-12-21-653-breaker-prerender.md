### 2026-12-21 — #653 The circuit breaker no longer counts calls Next.js never sent

**What was found.** #638's `browser` job failed on `checkout.spec.ts:519`: the server had logged "The checkout is paused" with the fixture origin answering. Beside the answer to a visit, Next.js 16.4 prerenders the page, and its patched `fetch` does not send that copy's POST: it hands it a promise that rejects when the prerender is complete (digest `HANGING_PROMISE_REJECTION`). `magento()` turned that into `MagentoUnavailable` and told the breaker of #640 (D-210) of an outage. Three such in a row, with no answer between them, opened the circuit: the cart and the checkout were refused on that instance until Magento next answered a POST, or for 10 s when its answers had come first.

**What was done.** `lib/magento/magento.ts` reports neither an outage nor an answer for a call Next.js ended without sending it: an error with the digest `HANGING_PROMISE_REJECTION` or `DYNAMIC_SERVER_USAGE`, anywhere in the cause chain. Both are what the installed `patch-fetch.js` can throw in place of sending a POST; `NEXT_PRERENDER_INTERRUPTED` is not thrown by `fetch`, and a shopper who leaves aborts no fetch of ours, whose only signal is its own timeout. A timeout, a network error, an aborted connection and a 5xx still count.

**How it was verified.**
- Measured in a cloud session with a temporary log line, against the fixture origin: in one run of the cart and checkout specs the breaker was told "unavailable" 132 times, all 132 by this rejection; one visit to `/cart` or `/checkout` gave one; twelve visits to `/checkout` at once were all answered and left the circuit open.
- Unit tests (`tests/unit/resilience.test.ts`): each digest, thrown and as a cause, counts as nothing, and is compared with the installed Next.js's own check; a network error, a timeout and an aborted connection still open the circuit.
- Browser test on the fixture origin (`resilience.spec.ts`, on a server of its own): six visits to the checkout wait for Magento while another shopper adds to the cart. Without the fix it failed 3 times of 3; with it the file passes.
- The Magento check was not run: nothing sent to Magento changes, and the two tests cover the report (the coordinator's word). Not checked on a deployment.

**Later** (not v1, no issue): none.
