// Another extension, an image host with a path, a prefix another adapter declares, one nested in another, and a dot segment.
export const manifest = {
  id: "dupe",
  carrierCodes: ["dupe"],
  imageHosts: ["https://logo.example/carrier.png"],
  webhookPrefixes: ["/psp/callback/", "/courier/webhook/inner/", "/psp/../"],
} as const;
