export function proxy() {
  return undefined;
}

// Excludes /psp/callback/ and an undeclared /stale/, but not /courier/webhook/.
export const config = {
  matcher: [
    "/((?!_next/static/|_next/image|\\.well-known/|api/|favicon\\.ico$|psp/callback/|stale/).*)",
  ],
};
