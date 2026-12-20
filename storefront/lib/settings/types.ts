// The checkout's reference data from Magento's store configuration (spec 06 section 2): the same for
// every shopper of a store, so it is cached (`lib/settings/server.ts`, tagged `tagConfig`).

/** A checkout agreement the shopper ticks before placing the order (spec 06 section 5.3). */
export type CheckoutAgreement = {
  readonly id: number;
  /** Its name in Magento's admin, which the checkbox's words link to the shop's page of that name. */
  readonly name: string;
  /** The checkbox's words, as Magento's admin wrote them. */
  readonly checkboxText: string;
};

/** What the payment step shows besides Magento's methods for the cart. */
export type PaymentSettings = {
  /** The agreements to tick (Magento's manual mode); empty when the store asks for none. */
  readonly agreements: readonly CheckoutAgreement[];
  /** The check / money order's instructions (spec 06 section 5.1); null where Magento has none. */
  readonly checkPayableTo: string | null;
  readonly checkSendTo: string | null;
};
