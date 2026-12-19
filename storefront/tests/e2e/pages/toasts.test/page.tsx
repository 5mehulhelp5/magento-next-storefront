import { en } from "@/messages/en";

import { ToastBench } from "./bench";

// The toast primitive's bench for tests/e2e/toasts.spec.ts (#546): buttons that raise each kind of
// toast in the shop frame's region, the Toasts boards' three among them (design/manifest.ts), and a
// sheet.
export default function ToastsFixture() {
  return (
    <main>
      <h1>Toasts</h1>
      <ToastBench
        board={{
          wishlist: en.product.wishlistUnavailable,
          password: en.account.passwordChanged,
          details: en.account.detailsSaved,
        }}
      />
    </main>
  );
}
