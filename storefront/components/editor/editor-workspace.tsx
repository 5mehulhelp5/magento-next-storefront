"use client";

import "@/components/editor/no-eval";

import type { Data } from "@puckeditor/core";
import { XIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { SCHEMA_VERSION } from "@/blocks/migrations";
import type { EditorMetadata } from "@/blocks/shared/preview.editor";
import { EditorCanvas } from "@/components/editor/editor-canvas";
import type { CanvasPanels } from "@/components/editor/editor-canvas";
import {
  ConflictDialog,
  DropEditsDialog,
  PublishCheckDialog,
} from "@/components/editor/editor-dialogs";
import type { PublishCheck } from "@/components/editor/editor-dialogs";
import { HeaderActionsContext } from "@/components/editor/editor-header";
import type { HeaderActionsValue, SaveState } from "@/components/editor/editor-header";
import { editorTree } from "@/components/editor/editor-tree";
import type { CanvasProblem } from "@/components/editor/editor-tree";
import { RevisionPreview } from "@/components/editor/revision-preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  closeSession,
  discardDraft,
  listRevisions,
  publishDraft,
  readRevision,
  restoreRevision,
  saveDraft,
} from "@/lib/cms/action";
import { previewPath } from "@/lib/cms/entity";
import type {
  EditorDocument,
  EditorEntity,
  EditorFailure,
  EditorRevisionPage,
  EditorRevisionTree,
} from "@/lib/cms/types";
import { en } from "@/messages/en";

// The editor's workspace (spec 04, section 6): the Puck canvas with Save draft and Publish in Puck's
// header, autosave after a pause, the conflict dialog, the check before a publish, revisions with a
// preview, discard and close. The server renders this component in every state at the same place, so
// when an action ends the session (the cookie is cleared and the page renders again without one)
// React keeps its state: the unsaved tree stays.
//
// The tree is kept in a ref, not in state: Puck reports every keystroke, and neither the workspace nor
// Puck should render again for it. It is turned into JSON only when a save runs. Every call to Magento
// runs one after another (`serial`), so an autosave never overlaps a publish or another save.

export type EditorLoadProblem = "expired" | "forbidden" | "rejected" | "failed";

type Notice = { readonly tone: "ok" | "error"; readonly text: string };

/** The pause after the last change before the draft is saved by itself. */
export const AUTOSAVE_DELAY_MS = 2000;

const PROBLEMS: Record<EditorLoadProblem, string> = {
  expired: en.editor.ended,
  forbidden: en.editor.forbidden,
  rejected: en.editor.rejected,
  failed: en.editor.failed,
};

const FAILURES: Record<Exclude<EditorFailure["reason"], "expired" | "conflict">, string> = {
  forbidden: en.editor.denied,
  notFound: en.editor.notFound,
  rejected: en.editor.rejected,
  failed: en.editor.error,
};

/** A tree on the canvas: `key` changes when a document is loaded into it, so Puck starts again. */
type Canvas = { readonly key: number; readonly data: Data; readonly problem: CanvasProblem | null };

function canvasOf(document: EditorDocument, key: number): Canvas {
  return { key, ...editorTree(document.json, document.schemaVersion) };
}

const CANVAS_PROBLEMS: Record<CanvasProblem, string> = {
  unreadable: en.editor.unreadable,
  newer: en.editor.newerSchema,
};

/** How a save ended: stored, nothing to store, or not stored (the reason is shown already). */
type Persisted = "saved" | "clean" | "stopped";

