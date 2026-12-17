// The proxy's own paths: no callback prefix may start with one.
const CODE_OWNED = new Set(["checkout"]);

export function proxy() {
  return CODE_OWNED;
}

// Excludes /psp/callback/ and an undeclared /stale/, but not /courier/webhook/.
export const config = {
  matcher: [
    "/((?!_next/static/|_next/image|\\.well-known/|api/|favicon\\.ico$|psp/callback/|stale/|x[|)]y/).*)",
    // No exclusions, but below a head no callback prefix shares: not reported.
    "/checkout/:path*",
    // No exclusions, and every path is below it.
    "/",
  ],
};
