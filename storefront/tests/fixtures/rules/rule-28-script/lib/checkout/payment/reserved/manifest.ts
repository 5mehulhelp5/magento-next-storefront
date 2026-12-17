// Prefixes under the storefront's own paths, and hosts that are not https origins.
export const manifest = {
  id: "reserved",
  methodCodes: ["reserved"],
  kind: "pay-first",
  cspHosts: {
    "script-src": ["*", "https:", "'unsafe-inline'"],
    "frame-src": ["https://frame.example", "data:", "https://a.example; script-src *"],
    "style-src": ["https://style.example"],
  },
  callbackPrefixes: ["/checkout/callback/", "/api/revalidate/"],
} as const;
