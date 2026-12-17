import { routes } from "@vercel/config/v1";

// Forwards /courier/webhook/ and an undeclared /stale/, but not /psp/callback/, and sends
// /courier/webhook/ elsewhere once more.
export const config = {
  rewrites: [
    routes.rewrite("/courier/webhook/:path*", "https://magento.example/courier/webhook/$1"),
    routes.rewrite("/courier/webhook/:path*", `${"https://evil.example"}/$1`),
    { source: "/stale/(.*)", destination: "https://magento.example/stale/$1" },
  ],
};
