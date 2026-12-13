import type { NextRequest } from "next/server";
import { z } from "zod";

import { MAX_UPLOAD_BYTES, UPLOAD_TYPES, VIDEO_UPLOAD_TYPES } from "@/blocks/fields/schema";
import { uploadEditorMedia } from "@/lib/cms/document";
import { editorApiError, editorApiJson, editorApiSession } from "@/lib/cms/editor-api";
import { isSameOrigin } from "@/lib/http/origin";
import { clearEditorSession } from "@/lib/session/cookies";

// The upload (spec 04, sections 3.3 and 6): a form with one `file`, an image or the Hero's video
// (#227), from a page of this host, sent on to Magento's media route with the editor session. Magento
// reads the file's type from its content and answers why it refuses one. A video's answer is its path.

const ACCEPTED = new Set<string>([...UPLOAD_TYPES, ...VIDEO_UPLOAD_TYPES]);

// The form, parsed strictly like a Server Action's input (D-089): one non-empty file, nothing else.
const UploadForm = z.strictObject({ file: z.instanceof(File).refine((file) => file.size > 0) });

const kind = (mime: string) => mime.split("/")[0];

export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return editorApiError("crossOrigin");
  }
  const session = await editorApiSession();
  if (!session) return editorApiError("expired");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return editorApiError("invalid");
  }
  const parsed = UploadForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return editorApiError("invalid");
  const { file } = parsed.data;
  if (file.size >= MAX_UPLOAD_BYTES) return editorApiError("tooLarge");
  if (!ACCEPTED.has(file.type)) return editorApiError("invalid");

  try {
    const result = await uploadEditorMedia(session.store, session.token, {
      name: file.name.slice(0, 200),
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    if (result.ok) {
      const { path, width, height, mime } = result.media;
      // Magento reads the type from the content: a renamed video sent as an image (or the other way
      // round) is stored, but not answered, so the field never stores a path its block refuses.
      if (kind(mime) !== kind(file.type)) return editorApiError("invalid");
      return editorApiJson(kind(mime) === "video" ? { path } : { path, width, height });
    }
    switch (result.reason) {
      case "invalid":
        return editorApiError("invalid", result.message);
      case "expired":
        await clearEditorSession();
        return editorApiError("expired");
      case "forbidden":
        return editorApiError("forbidden");
      default:
        return editorApiError("failed");
    }
  } catch (error) {
    console.error("editor api: upload failed", { error: String(error) });
    return editorApiError("failed");
  }
}
