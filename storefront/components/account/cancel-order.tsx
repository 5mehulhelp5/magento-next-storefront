"use client";

import { lazy, Suspense, useRef, useState } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";

// React.lazy, not next/dynamic: the dialog is first needed after the customer presses the button,
// and nothing of it is in the server's HTML (spec 00 section 3.1), so the order page carries none of
// the dialog's code until then.
const CancelOrderDialog = lazy(() => import("@/components/account/cancel-order-dialog"));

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
        <Suspense fallback={null}>
          <CancelOrderDialog
            number={number}
            reasons={reasons}
            finalFocus={opener}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
