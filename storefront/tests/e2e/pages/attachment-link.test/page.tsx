import { Link } from "@/components/ui/link";

// tests/e2e/navigation-pending.spec.ts (#603): a site-path link to a file the server sends as an
// attachment (a CMS link to a PDF under /media/), with no prefetch so the click waits.
export default function AttachmentLinkFixture() {
  return (
    <main>
      <h1>Attachment</h1>
      <Link href="/media/e2e-attachment.pdf" prefetch="hover">
        The care guide
      </Link>
    </main>
  );
}
