"use client";

import { Button } from "@/components/ui/button";
import { useNotify } from "@/components/ui/toaster";

export function ToastDemo({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  const notify = useNotify();
  return (
    <Button
      variant="outline"
      onClick={() => notify({ tone: "success", title, description, confirms: "elsewhere" })}
    >
      {label}
    </Button>
  );
}