export function EditorWorkspace({
  entity,
  document,
  problem,
  permissions,
  metadata,
}: {
  entity: EditorEntity;
  document: EditorDocument | null;
  problem: EditorLoadProblem | null;
  permissions: readonly string[];
  metadata: EditorMetadata;
}) {
  const [loaded] = useState(document);
  const [canvas, setCanvas] = useState<Canvas | null>(() =>
    document ? canvasOf(document, 0) : null,
  );
  // The canvas's latest tree, the JSON Magento holds as the draft, and Magento's lock version.
  const latest = useRef<Data | null>(canvas?.data ?? null);
  const savedJson = useRef(canvas ? JSON.stringify(canvas.data) : "");
  const lockVersion = useRef(document?.lockVersion ?? 0);
  // Changes since the canvas was loaded, to tell whether the tree changed while a save ran.
  const edits = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set when the editor chose to reload ("load theirs"): the page may go without asking.
  const leaving = useRef(false);
  // The key of the tree on the canvas, and whether Magento holds a draft to publish.
  const canvasKey = useRef(0);
  const hasDraft = useRef(document?.hasUnpublishedChanges ?? false);
  // The command a conflict stopped, which "Overwrite" runs again with Magento's lock version.
  const retry = useRef<() => void>(() => undefined);
  // Puck's side panels as the editor left them, for the canvas mounted again after a discard.
  const panels = useRef<CanvasPanels | null>(null);

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [unpublished, setUnpublished] = useState(document?.hasUnpublishedChanges ?? false);
  const [publishedRevision, setPublishedRevision] = useState(document?.publishedRevision ?? null);
  const [revisions, setRevisions] = useState<EditorRevisionPage | null>(null);
  const [preview, setPreview] = useState<EditorRevisionTree | null>(null);
  const [conflict, setConflict] = useState<number | null>(null);
  const markUnpublished = useCallback((value: boolean) => {
    hasDraft.current = value;
    setUnpublished(value);
  }, []);
  const [check, setCheck] = useState<PublishCheck | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [ended, setEnded] = useState<"expired" | "closed" | null>(null);
  const [pending, startTransition] = useTransition();

  const may = useCallback(
    (action: string) => permissions.includes(`${entity.type}:${action}`),
    [permissions, entity.type],
  );
  // A tree the canvas could not read, or one of a later schema version, is shown but never saved over.
  const savable = canvas !== null && canvas.problem === null && may("edit");
  // Read by the timer's callback, which outlives the render that set it.
  const blocked = useRef(false);
  const isBlocked = !savable || ended !== null || conflict !== null;
  useEffect(() => {
    blocked.current = isBlocked;
  }, [isBlocked]);

  const fail = useCallback((failure: EditorFailure) => {
    if (failure.reason === "expired") {
      setEnded("expired");
      setNotice({ tone: "error", text: en.editor.expired });
    } else if (failure.reason === "conflict") {
      setConflict(failure.lockVersion);
    } else {
      setNotice({ tone: "error", text: FAILURES[failure.reason] });
    }
  }, []);

  /** Runs `step` after every call before it, and returns its result. */
  const serial = useCallback(<T,>(step: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(step, step);
    queue.current = next.catch(() => undefined);
    return next;
  }, []);

  /** Saves the canvas's tree when it differs from Magento's draft. Call it through `serial`. */
  const persist = useCallback(async (): Promise<Persisted> => {
    if (blocked.current || !latest.current) return "stopped";
    const sent = JSON.stringify(latest.current);
    if (sent === savedJson.current) {
      setSaveState("saved");
      return "clean";
    }
    const editsAtSend = edits.current;
    setSaveState("saving");
    try {
      const outcome = await saveDraft({
        ...entity,
        json: sent,
        lockVersion: lockVersion.current,
        schemaVersion: SCHEMA_VERSION,
      });
      if (!outcome.ok) {
        setSaveState("failed");
        fail(outcome);
        return "stopped";
      }
      lockVersion.current = outcome.lockVersion;
      savedJson.current = sent;
      markUnpublished(outcome.hasUnpublishedChanges);
      setSaveState(edits.current === editsAtSend ? "saved" : "unsaved");
      return "saved";
    } catch {
      // No answer from the action at all (the network, or a request the proxy refused).
      setSaveState("failed");
      setNotice({ tone: "error", text: en.editor.error });
      return "stopped";
    }
  }, [entity, fail, markUnpublished]);

  // An autosave's conflict is overwritten by saving again, a publish's by publishing again; both
  // commands are defined below.
  const saveRef = useRef<() => void>(() => undefined);
  const publishRef = useRef<(acceptWarnings: boolean) => void>(() => undefined);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      if (blocked.current) return;
      retry.current = () => saveRef.current();
      void serial(persist);
    }, AUTOSAVE_DELAY_MS);
  }, [serial, persist]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Puck calls this for every change of the tree; it must stay the same function (EditorCanvas is
  // memoised), and it renders the workspace again only when the draft turns unsaved.
  const onChange = useCallback(
    (data: Data) => {
      latest.current = data;
      edits.current += 1;
      setSaveState((state) => (state === "saving" ? state : "unsaved"));
      if (!blocked.current) schedule();
    },
    [schedule],
  );

  // Leaving with unsaved changes asks first.
  const unsavedWork = saveState === "unsaved" || saveState === "saving" || saveState === "failed";
  useEffect(() => {
    if (!unsavedWork || ended !== null) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedWork, ended]);

  /** Runs an editor command: one at a time, with the notice cleared first. */
  const run = useCallback(
    (step: () => Promise<void>) => {
      setNotice(null);
      startTransition(async () => {
        try {
          await serial(step);
        } catch {
          setNotice({ tone: "error", text: en.editor.error });
        }
      });
    },
    [serial],
  );

  /**
   * Puts a document Magento answered (after a discard or a restore) on the canvas. The refs change at
   * once, before any queued autosave runs, so none can save the dropped tree with the new lock
   * version; a pending autosave is cancelled.
   */
  const load = useCallback(
    (next: EditorDocument) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      canvasKey.current += 1;
      const shown = canvasOf(next, canvasKey.current);
      latest.current = shown.data;
      savedJson.current = JSON.stringify(shown.data);
      lockVersion.current = next.lockVersion;
      edits.current = 0;
      setCanvas(shown);
      setSaveState("saved");
      markUnpublished(next.hasUnpublishedChanges);
      setPublishedRevision(next.publishedRevision);
    },
    [markUnpublished],
  );

  const publishWith = useCallback(
    (acceptWarnings: boolean) =>
      run(async () => {
        setCheck(null);
        retry.current = () => publishRef.current(acceptWarnings);
        if ((await persist()) === "stopped" && savable) return;
        // The tree equals what is published (an edit undone before the autosave): nothing to ask for.
        if (!hasDraft.current) {
          setNotice({ tone: "ok", text: en.editor.nothingToPublish });
          return;
        }
        const outcome = await publishDraft({
          ...entity,
          lockVersion: lockVersion.current,
          acceptWarnings,
        });
        if (!outcome.ok) {
          if (outcome.reason === "invalid")
            setCheck({ kind: "errors", problems: outcome.problems });
          else if (outcome.reason === "warnings") {
            setCheck({ kind: "warnings", problems: outcome.warnings });
          } else if (outcome.reason === "nothingToPublish") {
            markUnpublished(false);
            setNotice({ tone: "ok", text: en.editor.nothingToPublish });
          } else fail(outcome);
          return;
        }
        lockVersion.current = outcome.lockVersion;
        markUnpublished(false);
        setPublishedRevision(outcome.revision);
        setRevisions(null);
        setNotice({ tone: "ok", text: `${en.editor.publishedAs} ${outcome.revision}.` });
      }),
    [run, persist, savable, entity, fail, markUnpublished],
  );

  const save = useCallback(
    () =>
      run(async () => {
        retry.current = () => saveRef.current();
        if ((await persist()) !== "stopped") setNotice({ tone: "ok", text: en.editor.saved });
      }),
    [run, persist],
  );
  useEffect(() => {
    saveRef.current = save;
    publishRef.current = publishWith;
  }, [save, publishWith]);

  const locked = pending || ended !== null;

  /**
   * Discard and restore replace the tree: with unsaved edits they wait for the editor's yes in
   * `DropEditsDialog`, which holds the step to run.
   */
  const [dropping, setDropping] = useState<(() => void) | null>(null);
  const unsavedEdits = useCallback(
    () => saveState !== "saved" && JSON.stringify(latest.current) !== savedJson.current,
    [saveState],
  );
  const unlessEdits = useCallback(
    (step: () => void) => {
      if (unsavedEdits()) setDropping(() => step);
      else step();
    },
    [unsavedEdits],
  );

  const discardNow = useCallback(
    function discardNow() {
      run(async () => {
        retry.current = discardNow;
        const outcome = await discardDraft({ ...entity, lockVersion: lockVersion.current });
        if (!outcome.ok) return fail(outcome);
        load(outcome.document);
        setPreview(null);
        setNotice({ tone: "ok", text: en.editor.discarded });
      });
    },
    [run, entity, fail, load],
  );
  const discard = useCallback(() => unlessEdits(discardNow), [unlessEdits, discardNow]);

  const showRevisions = useCallback(
    () =>
      run(async () => {
        const outcome = await listRevisions({ ...entity, page: 1 });
        if (!outcome.ok) return fail(outcome);
        setRevisions(outcome.revisions);
      }),
    [run, entity, fail],
  );

  const showRevision = (revision: number) =>
    run(async () => {
      const outcome = await readRevision({ ...entity, revision });
      if (!outcome.ok) return fail(outcome);
      setPreview(outcome.revision);
    });

  const restoreNow = useCallback(
    function restoreNow(revision: number) {
      run(async () => {
        retry.current = () => restoreNow(revision);
        const outcome = await restoreRevision({
          ...entity,
          revision,
          lockVersion: lockVersion.current,
        });
        if (!outcome.ok) return fail(outcome);
        load(outcome.document);
        setPreview(null);
        setNotice({ tone: "ok", text: en.editor.restored });
      });
    },
    [run, entity, fail, load],
  );
  const restore = (revision: number) => unlessEdits(() => restoreNow(revision));

  /**
   * The full-page preview of the saved draft (spec 04, section 6), in a new tab: unsaved edits are
   * saved first, so it shows what is on the canvas. The tab opens in the click (a tab opened after
   * the save would be blocked as a pop-up) and is sent to the preview once the save is done; when
   * the save stops (a conflict, an ended session), it is closed again and the reason shown here;
   * "Overwrite" after a conflict saves and opens it again.
   */
  const openPreview = useCallback(
    function openPreview() {
      const tab = window.open("", "_blank");
      if (tab) tab.opener = null;
      run(async () => {
        // After a conflict, "Overwrite" (itself a click, so it may open a tab) saves and opens it.
        retry.current = openPreview;
        const saved = (await persist()) !== "stopped" || !savable;
        if (!tab) {
          if (!saved) return;
          // Saved: leave without the browser's "Leave site?" question.
          leaving.current = true;
          window.location.assign(previewPath(entity));
          return;
        }
        if (saved) tab.location.href = previewPath(entity);
        else tab.close();
      });
    },
    [run, persist, savable, entity],
  );

  const close = useCallback(
    () =>
      run(async () => {
        const outcome = await closeSession();
        if (!outcome.ok) return fail(outcome);
        setEnded("closed");
        setNotice({ tone: "ok", text: en.editor.closed });
      }),
    [run, fail],
  );

  // The header's state and commands (`EditorHeader`), one value while none of them changes.
  const publishNow = useCallback(() => publishWith(false), [publishWith]);
  const editable = may("edit");
  const publishable = may("publish");
  const headerActions = useMemo<HeaderActionsValue>(
    () => ({
      saveState,
      canSave: !locked && savable && preview === null,
      // Something to publish: Magento's draft, or edits a save before the publish will store.
      canPublish:
        !locked && publishable && preview === null && (unpublished || saveState !== "saved"),
      save,
      publish: publishNow,
      title: loaded?.title ?? "",
      kind: entity.type === "cms-page" ? "page" : "block",
      identifier: loaded?.identifier ?? "",
      isActive: loaded?.isActive ?? false,
      publishedRevision,
      unpublished: unpublished || saveState !== "saved",
      discard: { run: discard, enabled: !locked && editable },
      revisions: { run: showRevisions, enabled: !locked && editable },
      fullPreview: { run: openPreview, enabled: !locked && preview === null },
      close: { run: close, enabled: !locked },
    }),
    [
      saveState,
      locked,
      savable,
      preview,
      publishable,
      unpublished,
      save,
      publishNow,
      loaded,
      entity.type,
      publishedRevision,
      discard,
      editable,
      showRevisions,
      openPreview,
      close,
    ],
  );

  if (!loaded || !canvas) {
    return (
      <section data-slot="editor-workspace" data-state="unavailable" className="p-6">
        <p role="alert" className="text-sm">
          {PROBLEMS[problem ?? "failed"]}
        </p>
      </section>
    );
  }

  /**
   * Runs the command the conflict stopped again with Magento's lock version: a save (or the save before
   * a publish) writes this tree over theirs, a discard or a restore replaces their draft.
   */
  const overwrite = () => {
    if (conflict === null) return;
    lockVersion.current = conflict;
    // Their draft is what Magento holds now, so this tree differs from it.
    savedJson.current = "";
    blocked.current = !savable || ended !== null;
    setConflict(null);
    retry.current();
  };

  // The whole window below the page's heading (#328): Puck's header is the only row; the notice floats
  // over the canvas's foot, so it never moves the canvas.
  return (
    <section
      data-slot="editor-workspace"
      data-state={ended ?? "ready"}
      aria-busy={pending}
      className="flex min-h-0 flex-1 flex-col"
    >
      {canvas.problem ? (
        <p
          role="alert"
          data-slot="editor-canvas-problem"
          className="shrink-0 border-b px-4 py-2 text-sm text-destructive"
        >
          {CANVAS_PROBLEMS[canvas.problem]}
        </p>
      ) : null}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {preview ? (
          <RevisionPreview
            revision={preview}
            metadata={metadata}
            canRestore={!locked && may("restore")}
            onRestore={() => restore(preview.revision)}
            onClose={() => setPreview(null)}
            onRevisions={showRevisions}
          />
        ) : null}
        <section aria-label={en.editor.canvas} hidden={preview !== null} className="min-h-0 flex-1">
          <HeaderActionsContext value={headerActions}>
            <EditorCanvas
              key={canvas.key}
              data={canvas.data}
              editable={savable}
              metadata={metadata}
              onChange={onChange}
              panels={panels}
            />
          </HeaderActionsContext>
        </section>
        <div
          role="status"
          aria-live="polite"
          data-slot="editor-notice"
          data-tone={pending ? "working" : (notice?.tone ?? "none")}
          className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4 text-sm empty:hidden"
        >
          {pending ? (
            <span className="rounded-lg bg-popover px-3 py-2 shadow-md ring-1 ring-foreground/10">
              {en.editor.working}
            </span>
          ) : notice ? (
            <span
              className={
                notice.tone === "error"
                  ? "pointer-events-auto flex items-center gap-2 rounded-lg bg-popover py-1 ps-3 pe-1 text-destructive shadow-md ring-1 ring-foreground/10"
                  : "pointer-events-auto flex items-center gap-2 rounded-lg bg-popover py-1 ps-3 pe-1 shadow-md ring-1 ring-foreground/10"
              }
            >
              {notice.text}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={en.editor.dismiss}
                onClick={() => setNotice(null)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </span>
          ) : null}
        </div>
      </div>

      <Dialog open={revisions !== null} onOpenChange={(open) => (open ? null : setRevisions(null))}>
        <DialogContent data-slot="revisions-dialog" className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{en.editor.revisions}</DialogTitle>
          </DialogHeader>
          <section
            aria-label={en.editor.revisions}
            className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto"
          >
            {revisions === null || revisions.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">{en.editor.noRevisions}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {revisions.items.map((item) => (
                  <li
                    key={item.revision}
                    data-revision={item.revision}
                    className="flex flex-wrap items-center gap-3 text-sm"
                  >
                    <span>
                      {en.editor.revision} {item.revision}
                      {item.isPublished ? ` (${en.editor.currentRevision})` : ""}
                    </span>
                    <span className="text-muted-foreground">
                      {item.createdAt}
                      {item.authorName ? `, ${item.authorName}` : ""}
                    </span>
                    <Button
                      variant="outline"
                      size="xs"
                      className="ml-auto"
                      onClick={() => {
                        setRevisions(null);
                        showRevision(item.revision);
                      }}
                      disabled={locked}
                    >
                      {en.editor.preview} {item.revision}
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setRevisions(null);
                        restore(item.revision);
                      }}
                      disabled={locked || !may("restore")}
                    >
                      {en.editor.restore} {item.revision}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </DialogContent>
      </Dialog>

      <ConflictDialog
        open={conflict !== null && ended === null}
        onLoadTheirs={() => {
          leaving.current = true;
          window.location.reload();
        }}
        onOverwrite={overwrite}
      />
      <DropEditsDialog
        open={dropping !== null}
        onConfirm={() => {
          const step = dropping;
          setDropping(null);
          step?.();
        }}
        onCancel={() => setDropping(null)}
      />
      <PublishCheckDialog
        check={check}
        onPublishAnyway={() => publishWith(true)}
        onClose={() => setCheck(null)}
      />
    </section>
  );
}
