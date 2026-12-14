"use client";

import { PlusIcon } from "lucide-react";
import { Image } from "@/components/ui/image";
import { lazy, Suspense, useId, useRef, useState, ViewTransition } from "react";
import type { SyntheticEvent } from "react";

import { IMAGE_MORPH } from "@/components/listing/image-morph";
import { useMorphTarget } from "@/components/listing/image-morph-context";
import { useConfigurableOptions, useSelection } from "@/components/product/product-selection";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import type { CatalogImage, ConfigurableOptions } from "@/lib/catalog/types";
import { selectionImage } from "@/lib/catalog/variant-selection";
import { IMAGE_SIZES } from "@/lib/image/sizes";
import { sameImageFile } from "@/lib/image/url";

// The full-screen view's code loads on its first open (spec 11 section 1.1), never with the page:
// React.lazy, not next/dynamic, as nothing of it is in the server's HTML (spec 00 section 3.1).
const FullScreenGallery = lazy(() => import("@/components/product/full-screen-gallery"));

const SLOT = "relative block aspect-[4/5] bg-muted";

/** The stand-in's load handler: only so that React does not hold a commit for it. */
function interimLoaded(_event: SyntheticEvent<HTMLImageElement>) {}

/**
 * The product gallery as the Product boards draw it: the main image, which opens the full-screen
 * view (as does the outline button on its corner), and under it a row of six thumbnails that
 * choose the main image. The first image is the page's one preloaded image (spec 03, section 1);
 * the thumbnails are small. A configurable product's chosen variant puts its own image first
 * (spec 03, section 4), from the variant matrix in the page.
 *
 * Its own boundary: React outlines a finished boundary of over 500 bytes once the document has
 * passed 12.8 KB (react-dom's progressiveChunkSize). The srcsets alone exceed that, so without it
 * the product's name and price would be outlined with the images. The fallback is the gallery
 * with nothing chosen, which the static shell shows; the selection is read in the browser.
 *
 * `morph` is the view transition name the product card's image shares with the main image (spec 07
 * section 8): only the gallery with nothing chosen carries it, which is what a card's link opens.
 */
export function ProductGallery({
  images,
  label,
  name,
  morph,
}: {
  images: readonly CatalogImage[];
  label: string;
  name: string;
  morph: string;
}) {
  const options = useConfigurableOptions();
  const shell = (
    <GalleryView images={images} label={label} name={name} preloadFirst morph={morph} />
  );
  if (!options) {
    return (
      <Suspense
        fallback={
          <GalleryView images={images} label={label} name={name} preloadFirst={false} pending />
        }
      >
        {shell}
      </Suspense>
    );
  }
  return (
    <Suspense fallback={shell}>
      <VariantGallery images={images} label={label} name={name} options={options} morph={morph} />
    </Suspense>
  );
}

function VariantGallery({
  images,
  label,
  name,
  options,
  morph,
}: {
  images: readonly CatalogImage[];
  label: string;
  name: string;
  options: ConfigurableOptions;
  morph: string;
}) {
  const lead = selectionImage(options, useSelection());
  if (!lead) {
    return <GalleryView images={images} label={label} name={name} preloadFirst morph={morph} />;
  }
  return (
    <GalleryView
      key={lead.url}
      images={[lead, ...images.slice(1).filter((image) => image.url !== lead.url)]}
      label={label}
      name={name}
      preloadFirst={false}
    />
  );
}

/**
 * The main image and the thumbnails. `preloadFirst` makes the first the page's preloaded image. A
 * chosen variant's image is loaded eagerly but without high priority and inside a `<picture>`, so
 * React does not preload it when the selection is rendered on the server: the page keeps exactly
 * one preload.
 * `pending`: the boundary's fallback until the gallery's chunk arrives, the same boxes with no
 * image in them (D-113), so its srcsets are not sent twice.
 * `morph`: the main image's view transition name. Only when this view renders for the card's
 * morph (`useMorphTarget`) does it wrap the image in a `<ViewTransition>`; otherwise it renders
 * none, since React starts a view transition for any navigation that mounts one.
 */
