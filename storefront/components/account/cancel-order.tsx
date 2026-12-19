"use client";

import { Component, lazy, Suspense, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { useNotify } from "@/components/ui/toaster";

// React.lazy, not next/dynamic: the dialog is first needed after the customer presses the button,
// and nothing of it is in the server's HTML (spec 00 section 3.1), so the order page carries none of
// the dialog's code until then.
const CancelOrderDialog = lazy(() => import("@/components/account/cancel-order-dialog"));

/**
 * Catches the dialog's code failing to load (a new deployment, a dropped connection), so only the
 * dialog fails and the order page stays (spec 00 rule 21).
 */
class DialogLoad extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * "Request cancellation" on the order detail (the AccountPages boards; spec 05 section 5): drawn
 * only where Magento offers the order's cancellation (`available_actions` holds `CANCEL`). It opens
 * the dialog that asks for one of the store's reasons and sends `cancelOrder`.
 */
export function CancelOrderButton({
  number,
  reasons,
}: {
  number: string;
  reasons: readonly string[];
}) {
  const t = useTranslator();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        ref={opener}
        type="button"
        data-slot="cancel-order"
        aria-label={t("account.cancelOrderLabel", { number })}
        aria-haspopup="dialog"
        className={buttonVariants({ variant: "ghost" })}
        onClick={() => setOpen(true)}
      >
        {t("account.cancelOrder")}
      </button>
      {open && (
        <DialogLoad
          onError={() => {
            setOpen(false);
            // An error toast (#546), so the actions' row does not grow.
            notify({
              tone: "error",
              title: t("account.unavailable"),
              id: `cancel-order-${number}`,
            });
          }}
        >
          <Suspense fallback={null}>
            <CancelOrderDialog
              number={number}
              reasons={reasons}
              finalFocus={opener}
              onClose={() => setOpen(false)}
            />
          </Suspense>
        </DialogLoad>
      )}
    </>
  );
}
