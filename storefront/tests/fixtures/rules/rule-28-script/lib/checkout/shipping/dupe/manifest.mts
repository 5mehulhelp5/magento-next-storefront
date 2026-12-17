// Another extension, a prefix another adapter declares, one nested in another, and a dot segment.
export const manifest = {
  id: "dupe",
  carrierCodes: ["dupe"],
  imageHosts: [],
  webhookPrefixes: ["/psp/callback/", "/courier/webhook/inner/", "/psp/../"],
} as const;
