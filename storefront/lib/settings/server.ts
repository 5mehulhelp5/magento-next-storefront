import { cacheLife } from "next/cache";

import { orThrow, settle } from "@/lib/cache/failure";
import type { Settled } from "@/lib/cache/failure";
import { tagConfig } from "@/lib/cache/tags";
import type { StoreContext } from "@/lib/store/request";

import { fetchPaymentSettings } from "./operations";
import type { PaymentSettings } from "./types";

/** The payment step's agreements and instructions (spec 06 section 2: cached, tagged `tagConfig`). */
export async function getPaymentSettings(store: StoreContext): Promise<PaymentSettings> {
  return orThrow(await cachedPaymentSettings(store));
}

async function cachedPaymentSettings(store: StoreContext): Promise<Settled<PaymentSettings>> {
  "use cache: remote";
  cacheLife("config");
  tagConfig(store);
  return settle(fetchPaymentSettings(store));
}
