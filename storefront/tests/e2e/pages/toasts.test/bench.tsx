"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetCloseButton, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ModalToastRegion, PageToaster, notify } from "@/components/ui/toast";

let count = 0;

export function ToastBench() {
  const [open, setOpen] = useState(false);
  const [undone, setUndone] = useState(0);
  return (
    <PageToaster closeLabel="Close" regionLabel="Notifications">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Button
          data-test="timed"
          onClick={() => notify({ tone: "success", title: "Saved", confirms: "elsewhere" })}
        >
          Timed success
        </Button>
        <Button
          data-test="only"
          onClick={() => notify({ tone: "success", title: "Sent", confirms: "only" })}
        >
          Only confirmation
        </Button>
        <Button
          data-test="error"
          onClick={() => notify({ tone: "error", title: `Refused ${++count}` })}
        >
          Error
        </Button>
        <Button
          data-test="same"
          onClick={() =>
            notify({
              tone: "success",
              title: `Added ${++count}`,
              confirms: "elsewhere",
              id: "cart-added",
            })
          }
        >
          Same id
        </Button>
        <Button
          data-test="undo"
          onClick={() =>
            notify({
              tone: "success",
              title: "Removed from your wishlist",
              confirms: "elsewhere",
              action: { label: "Undo", onClick: () => setUndone((n) => n + 1) },
            })
          }
        >
          With action
        </Button>
        <Button data-test="open" onClick={() => setOpen(true)}>
          Open sheet
        </Button>
        <output data-test="undone">{undone}</output>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" data-test="sheet" className="data-[side=right]:border-l-0">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <SheetTitle>Sheet</SheetTitle>
            <SheetCloseButton label="Close sheet" className="ml-auto" />
          </div>
          <ModalToastRegion closeLabel="Close" regionLabel="Notifications" />
          {/* Below the region, which sits over the top of the content. */}
          <div className="mt-60 p-4">
            <Button
              data-test="sheet-error"
              onClick={() => notify({ tone: "error", title: `Refused ${++count}` })}
            >
              Error in the sheet
            </Button>
            <Button
              data-test="sheet-timed"
              onClick={() => notify({ tone: "success", title: "Added", confirms: "elsewhere" })}
            >
              Success in the sheet
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </PageToaster>
  );
}
