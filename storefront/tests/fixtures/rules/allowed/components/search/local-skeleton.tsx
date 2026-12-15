// A component of this file that happens to be called Skeleton is not the primitive, and a fill that
// shows only on interaction is a control's state: neither is a placeholder shape (rule 27).
function Skeleton({ className }: { className: string }) {
  return <p className={className} />;
}

export function Local() {
  return (
    <div>
      <Skeleton className="h-5 w-24" />
      <span aria-hidden="true" className="inline-block h-4 w-4 focus-visible:bg-muted" />
      <span aria-hidden="true" className="inline-block h-4 w-4 group-hover:bg-muted" />
    </div>
  );
}
