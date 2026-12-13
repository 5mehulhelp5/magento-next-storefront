import "server-only";

import { MAX_SEARCH_LENGTH } from "@/lib/cms/limits";
import { readEditorSession } from "@/lib/session/cookies";
import { requestStore } from "@/lib/session/context";
import type { StoreContext } from "@/lib/store/request";

// Shared by the editor's `/editor/api/*` route handlers (spec 04, section 5, step 4; section 6): the
// session check, the Origin check for non-GET requests, and their answers.

export const EDITOR_API_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
} as const;

/** Why an editor API request got no result, as `{ error }` in its JSON answer. */
export type EditorApiError =
  | "expired"
  | "forbidden"
  | "crossOrigin"
  | "invalid"
  | "tooLarge"
  | "notFound"
  /** A CMS page the shop does not show: it has no published tree (D-114). */
  | "notShown"
  | "failed";

const STATUS: Record<EditorApiError, number> = {
  expired: 401,
  forbidden: 403,
  crossOrigin: 403,
  invalid: 400,
  tooLarge: 413,
  notFound: 404,
  notShown: 409,
  failed: 502,
};

export function editorApiJson(body: object, status = 200): Response {
  return Response.json(body, { status, headers: EDITOR_API_HEADERS });
}

/** `{ error, message? }` with the status that goes with it. */
export function editorApiError(error: EditorApiError, message?: string): Response {
  return editorApiJson({ error, ...(message !== undefined && { message }) }, STATUS[error]);
}

/** The editor session of this request in its store, or null without one or with one for another store. */
export async function editorApiSession(): Promise<{
  readonly store: StoreContext;
  readonly token: string;
} | null> {
  const [session, store] = await Promise.all([readEditorSession(), requestStore()]);
  return session && session.store === store.code ? { store, token: session.token } : null;
}

/**
 * A picker's search text: trimmed, from `min` (2 by default) to 100 characters; null when it is
 * shorter or longer. Product searches pass Magento's own minimum (`MIN_QUERY_LENGTH`, 3, D-066),
 * below which Magento's search answers nothing.
 */
export function searchText(value: string | null, min = 2): string | null {
  const text = (value ?? "").trim().replace(/\s+/g, " ");
  return text.length >= min && text.length <= MAX_SEARCH_LENGTH ? text : null;
}

/** A page number from 1 to 100; null for anything else. */
export function pageNumber(value: string | null): number | null {
  if (value === null) return 1;
  return /^[1-9]\d{0,2}$/.test(value) && Number(value) <= 100 ? Number(value) : null;
}
