// Magento's offline payment methods (spec 06, section 5.1, adapter 1): no session, no payment
// state, no callback, no hosts.
export const manifest = {
  id: "offline",
  methodCodes: ["checkmo", "banktransfer", "cashondelivery", "purchaseorder", "free"],
  kind: "none",
  cspHosts: {},
  callbackPrefixes: [],
} as const;
