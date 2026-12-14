import type { Metadata } from "next";

import { CMS_PAGE_MAIN, PAGE_HEADING } from "@/components/cms/layout";
import { ContactDetails } from "@/components/contact/contact-details";
import { ContactForm } from "@/components/contact/contact-form";
import { BreadcrumbTrail } from "@/components/ui/breadcrumb";
import { getSlotBlock } from "@/lib/cms/server";
import { SLOTS } from "@/lib/cms/slots";
import { translator } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The contact page (spec 05 section 7; the Contact board, P5-9; D-138): a code-owned route, fully
// static. The form is the visitor's and sends through a Server Action; the shop's own details are the
// global slot `storefront-contact` (D-139). Nothing here reads the request.

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  const t = translator(site.locale);
  return pageMetadata(site, {
    title: t("contactPage.title"),
    description: t("contactPage.description"),
    path: "/contact",
  });
}

export default async function ContactPage() {
  const store = await storeFromRootParams();
  const [locale, details] = await Promise.all([
    storeLocale(store),
    getSlotBlock(store, SLOTS.contact),
  ]);
  const t = translator(locale);
  return (
    <main data-template="contact" className={CMS_PAGE_MAIN}>
      <BreadcrumbTrail
        label={t("cms.breadcrumb")}
        home={t("header.home")}
        crumbs={[]}
        current={t("contactPage.title")}
      />
      <div className="flex flex-wrap items-start gap-x-16 gap-y-8">
        <section
          data-slot="contact"
          className="flex max-w-160 min-w-0 flex-[1_1_480px] flex-col gap-4"
        >
          <h1 className={PAGE_HEADING}>{t("contactPage.title")}</h1>
          <p className="m-0">{t("contactPage.intro")}</p>
          <ContactForm />
        </section>
        <ContactDetails block={details} title={t("contactPage.detailsTitle")} />
      </div>
    </main>
  );
}
