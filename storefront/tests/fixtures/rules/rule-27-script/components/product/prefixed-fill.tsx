export function PricePlaceholders() {
  return (
    <p>
      <span aria-hidden="true" className="inline-block h-4 w-16 md:bg-muted" />
      <span aria-hidden="true" className="inline-block h-4 w-16 !bg-muted" />
      <span aria-hidden="true" className="inline-block h-4 w-16 bg-muted!" />
    </p>
  );
}
