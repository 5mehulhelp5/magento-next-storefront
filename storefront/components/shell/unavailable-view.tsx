import { useTranslator } from "@/components/shell/locale-provider";
import { STATUS_HEADING, STATUS_MAIN, STATUS_SECTION } from "@/components/shell/status-frame";
import { buttonVariants } from "@/components/ui/button-variants";

/**
 * The page-level view while Magento cannot be reached (spec 02, section 8), inside an error
 * boundary: a client component (its messages from `LocaleProvider`, D-129). No "use client": only
 * the client boundaries `(shop)/error.tsx` and `(checkout)/error.tsx` import it (storefront/CLAUDE.md,
 * client boundaries). Drawn as the status boards are: the unavailable board's words, and the error
 * board's label (a streamed error is sent with status 200, so no "503") and "Try again".
 */
export function UnavailableView({ retry }: { retry: () => void }) {
  const t = useTranslator();
  return (
    <main data-template="unavailable" className={STATUS_MAIN}>
      <section className={STATUS_SECTION}>
        <p
          aria-hidden="true"
          data-slot="status-label"
          className="figure text-sm text-muted-foreground"
        >
          {t("error.label")}
        </p>
        <h1 className={STATUS_HEADING}>{t("unavailable.title")}</h1>
        <p className="text-base">{t("unavailable.body")}</p>
        <button
          type="button"
          className={buttonVariants({ variant: "secondary" })}
          onClick={() => retry()}
        >
          {t("error.retry")}
        </button>
      </section>
    </main>
  );
}
