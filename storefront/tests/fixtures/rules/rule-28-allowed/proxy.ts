const CODE_OWNED = new Set(["checkout"]);

export function proxy() {
  return CODE_OWNED;
}

export const config = {
  matcher: [
    "/((?!_next/static/|api/|psp/notify/|psp-return/|carrier/hook/).*)",
    "/checkout/:path*",
    // An exact path beside a prefix that shares its letters, a group below the root, and an object.
    "/psp",
    "/shop/((?!psp/notify/).*)",
    { source: "/account/:path*", missing: [{ type: "header", key: "next-action" }] },
  ],
};
