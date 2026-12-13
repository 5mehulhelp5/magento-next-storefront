# Shubo_Downloads

A customer's purchased downloadable links for the headless storefront (#441, D-177; spec 05 section 5, spec 03 section 4.1). Magento's own purchased-link download, `/downloadable/download/link/id/<hash>/` (`Magento\Downloadable\Controller\Download\Link`), serves a link that is not shareable only to the customer of Magento's frontend PHP session; the storefront signs customers in with a GraphQL token, so it could not pass that path through (D-146).

## The download endpoint

`POST /shubo-downloads/link/download` (a frontend controller, `Controller/Link/Download.php`), form field `id` = the link's key (`link_hash`), header `Authorization: Bearer <customer token>`, and `___store=<code>` for the store view. Behind the API host's origin-secret check like every Magento path; the storefront's route handler `/account/downloads/file/<key>` is its only caller.

- **The token** (`Model/CustomerToken.php`) is read and validated as Magento's web API does (`UserTokenReaderInterface`, then `UserTokenValidatorInterface`, so an expired or revoked token is refused); only a customer's token counts. No token, or one Magento does not take: **401**.
- **The link** (`Model/PurchasedLinks.php`, `Model/LinkAccess.php`) is loaded by its key as core loads it, with core's rules (2.4.9 `Link::execute()`): another customer's link, a guest order's link or an unknown key is **404** (one answer, so it does not tell them apart); `pending`, `pending_payment` or `payment_review` (the order item not yet in the state the store's "Order Item Status to Enable Downloads" names, invoiced by default) is **403** with `X-Shubo-Download-Refused: pending`; `expired`, or `available` with no downloads left, is **403** `expired`; any other status **403** `unavailable`. Unlike core, a *shareable* link also needs its owner's token: the storefront lists only the customer's own links.
- **The file** (`Model/LinkDownload.php`) goes through Magento's own download helper (`Magento\Downloadable\Helper\Download`): a file link's file under `pub/media/downloadable/files/links`, or a URL link's URL, which Magento reads and passes on, as its own page does (the storefront never sees the URL). Answered with Magento's content type and length, `Content-Disposition: attachment; filename="…"` (always an attachment, where core follows the store's "Use Content-Disposition" setting), `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`. A link whose file cannot be opened is **503**, logged.
- **The count** is core's, line for line: after the whole body is written, `number_of_downloads_used` goes up by one, and a link with a limit becomes `expired` with its last download. Then the controller ends with `exit(0)`, as core's does, so nothing is sent after the file. A download cut off before its end is not counted (PHP stops the request when the client goes).
- A **POST**: it counts a download, and Varnish passes every POST (a GET would be hashed). No form key: a server calls it with the customer's token, and no cookie authenticates anything here.

## `customerDownloadableProducts`

`etc/schema.graphqls` adds `title` (the product's name as ordered), `link_title` and `link_hash` to `CustomerDownloadableProduct`. Core's resolver keeps five columns of the purchased rows; `Plugin/PurchasedLinkFields.php` (an after plugin, graphql area) reads the same rows with core's own query (`GetPurchasedDownloadableProducts`) and finds each item's row by the `download_url` core built from it, built the same way. Core leaves out links of `pending_payment` and `payment_review`; a `pending` link (an order not yet invoiced) is listed.

## Tests

`Test/Unit` (the access rules, the token), `Test/Integration/PurchasedDownloadsTest.php` (another customer's link, a guest and a revoked token, no downloads left, an order not yet paid, an unknown key, the owner's file streamed and counted, the last download expiring the link), `Test/Integration/PurchasedLinkFieldsTest.php` (the GraphQL fields). The storefront's browser test `tests/e2e/magento/downloads.spec.ts` downloads through the whole chain against local Magento, with `Shubo_E2eFixtures`' `orders/place-download`.
