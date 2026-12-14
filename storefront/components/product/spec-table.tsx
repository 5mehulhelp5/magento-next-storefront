import { Placeholder, placeholderWidth } from "@/components/ui/placeholder";
import { labelAttributes } from "@/lib/catalog/product";
import { getProductAttributeMetadata } from "@/lib/catalog/server";
import type { ProductAttribute, ProductAttributeInput } from "@/lib/catalog/types";
import { formatDate } from "@/lib/format/date";
import { SanitizedHtml } from "@/lib/html/sanitized-html";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";

/**
 * The product's details: the spec table with its caption, labelled from the attribute metadata.
 * Rendered inside a hole: the metadata is its own Magento call, so its failure degrades only this
 * section (spec 00, rule 21). Nothing when no attribute has a value to show.
 */
export async function ProductDetails({
  store,
  attributes,
  locale,
}: {
  store: StoreContext;
  attributes: readonly ProductAttributeInput[];
  locale: string;
}) {
  const rows = labelAttributes(attributes, await getProductAttributeMetadata(store));
  if (rows.length === 0) return null;
  return <ProductDetailsView rows={rows} locale={locale} t={translator(locale)} />;
}

/**
 * The details section around the spec table. Without the labelled rows (`rows` a number: one per
 * attribute with a value, before the metadata says which are shown), it is the hole's placeholder
 * while the metadata is read (D-113): the caption, and that many rows of placeholder text.
 */
export function ProductDetailsView({
  rows,
  locale,
  t,
}: {
  rows: readonly ProductAttribute[] | number;
  locale: string;
  t: Translate;
}) {
  return (
    <section
      aria-busy={typeof rows === "number" ? true : undefined}
      data-slot="product-details"
      className="flex min-w-0 flex-col gap-3"
    >
      <SpecTable caption={t("product.details")} attributes={rows} locale={locale} t={t} />
    </section>
  );
}

/**
 * The spec table (spec 07, SpecTable; the design system's `nl-spec`): the attributes Magento
 * marks visible on the storefront, label left, value right, between hairlines, under its caption.
 */
export function SpecTable({
  caption,
  attributes,
  locale,
  t,
}: {
  caption: string;
  /** The rows, or how many placeholder rows to draw. */
  attributes: readonly ProductAttribute[] | number;
  locale: string;
  t: Translate;
}) {
  const list = new Intl.ListFormat(locale, { type: "unit" });
  const rows =
    typeof attributes === "number"
      ? Array.from({ length: attributes }, (_, index) => ({ code: `${index}`, attribute: null }))
      : attributes.map((attribute) => ({ code: attribute.code, attribute }));
  return (
    <table
      data-slot="spec-table"
      className="w-full border-collapse text-[13px] leading-[18px] [&_td]:border-t [&_td]:py-[7px] [&_th]:border-t [&_th]:py-[7px] [&_tr:last-child>*]:border-b"
    >
      <caption className="heading pb-2 text-left text-base leading-6">{caption}</caption>
      <tbody>
        {rows.map(({ code, attribute }, index) => (
          <tr key={code} data-attribute={attribute ? code : undefined}>
            <th
              scope="row"
              className="w-2/5 pr-3 text-left align-top font-normal text-muted-foreground wrap-label"
            >
              {attribute ? attribute.label : <Placeholder chars={placeholderWidth(index)} />}
            </th>
            <td className="text-left align-top text-foreground wrap-label">
              {attribute ? (
                <AttributeValue attribute={attribute} list={list} locale={locale} t={t} />
              ) : (
                <Placeholder chars={placeholderWidth(index + 2)} />
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AttributeValue({
  attribute: { value },
  list,
  locale,
  t,
}: {
  attribute: ProductAttribute;
  list: Intl.ListFormat;
  locale: string;
  t: Translate;
}) {
  switch (value.kind) {
    case "options":
      return list.format(value.labels);
    case "html":
      return <SanitizedHtml html={value.html} />;
    case "boolean":
      return t(value.value ? "product.yes" : "product.no");
    case "date":
      return formatDate(value.date, locale);
  }
}
