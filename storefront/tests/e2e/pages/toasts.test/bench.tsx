"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetCloseButton, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useNotify } from "@/components/ui/toaster";

let count = 0;

/** The board toasts' titles, from the catalogue on the server (a client import would ship all of it). */
type BoardTitles = { wishlist: string; password: string; details: string };

export function ToastBench({ board }: { board: BoardTitles }) {
  const [open, setOpen] = useState(false);
  const [undone, setUndone] = useState(0);
  const notify = useNotify();
  return (
    <>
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
        <Button
          data-test="board"
          onClick={() => {
            // The Toasts boards' three (design/manifest.ts), oldest first; none times out, so the
            // picture holds still (the details' toast closes after 6 s on the profile page).
            notify({
              tone: "error",
              title: board.wishlist,
              id: "wishlist-refused",
            });
            notify({ tone: "success", title: board.password, confirms: "only" });
            notify({ tone: "success", title: board.details, confirms: "only" });
          }}
        >
          Board toasts
        </Button>
        <Button
          data-test="board-wishlist"
          onClick={() => notify({ tone: "error", title: board.wishlist, id: "wishlist-refused" })}
        >
          Wishlist refused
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
          <div className="p-4">
            <Button
              data-test="sheet-error"
              onClick={() => notify({ tone: "error", title: `Refused ${++count}` })}
            >
              Error in the sheet
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
