import { useTranslator } from "@/components/shell/locale-provider";

/**
 * The page-level view while Magento cannot be reached (spec 02, section 8), inside an error
 * boundary: a client component (its messages from `LocaleProvider`, D-129). No "use client": only
 * the client boundary `(shop)/error.tsx` imports it (storefront/CLAUDE.md, client boundaries).
 */
export function UnavailableView({ retry }: { retry: () => void }) {
  const t = useTranslator();
  return (
    <main data-template="unavailable">
      <h1>{t("unavailable.title")}</h1>
      <p>{t("unavailable.body")}</p>
      <button type="button" onClick={() => retry()}>
        {t("error.retry")}
      </button>
    </main>
  );
}
