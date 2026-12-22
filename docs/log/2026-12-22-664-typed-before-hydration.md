### 2026-12-22 — #664 What is typed before hydration stays and is sent

**Cause.** React keeps the text in a hydrated controlled field but tells nobody, so the form's state still held the starting value and the next render wrote it over the text. React Hook Form makes that render itself, right after mounting (`isReady`): with that one line taken out of a copy, the text survived. `useFieldForm` had no such render until the press.

**Done** (D-218). `useServerForm` and `useFieldForm` take over what the fields hold when they hydrate, before that render. `action(send)` answers the form element's props, so every form spreads them. The address fields clear a region of another country. The placeholder of "Find a guest order" is `inert`: it was a live form, replaced when the page's own arrived, with whatever had been typed into it.

**Verified** on a production build against the recordings, in the cloud image's Chromium 1243 (the project's Playwright names 1255; CI has it): `typed-before-hydration.spec.ts`, whose scripts are held back while the form is filled. Its first 11 tests all failed on `main`'s code. With the fix the 12 pass, 8 times each: registration, sign-in, the reset link, the new password, the guest order lookup, contact, the coupon, the checkout's first step (fields, state, billing checkbox, another country), a press made before hydration, and the caret's place. Unit tests hydrate every kind of control, radios included. Chromium's own address autofill (DevTools' `Autofill.trigger`, by hand, not a test: it needs the full browser), run before hydration, stayed and was sent on registration and in the checkout. The whole fixture-origin suite passed (576).

**Not verified:** a saved password filled in by the browser (Chromium hides it from scripts until the shopper touches the page), other browsers; a signed-in customer's saved-address radios in a browser (the unit test has radios); the profile and address book forms in a browser (same helper); a real phone.

**Found, not fixed here:** #667, on `main` too: after a send that fails, React resets the form and a ticked box shows unticked while the form still sends it as ticked.
