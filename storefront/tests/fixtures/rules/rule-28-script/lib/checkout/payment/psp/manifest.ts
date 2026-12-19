// Declared and present everywhere but in vercel.ts.
export const manifest = {
  id: "psp",
  methodCodes: ["psp_card"],
  kind: "pay-first",
  cspHosts: { "frame-src": ["https://js.psp.example"] },
  callbackPrefixes: ["/psp/callback/"],
} as const;
