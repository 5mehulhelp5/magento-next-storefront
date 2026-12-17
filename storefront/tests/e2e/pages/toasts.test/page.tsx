import { ToastBench } from "./bench";

// The toast primitive's bench for tests/e2e/toasts.spec.ts (#546): buttons that raise each kind of
// toast in the page's region, and a sheet with its own region. No shop page mounts toasts yet.
export default function ToastsFixture() {
  return (
    <main>
      <h1>Toasts</h1>
      <ToastBench />
    </main>
  );
}
