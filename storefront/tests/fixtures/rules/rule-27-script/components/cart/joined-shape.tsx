import { cn } from "cn";

export function TotalPlaceholder({ wide }: { wide: boolean }) {
  return <div aria-hidden="true" className={cn("h-3 rounded-sm bg-muted", wide && "w-24")} />;
}
