import type { ReactNode } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";

import { LocaleProvider } from "@/components/shell/locale-provider";
import { Toasts } from "@/components/ui/toaster";
import { clientMessages } from "@/lib/i18n/messages";

/**
 * `renderToStaticMarkup` inside the provider the root layout gives every page: client components
 * read their messages from it (`useTranslator()`, spec 03 section 8; D-129), and without one they
 * throw. The store's English catalogue, as on the default store. Inside it, the shop frame's toast
 * provider (`useNotify()` throws without one, #546).
 */
export function renderToStaticMarkup(node: ReactNode, locale = "en-US"): string {
  return render(
    <LocaleProvider locale={locale} messages={clientMessages(locale)}>
      <Toasts>{node}</Toasts>
    </LocaleProvider>,
  );
}
