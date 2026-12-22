import { CircleAlertIcon } from "lucide-react";
import { useId, useState } from "react";
import type { RefObject } from "react";

import { signInAgain } from "@/components/account/account-actions";
import { useFailureMessage } from "@/components/account/form-parts";
import { useFieldForm } from "@/components/forms/field-form";
import { leave } from "@/components/forms/server-form";
import { useTranslator } from "@/components/shell/locale-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { cancelOrder } from "@/lib/customer/action";
import { CANCELLATION_REASON_LENGTH } from "@/lib/customer/limits";
import { requestGuestCancellation } from "@/lib/order/action";
import { GUEST_ORDER_PAGE } from "@/lib/order/paths";

/**
 * The cancellation's dialog: the store's reasons as radios (one field, so `useFieldForm`, D-121),
 * then `cancelOrder`. Magento decides: once it answered, the browser loads the order's page again,
 * which shows Magento's status and says so; its refusal (the order shipped meanwhile, or is no longer
 * open) is shown in the dialog with Magento's own text; with no answer the page is read again
 * (`?cancel=unknown`) and the same request is never offered a second time. A session that ended goes to
 * sign-in. Loaded on the first press of "Request cancellation", never with the page.
 *
 * A guest's order (`guest`, P6-9) sends `requestGuestCancellation` instead: Magento e-mails the
 * guest a link that confirms the cancellation, and the order's page says so. That request changes
 * no order, so one whose answer did not arrive is shown as the account's failure and may be sent
 * again; an order this browser no longer holds goes back to the lookup.
 */
export default function CancelOrderDialog({
  number,
  reasons,
  guest = false,
  finalFocus,
  onClose,
}: {
  number: string;
  reasons: readonly string[];
  guest?: boolean;
  finalFocus: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const t = useTranslator();
  const failure = useFailureMessage();
  const id = useId();
  // Open from its first render; closing plays Base UI's exit, then unmounts (`onOpenChangeComplete`).
  const [open, setOpen] = useState(true);
  const form = useFieldForm({
    validate: (value) =>
      (reasons.includes(value) && value.length <= CANCELLATION_REASON_LENGTH.max) ||
      t("account.cancelOrderReasonRequired"),
  });
  const sendGuest = async (reason: string) => {
    let result: Awaited<ReturnType<typeof requestGuestCancellation>>;
    try {
      result = await requestGuestCancellation({ number, reason });
    } catch {
      result = { ok: false, reason: "unavailable" };
    }
    if (result.ok) return leave(result.next);
    if (result.reason === "expired") return leave(GUEST_ORDER_PAGE);
    if (result.reason === "invalid" && result.fields.includes("reason")) {
      return form.refuseForm(t("account.cancelOrderReasonsChanged"));
    }
    form.refuseForm(
      result.reason === "refused"
        ? result.message
        : failure(result.reason === "invalid" ? "invalid" : "unavailable"),
    );
  };
  const send = async (reason: string) => {
    if (guest) return sendGuest(reason);
    let result: Awaited<ReturnType<typeof cancelOrder>>;
    try {
      result = await cancelOrder({ number, reason });
    } catch {
      result = { ok: false, reason: "unavailable" };
    }
    if (result.ok) return leave(result.next);
    // No answer (the request or Magento's timed out, or failed): it may have landed, so it is never
    // offered again here. The order's page is read again from Magento, which says whether it did;
    // while Magento still offers the cancellation, the button opens a new dialog, whose request the
    // action sends only once the first can no longer be running.
    if (result.reason === "unavailable") {
      return leave(`/account/orders/${encodeURIComponent(number)}?cancel=unknown`);
    }
    if (result.reason === "expired") return signInAgain();
    // A reason was chosen, so the store's reasons changed since the page was read.
    if (result.reason === "invalid" && result.fields.includes("reason")) {
      return form.refuseForm(t("account.cancelOrderReasonsChanged"));
    }
    form.refuseForm(result.reason === "refused" ? result.message : failure(result.reason));
  };
  const errorId = `${id}-error`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!form.pending) setOpen(next);
      }}
      onOpenChangeComplete={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent data-slot="cancel-order-dialog" finalFocus={finalFocus}>
        <form noValidate action={form.action(send)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("account.cancelOrderTitle", { number })}</DialogTitle>
            <DialogDescription>{t("account.cancelOrderText")}</DialogDescription>
          </DialogHeader>
          <fieldset
            data-invalid={form.error ? true : undefined}
            aria-describedby={form.error ? errorId : undefined}
            className="m-0 grid min-w-0 gap-2 border-0 p-0"
          >
            <legend className="mb-1 text-sm leading-5 font-medium">
              {t("account.cancelOrderReason")}
            </legend>
            {reasons.map((reason, index) => (
              <Label key={reason} variant="choice" data-slot="cancel-reason">
                <RadioGroupItem
                  ref={index === 0 ? form.input.ref : undefined}
                  name={`${id}-reason`}
                  value={reason}
                  checked={form.value === reason}
                  aria-invalid={form.error ? true : undefined}
                  onChange={form.input.onChange}
                />
                <span className="wrap-label">{reason}</span>
              </Label>
            ))}
          </fieldset>
          {form.error && (
            <FieldError id={errorId}>
              <CircleAlertIcon aria-hidden="true" />
              {form.error}
            </FieldError>
          )}
          {form.formError && (
            <p role="alert" data-slot="cancel-order-error" className="m-0 text-sm text-destructive">
              {form.formError}
            </p>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />} disabled={form.pending}>
              {t("account.cancelOrderKeep")}
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={form.pending}>
              {t("account.cancelOrderSend")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
