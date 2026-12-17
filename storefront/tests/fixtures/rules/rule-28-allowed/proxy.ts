const CODE_OWNED = new Set(["checkout"]);

export function proxy() {
  return CODE_OWNED;
}

export const config = {
  matcher: [
    "/((?!_next/static/|api/|psp/notify/|psp-return/|carrier/hook/).*)",
    "/checkout/:path*",
  ],
};
