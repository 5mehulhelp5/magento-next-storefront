import type { Metadata } from "next";
import { CircleCheckIcon } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";

import { PLACEHOLDER_PARAM } from "@/components/shell/static-params";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import { ORDER_NUMBER } from "@/lib/customer/limits";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The order confirmation's stub (spec 06 section 7): the placement's redirect target, showing the
// number from the address only. P6-9 builds the page (the order for a guest with its cookie, a
// customer's by number); until then nothing here reads the session or Magento.

/** The static shell is prerendered for the placeholder alone; the number is read in its hole. */
export function generateStaticParams() {
  return [{ number: PLACEHOLDER_PARAM }];
}

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("checkout.confirmationTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

/** The number from the address, when it is one Magento could have made; nothing otherwise. */
async function OrderNumber({
  params,
  t,
}: {
  params: PageProps<"/[store]/checkout/confirmation/[number]">["params"];
  t: Translate;
}) {
  // Read at request time, as P6-9's page reads the visitor's order: one shell for every number,
  // never a page kept per number.
  await connection();
  const { number } = await params;
  if (number === PLACEHOLDER_PARAM || !ORDER_NUMBER.test(number)) return null;
  const [before, after] = t("checkout.confirmationNumber", { number: "\u0000" }).split("\u0000");
  return (
    <p className="m-0 text-base">
      {before}
      <span className="figure font-medium">{number}</span>
      {after}
    </p>
  );
}

export default async function ConfirmationPage({
  params,
}: PageProps<"/[store]/checkout/confirmation/[number]">) {
  const t = translator(await storeLocale(await storeFromRootParams()));
  return (
    <main
      data-template="confirmation"
      className="mx-auto flex w-full max-w-240 flex-col gap-8 px-4 pt-10 pb-16 md:px-8"
    >
      {/* The Confirmation boards' header, as far as the stub knows: no name or address yet. */}
      <header className="flex flex-col gap-3">
        <span className="inline-flex items-center gap-2 font-medium text-success">
          <CircleCheckIcon aria-hidden="true" className="size-5" />
          {t("checkout.confirmationPlaced")}
        </span>
        <h1 className="heading text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
          {t("checkout.confirmationTitle")}
        </h1>
        <Suspense fallback={null}>
          <OrderNumber params={params} t={t} />
        </Suspense>
      </header>
    </main>
  );
}
