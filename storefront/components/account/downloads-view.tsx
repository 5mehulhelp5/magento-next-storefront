import {
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  DownloadIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { orderDay } from "@/components/account/order-parts";
import { badgeVariants } from "@/components/ui/badge-variants";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { purchasedFilePath } from "@/lib/downloads/input";
import type {
  DownloadRefusal,
  PurchasedDownload,
  PurchasedLinkStatus,
} from "@/lib/downloads/types";
import type { Translate } from "@/lib/i18n/messages";

// "Account · downloads" (spec 05 section 5, D-178): the customer's purchased links as a table in the
// orders page's look, with no board of its own: order, date, product, Magento's link status,
// downloads left and the Download button (a form per file); or the empty state. `downloads` null draws the hole's
// placeholder, the table with three rows (D-123); the columns have fixed widths, so the
// placeholder's boxes are the content's whatever the text. Nothing here is counted or computed: the status
// and the count are Magento's.

const PLACEHOLDER_ROWS = 3;

const CELL = "p-3";
const HEAD = "px-3 py-2.5 font-medium";

const STATUSES = {
  available: { variant: "success", Icon: CircleCheckIcon, label: "downloadStatusAvailable" },
  pending: { variant: "secondary", Icon: ClockIcon, label: "downloadStatusPending" },
  expired: { variant: "outline", Icon: CircleXIcon, label: "downloadStatusExpired" },
  unavailable: { variant: "outline", Icon: CircleXIcon, label: "downloadStatusUnavailable" },
} as const;

const REFUSALS = {
  missing: "downloadRefusedMissing",
  pending: "downloadRefusedPending",
  expired: "downloadRefusedExpired",
  unavailable: "downloadRefusedUnavailable",
  failed: "downloadRefusedFailed",
  elsewhere: "downloadRefusedElsewhere",
} as const;

function DownloadStatus({ status, t }: { status: PurchasedLinkStatus | null; t: Translate }) {
  const { variant, Icon, label } = STATUSES[status ?? "pending"];
  return (
    <span data-slot="download-status" className={badgeVariants({ variant })}>
      <Icon aria-hidden="true" />
      {status ? t(`accountPages.${label}`) : <Placeholder chars={9} />}
    </span>
  );
}

function Row({
  download,
  t,
  locale,
}: {
  download: PurchasedDownload | null;
  t: Translate;
  locale: string;
}) {
  const key = download?.status === "available" ? download.key : null;
  return (
    <tr data-slot="download-row" className="border-t">
      <td className={CELL}>
        {download ? (
          <Link
            href={`/account/orders/${download.order}`}
            prefetch="hover"
            className={textLinkVariants({ className: "figure font-medium" })}
          >
            {download.order}
          </Link>
        ) : (
          <span className="figure font-medium">
            <Placeholder chars={9} />
          </span>
        )}
      </td>
      <td className={`${CELL} figure`}>
        {download ? (
          download.date ? (
            orderDay(download.date, locale)
          ) : (
            ""
          )
        ) : (
          <Placeholder chars={11} />
        )}
      </td>
      <td className={`${CELL} wrap-label`}>
        <span className="flex flex-col">
          <span data-slot="download-title" className="font-medium">
            {download ? download.title : <Placeholder chars={16} />}
          </span>
          {(!download || download.linkTitle) && (
            <span data-slot="download-link-title" className="text-muted-foreground">
              {download ? download.linkTitle : <Placeholder chars={10} />}
            </span>
          )}
        </span>
      </td>
      <td className={CELL}>
        <DownloadStatus status={download?.status ?? null} t={t} />
      </td>
      <td data-slot="download-remaining" className={`${CELL} figure text-right`}>
        {download ? (
          download.remaining === null ? (
            t("accountPages.downloadUnlimited")
          ) : (
            String(download.remaining)
          )
        ) : (
          <Placeholder chars={3} />
        )}
      </td>
      <td className={`${CELL} text-right whitespace-nowrap`}>
        {download ? (
          key && (
            // A form per file (D-177): a download spends one of a limited number, so it is a POST,
            // which another site's link cannot send; it works before any script has loaded. The
            // file comes as an attachment and the page stays; a refusal navigates to its notice.
            <form method="post" action={purchasedFilePath(key)} data-slot="download-form">
              <Button
                type="submit"
                variant="link"
                size="sm"
                data-slot="download-link"
                aria-label={t("accountPages.downloadLabel", { title: download.title })}
              >
                <DownloadIcon aria-hidden="true" />
                {t("accountPages.download")}
              </Button>
            </form>
          )
        ) : (
          <span className="text-[13px]">
            <Placeholder chars={8} />
          </span>
        )}
      </td>
    </tr>
  );
}

/** Why the last download gave no file (`?download=`), drawn on the server as the cart's notice. */
export function DownloadNotice({ refusal, t }: { refusal: DownloadRefusal; t: Translate }) {
  return (
    <div
      role="status"
      data-slot="download-notice"
      className="flex items-start gap-2 rounded-lg bg-[color-mix(in_oklab,var(--warning)_10%,var(--background))] px-3 py-2.5 text-[13px] leading-[18px] text-warning"
    >
      <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
      <span>{t(`accountPages.${REFUSALS[refusal]}`)}</span>
    </div>
  );
}

/** No purchased files: the orders page's empty box. */
function DownloadsEmpty({ t }: { t: Translate }) {
  return (
    <div
      data-slot="downloads-empty"
      className="flex flex-col items-start gap-3 border bg-card px-6 py-8"
    >
      <DownloadIcon aria-hidden="true" className="size-6" />
      <h2 className="heading m-0 text-[20px] leading-7 wrap-label">
        {t("accountPages.downloadsEmptyTitle")}
      </h2>
      <p className="m-0 text-muted-foreground">{t("accountPages.downloadsEmptyBody")}</p>
      <Link href="/" className={buttonVariants({ variant: "secondary" })}>
        {t("accountPages.startShopping")}
      </Link>
    </div>
  );
}

export function DownloadsView({
  downloads,
  t,
  locale,
}: {
  downloads: readonly PurchasedDownload[] | null;
  t: Translate;
  locale: string;
}) {
  if (downloads && downloads.length === 0) return <DownloadsEmpty t={t} />;
  const rows: readonly (PurchasedDownload | null)[] =
    downloads ?? Array.from({ length: PLACEHOLDER_ROWS }, () => null);
  return (
    <div
      data-slot="downloads"
      aria-busy={downloads ? undefined : true}
      className="relative overflow-x-auto border"
    >
      <table className="w-full min-w-224 table-fixed border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs leading-5 text-muted-foreground">
            <th scope="col" className={`${HEAD} w-30`}>
              {t("accountPages.colOrder")}
            </th>
            <th scope="col" className={`${HEAD} w-32`}>
              {t("accountPages.colDate")}
            </th>
            <th scope="col" className={HEAD}>
              {t("accountPages.colProduct")}
            </th>
            <th scope="col" className={`${HEAD} w-44`}>
              {t("accountPages.colStatus")}
            </th>
            <th scope="col" className={`${HEAD} w-32 text-right`}>
              {t("accountPages.colRemaining")}
            </th>
            <th scope="col" className="w-32 px-3 py-2.5">
              <span className="sr-only">{t("accountPages.colActions")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((download, index) => (
            <Row
              key={download ? `${download.order}-${download.key ?? index}` : index}
              download={download}
              t={t}
              locale={locale}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
