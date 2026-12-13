// The customer's purchased downloads (spec 05 section 5, D-177, D-178).

/**
 * Magento's state of a purchased link: `available` (the order is invoiced), `pending` (not yet),
 * `expired` (no downloads left), or any other status Magento gives, shown as unavailable.
 */
export type PurchasedLinkStatus = "available" | "pending" | "expired" | "unavailable";

/** One purchased link of `customerDownloadableProducts`, as the account's downloads page lists it. */
export type PurchasedDownload = {
  /** The order's number, which links to the order's page. */
  readonly order: string;
  /** The day of the purchase, `YYYY-MM-DD`, or null when Magento gave none. */
  readonly date: string | null;
  /** The product's name as ordered. */
  readonly title: string;
  /** The link's title, when the product has one apart from its name. */
  readonly linkTitle: string | null;
  readonly status: PurchasedLinkStatus;
  /** Downloads left; null for no limit. */
  readonly remaining: number | null;
  /** The link's key, which the storefront's download route takes; null when Magento gave none. */
  readonly key: string | null;
};

/**
 * Why a download gave no file, as the page's notice says (`?download=`); `elsewhere` is a POST from
 * another site's page, or one without an `Origin` (D-177).
 */
export type DownloadRefusal =
  | "missing"
  | "pending"
  | "expired"
  | "unavailable"
  | "failed"
  | "elsewhere";
