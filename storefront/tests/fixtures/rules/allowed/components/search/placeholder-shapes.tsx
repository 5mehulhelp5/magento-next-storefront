import { Skeleton } from "@/components/ui/skeleton";

// Image slots, a filled region with content, other fills and a reasoned exception: none is a
// hand-drawn placeholder shape (rule 27).
export function Slots({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <span aria-hidden="true" className="aspect-4/5 w-8 bg-muted" />
      <canvas aria-hidden="true" className="h-10 w-8 bg-muted" />
      <div className="border-b bg-muted px-4 py-2">{children}</div>
      <span aria-hidden="true" className="h-4 w-4 bg-muted/50" />
      <span aria-hidden="true" className="h-4 w-4 hover:bg-muted" />
      <span
        // placeholder-exception: the swatch's colour is unknown, so it shows the muted fill
        aria-hidden="true"
        className="size-3 rounded-full bg-muted"
      />
      <Skeleton />
    </div>
  );
}
