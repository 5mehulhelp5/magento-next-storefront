"use client";

import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/toast";

export function ToastDemo({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  return (
    <Button
      variant="outline"
      onClick={() => notify({ tone: "success", title, description, confirms: "elsewhere" })}
    >
      {label}
    </Button>
  );
}