export function GalleryView({
  images,
  label,
  name,
  preloadFirst,
  pending = false,
  morph,
}: {
  images: readonly CatalogImage[];
  label: string;
  name: string;
  preloadFirst: boolean;
  pending?: boolean;
  morph?: string;
}) {
  const t = useTranslator();
  // The buttons are named by what they do; each describes its image by Magento's label, which a
  // button's name would otherwise hide (its image is presentational inside it).
  const describe = useId();
  const [current, setCurrent] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const target = useMorphTarget(pending ? undefined : morph);
  const joins = target !== null;
  // Whether the main image's own file has loaded: until then, after the card's morph, the card's
  // picture stands in for it (#544, D-190).
  const [loaded, setLoaded] = useState(false);
  const image = images[current] ?? images[0];
  if (!image) {
    // No image at all: the main image's place, empty.
    return (
      <section
        aria-label={label}
        data-slot="product-gallery"
        className="flex min-w-0 flex-col gap-2"
      >
        <span data-slot="gallery-image" className={SLOT} />
      </section>
    );
  }
  const open = (button: HTMLButtonElement) => {
    opener.current = button;
    setViewer(current);
  };
  // The card's picture, already in the browser's cache, shown at once in place of the main image
  // while its own (larger) file loads, so the box is never empty after the morph; it goes once that
  // file has loaded. First in the box, so the morph sees a decoded image.
  // Only when the card's picture is the gallery's first image: a product's `small_image` (the card's)
  // can be another picture than its base image (the gallery's first), and then the gallery shows its
  // own as before rather than swap pictures.
  const sameFile =
    target?.image != null && images[0] !== undefined && sameImageFile(target.image, images[0].url);
  const interim = !pending && current === 0 && !loaded && sameFile ? (target?.from ?? null) : null;
  const main = (
    <span data-slot="gallery-image" className={SLOT}>
      {interim && (
        // oxlint-disable-next-line nextjs/no-img-element -- the card's exact URL as the browser chose it from its srcset, not an image to build a srcset for (#544, D-190)
        <img
          src={interim}
          alt=""
          aria-hidden="true"
          data-slot="gallery-interim"
          className="absolute inset-0 size-full object-cover"
          // A load handler, as every shop image has (`components/ui/image.tsx`): React DOM holds a
          // navigation's commit until an eager <img> without one decodes.
          onLoad={interimLoaded}
        />
      )}
      {!pending && (
        // React's server renderer adds a preload hint for every eager <img> outside a <picture>:
        // a chosen variant's image, rendered for the request, would be a second preload (spec 03
        // section 1, #444, D-149). The preloaded image keeps the one its own preload() sends.
        <picture>
          <Image
            src={image.url}
            alt={image.label}
            fill
            sizes={IMAGE_SIZES.gallery}
            preload={preloadFirst && current === 0}
            loading={!preloadFirst && current === 0 ? "eager" : undefined}
            fetchPriority={preloadFirst && current === 0 ? "high" : undefined}
            // Only the first image's file ends the stand-in: a thumbnail chosen meanwhile is not it.
            // Its `load` comes before its decode (the image decodes off the main thread), so the
            // stand-in goes only once it has decoded: removed at `load`, the box showed one frame
            // with neither picture (#606). A rejected decode() ends it too: the file has loaded, and
            // a browser also rejects for an image that still paints (its request changed, say).
            onLoad={
              current === 0
                ? (event) => {
                    const end = () => setLoaded(true);
                    event.currentTarget.decode().then(end, end);
                  }
                : undefined
            }
            className={interim ? "object-cover opacity-0" : "object-cover"}
          />
        </picture>
      )}
    </span>
  );
  return (
    <section
      aria-label={label}
      aria-busy={pending || undefined}
      data-slot="product-gallery"
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="relative">
        <button
          // primitive-exception: the main image is the control that opens the full-screen gallery; an image, not a button's look
          type="button"
          aria-label={t("product.viewFullScreen")}
          aria-describedby={`${describe}-main`}
          onClick={(event) => open(event.currentTarget)}
          className="block w-full cursor-zoom-in outline-none focus-visible:focus-ring"
        >
          {joins ? (
            // Pairs only with the armed card of the same name, under the card's class (`share`).
            <ViewTransition name={morph} share={IMAGE_MORPH} default="none">
              {main}
            </ViewTransition>
          ) : (
            main
          )}
        </button>
        <span id={`${describe}-main`} className="sr-only">
          {image.label}
        </span>
        <span className="absolute top-3 right-3">
          <button
            type="button"
            data-slot="gallery-open"
            aria-label={t("product.viewFullScreen")}
            onClick={(event) => open(event.currentTarget)}
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <PlusIcon aria-hidden="true" className="size-4" />
          </button>
        </span>
      </div>
      {images.length > 1 && (
        <ul data-slot="gallery-thumbs" className="grid grid-cols-6 gap-2">
          {images.map((thumb, index) => (
            <li key={thumb.url}>
              <button
                // primitive-exception: a thumbnail image with the current one's 2 px edge, not a button's look
                type="button"
                aria-label={t("product.imageOf", { index: index + 1, count: images.length })}
                aria-current={index === current ? "true" : undefined}
                aria-describedby={`${describe}-${index}`}
                onClick={() => setCurrent(index)}
                className={
                  index === current
                    ? "block w-full border-2 border-foreground outline-none focus-visible:focus-ring"
                    : "block w-full border border-border transition-[border-color] outline-none hover:border-foreground focus-visible:focus-ring"
                }
              >
                <span
                  data-slot="gallery-thumb"
                  className="relative flex aspect-[4/5] flex-col items-center justify-center gap-0.5 bg-muted"
                >
                  {!pending && (
                    <Image
                      src={thumb.url}
                      alt=""
                      fill
                      sizes={IMAGE_SIZES.thumb}
                      className="object-cover"
                    />
                  )}
                </span>
              </button>
              <span id={`${describe}-${index}`} className="sr-only">
                {thumb.label}
              </span>
            </li>
          ))}
        </ul>
      )}
      {viewer !== null && (
        <Suspense fallback={null}>
          <FullScreenGallery
            images={images}
            initial={viewer}
            name={name}
            onClose={(index) => {
              setViewer(null);
              setCurrent(index);
            }}
            finalFocus={opener}
          />
        </Suspense>
      )}
    </section>
  );
}
