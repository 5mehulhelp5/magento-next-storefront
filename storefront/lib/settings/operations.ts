import "server-only";

import { graphql } from "@/lib/graphql/gql";
import { magento } from "@/lib/magento/magento";
import type { StoreContext } from "@/lib/store/request";

import type { PaymentSettings } from "./types";

const PAYMENT_SETTINGS_DOCUMENT = graphql(`
  query PaymentSettings {
    checkoutAgreements {
      agreement_id
      name
      checkbox_text
      mode
    }
    storeConfig {
      check_money_order_make_check_payable_to
      check_money_order_send_check_to
    }
  }
`);

const text = (value: string | null | undefined): string | null => value?.trim() || null;

/**
 * The store's checkout agreements and the check / money order's instructions (spec 06 sections
 * 5.1 and 5.3). Magento lists agreements only while the store asks for them; an agreement in
 * Magento's automatic mode needs no tick, so only the manual ones are kept.
 */
export async function fetchPaymentSettings(store: StoreContext): Promise<PaymentSettings> {
  const { data } = await magento(PAYMENT_SETTINGS_DOCUMENT, {}, { store, method: "GET" });
  return {
    agreements: (data.checkoutAgreements ?? []).flatMap((agreement) =>
      agreement && agreement.mode === "MANUAL" && agreement.checkbox_text.trim()
        ? [
            {
              id: agreement.agreement_id,
              name: agreement.name.trim(),
              checkboxText: agreement.checkbox_text.trim(),
            },
          ]
        : [],
    ),
    checkPayableTo: text(data.storeConfig?.check_money_order_make_check_payable_to),
    checkSendTo: text(data.storeConfig?.check_money_order_send_check_to),
  };
}
