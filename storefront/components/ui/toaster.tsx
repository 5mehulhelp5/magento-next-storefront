"use client";

import { XIcon } from "lucide-react";
import {
  Component,
  createContext,
  lazy,
  Suspense,
  use,
  useCallback,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import type { NotifyInput } from "@/components/ui/toast-policy";

/**
 * The shop's toasts (#546; the design system's Toast README): one region at the bottom of the
 * window, around the whole shop frame. In the first load: this provider, its queue, and the live
 * region that speaks every toast, mounted empty with the page so its first toast is announced
 * (WCAG 4.1.3), and so is a toast raised again with the same words. The visible region and Base
 * UI's toast (`toast.tsx`) are their own chunk, loaded with the first toast (the cart's first load
 * is at its budget, #618). If that chunk cannot be loaded, the toasts are shown plainly instead,
 * and the page stays.
 */

type Notify = (input: NotifyInput) => void;

const NotifyContext = createContext<Notify | null>(null);

const PageToaster = lazy(() => import("@/components/ui/toast"));

/** Raises a toast in the page's region. */
export function useNotify(): Notify {
  const notify = use(NotifyContext);
  if (notify === null) throw new Error("useNotify() needs a Toasts provider (the shop frame's)");
  return notify;
}

function spokenText(input: NotifyInput): string {
  return input.description ? `${input.title} ${input.description}` : input.title;
}

/** Catches a failed load of the region's chunk, so the page stays and the plain toasts show. */
class RegionBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onError();
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Toasts({ children }: { children: ReactNode }) {
  const t = useTranslator();
  const queue = useRef<NotifyInput[]>([]);
  const add = useRef<Notify | null>(null);
  const failed = useRef(false);
  const [load, setLoad] = useState(false);
  // The live region's line: a new node per toast, so the same words are announced again.
  const [spoken, setSpoken] = useState({ text: "", key: 0 });
  // Shown only when the region's chunk could not be loaded.
  const [plain, setPlain] = useState<NotifyInput[]>([]);

  const notify = useCallback<Notify>((input) => {
    setSpoken((last) => ({ text: spokenText(input), key: last.key + 1 }));
    if (failed.current) {
      setPlain((shown) => [...shown.filter((item) => !input.id || item.id !== input.id), input]);
    } else if (add.current) {
      add.current(input);
    } else {
      queue.current.push(input);
      setLoad(true);
    }
  }, []);

  // Called by the region once Base UI's provider listens: what waited goes in first, in order.
  const ready = useCallback((next: Notify) => {
    for (const input of queue.current.splice(0)) next(input);
    add.current = next;
  }, []);

  const fail = useCallback(() => {
    failed.current = true;
    add.current = null;
    const waiting = queue.current.splice(0);
    setPlain((shown) => [...shown, ...waiting]);
  }, []);

  const closeLabel = t("toast.close");
  const regionLabel = t("toast.region");
  return (
    <NotifyContext value={notify}>
      {children}
      <div role="status" data-slot="toast-announcer" className="sr-only">
        {spoken.text && <p key={spoken.key}>{spoken.text}</p>}
      </div>
      {load && (
        <RegionBoundary
          onError={fail}
          fallback={
            <div
              role="region"
              aria-label={regionLabel}
              data-slot="toast-fallback"
              className="pointer-events-none fixed right-4 bottom-2 left-4 z-[60] flex flex-col-reverse gap-2 md:right-8 md:bottom-8 md:left-auto md:w-95"
            >
              {plain.map((input, index) => (
                <div
                  key={input.id ?? index}
                  data-slot="toast"
                  data-tone={input.tone}
                  className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-md ${input.tone === "error" ? "border-destructive" : ""}`}
                >
                  <p
                    className={`m-0 flex-1 font-semibold wrap-anywhere ${input.tone === "error" ? "text-destructive" : ""}`}
                  >
                    {spokenText(input)}
                  </p>
                  <button
                    type="button"
                    aria-label={closeLabel}
                    className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                    onClick={() => setPlain((shown) => shown.filter((item) => item !== input))}
                  >
                    <XIcon aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          }
        >
          <Suspense fallback={null}>
            <PageToaster closeLabel={closeLabel} regionLabel={regionLabel} onReady={ready} />
          </Suspense>
        </RegionBoundary>
      )}
    </NotifyContext>
  );
}
