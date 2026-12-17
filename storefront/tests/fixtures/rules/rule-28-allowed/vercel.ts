import { routes } from "@vercel/config/v1";

export const config = {
  rewrites: [
    routes.rewrite("/psp/notify/:path*", "https://magento.example/psp/notify/:path*"),
    routes.rewrite("/psp-return/(.*)", "https://magento.example/psp-return/$1"),
    { source: "/carrier/hook/:path*", destination: "https://magento.example/carrier/hook/:path*" },
  ],
};
