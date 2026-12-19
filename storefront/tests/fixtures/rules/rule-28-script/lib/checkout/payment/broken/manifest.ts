// Not plain data: an import, a prefix that is not a literal, and one that is not /segment/…/.
import { PREFIX } from "./prefix";

export const manifest = {
  id: "broken",
  methodCodes: ["broken"],
  kind: "none",
  cspHosts: {},
  callbackPrefixes: [PREFIX, "/broken/exact"],
} as const;
