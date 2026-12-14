"use client";

import { Fragment } from "react";

import { optionPriceText } from "@/components/product/option-parts";
import { useChoice } from "@/components/product/purchase-choice";
import { useTranslator } from "@/components/shell/locale-provider";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { DownloadableChoice } from "@/lib/catalog/product-choice";
import type { DownloadableOptions, OptionPrice } from "@/lib/catalog/types";
import type { MoneyFormat } from "@/lib/format/money";

/**
 * A downloadable product's links (spec 03, section 4.1), as the downloadable board draws them:
 * checkboxes with Magento's per-link prices at the row's end when the links are bought separately,
 * otherwise the list of what the product includes; then its samples, each a link to the file the
 * storefront streams from Magento (D-145). `prices` is null until the price entry is read.
 */
export function DownloadableOptionsForm({
  options,
  prices,
  money,
}: {
  options: DownloadableOptions;
  prices: readonly OptionPrice[] | null;
  money: MoneyFormat | null;
}) {
  const t = useTranslator();
  const [choice, setChoice] = useChoice<DownloadableChoice>();
  const chosen = new Set(choice);
  const title = options.title || t("product.downloadsIncluded");
  return (
    <div data-slot="product-options" data-kind="downloadable" className="flex flex-col gap-[18px]">
      {options.separately ? (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-sm leading-5 font-medium">{title}</legend>
          {options.links.map((link) => {
            const price = optionPriceText(
              prices?.find((entry) => entry.uid === link.uid) ?? null,
              money,
              t,
            );
            return (
              <div key={link.uid} className="flex items-center justify-between gap-3">
                <Label variant="choice" data-slot="option-value" data-value={link.uid}>
                  <Checkbox
                    name="links"
                    value={link.uid}
                    checked={chosen.has(link.uid)}
                    onChange={(event) => {
                      const { checked } = event.target;
                      setChoice((current) =>
                        checked
                          ? [...current, link.uid]
                          : current.filter((uid) => uid !== link.uid),
                      );
                    }}
                  />
                  <span>{link.title}</span>
                </Label>
                {price && (
                  <span data-slot="option-price" className="figure text-sm">
                    {price}
                  </span>
                )}
              </div>
            );
          })}
        </fieldset>
      ) : (
        <section className="flex flex-col gap-1.5 text-sm">
          <h2 className="leading-5 font-medium">{title}</h2>
          <ul data-slot="downloadable-links" className="ml-5 list-disc">
            {options.links.map((link) => (
              <li key={link.uid}>{link.title}</li>
            ))}
          </ul>
        </section>
      )}
      {options.samples.length > 0 && (
        <section className="flex flex-col gap-1.5 text-sm">
          <h2 className="leading-5 font-medium">{t("product.samples")}</h2>
          <p data-slot="downloadable-samples" className="text-muted-foreground">
            {options.samples.map((sample, index) => (
              // Titles need not be unique; the order is Magento's and fixed.
              <Fragment key={`${index}-${sample.title}`}>
                {index > 0 && " · "}
                {sample.path ? (
                  // A file, not a page: a plain anchor that downloads it, never prefetched. Not
                  // `textLinkVariants()`: in the muted line's colour, turning `foreground` on hover
                  // rather than thickening its line (#537); its focus is the design system's ring
                  // (#566).
                  <a
                    href={sample.path}
                    download
                    data-slot="downloadable-sample"
                    className="underline underline-offset-3 outline-none hover:text-foreground focus-visible:focus-ring"
                  >
                    {sample.title}
                  </a>
                ) : (
                  sample.title
                )}
              </Fragment>
            ))}
          </p>
        </section>
      )}
    </div>
  );
}
