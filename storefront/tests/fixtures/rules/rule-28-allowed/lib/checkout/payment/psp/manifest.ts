// A control: every prefix present in all three places, every host an https origin.
export const manifest = {
  id: "psp",
  methodCodes: ["psp_card"],
  kind: "pay-first",
  cspHosts: {
    "script-src": ["https://js.psp.example"],
    "frame-src": ["https://js.psp.example", "https://hooks.psp.example:8443", "https://pay.example.xn--node"],
  },
  callbackPrefixes: ["/psp/notify/", "/psp-return/"],
} as const;
