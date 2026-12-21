"use client";

import "@/components/editor/no-eval";

import { Puck } from "@puckeditor/core";
import type { Config, Data } from "@puckeditor/core";
import "@puckeditor/core/no-external.css";
import { useState } from "react";

import {
  categoryPickerField,
  imageField,
  linkField,
  productPickerField,
  useMediaOrigin,
  videoField,
} from "@/blocks/fields/editor";
import { cmsImageSrc } from "@/blocks/fields/schema";
import type { CategoryRef, CmsImage, CmsLink, CmsVideo, ProductRef } from "@/blocks/fields/schema";
import { MediaOriginProvider } from "@/components/editor/fields/media-origin";

type FieldsTestProps = {
  products: ProductRef[];
  categories: CategoryRef[];
  link: CmsLink | null;
  image: CmsImage | null;
  video: CmsVideo | null;
};

/** The test block's editor render: what it shows comes from the stored references only. */
function FieldsTestView({ products, categories, link, image }: FieldsTestProps) {
  const mediaOrigin = useMediaOrigin();
  return (
    <section data-block="fields-test" className="flex flex-col gap-2 p-4">
      <ul data-slot="products">
        {products.map((p) => (
          <li key={p.sku}>{p.name}</li>
        ))}
      </ul>
      <ul data-slot="categories">
        {categories.map((c) => (
          <li key={c.uid}>{c.name}</li>
        ))}
      </ul>
      <p data-slot="link">{link?.kind ?? "none"}</p>
      {image ? (
        // oxlint-disable-next-line nextjs/no-img-element -- a test page
        <img
          src={cmsImageSrc(mediaOrigin, image.path)}
          alt={image.alt}
          width={image.width}
          height={image.height}
        />
      ) : null}
    </section>
  );
}

const config: Config<{ FieldsTest: FieldsTestProps }> = {
  components: {
    FieldsTest: {
      label: "Fields test",
      fields: {
        products: productPickerField({ label: "Products" }),
        categories: categoryPickerField({ label: "Categories", max: 3 }),
        link: linkField({ label: "Link" }),
        image: imageField({ label: "Image" }),
        video: videoField({ label: "Video" }),
      },
      defaultProps: { products: [], categories: [], link: null, image: null, video: null },
      render: (props) => <FieldsTestView {...props} />,
    },
  },
};

const INITIAL: Data = {
  root: { props: {} },
  content: [
    {
      type: "FieldsTest",
      props: {
        id: "fields-1",
        products: [],
        categories: [],
        link: null,
        image: null,
        video: null,
      },
    },
  ],
};

export function FieldsCanvas({ mediaOrigin }: { mediaOrigin: string }) {
  const [data, setData] = useState<Data>(INITIAL);
  return (
    <MediaOriginProvider origin={mediaOrigin}>
      <div className="h-[48rem]">
        <Puck
          config={config as Config}
          data={INITIAL}
          onChange={setData}
          height="100%"
          ui={{ itemSelector: { index: 0, zone: "root:default-zone" } }}
        />
      </div>
      <output data-testid="puck-data" className="block text-xs break-all">
        {JSON.stringify(data)}
      </output>
    </MediaOriginProvider>
  );
}
