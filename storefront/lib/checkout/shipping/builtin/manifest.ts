// Magento's built-in carriers (spec 06, section 4): Magento's titles and price, no extra UI, no
// webhook.
export const manifest = {
  id: "builtin",
  carrierCodes: ["flatrate", "tablerate", "freeshipping"],
  imageHosts: [],
  webhookPrefixes: [],
} as const;
