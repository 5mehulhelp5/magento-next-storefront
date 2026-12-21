import { z } from "zod";

// The editor is the one place Zod runs in the browser. Building an object schema, Zod tries
// `new Function` to see whether it may compile its parsers; the Content Security Policy refuses
// that (no 'unsafe-eval', D-212), and the browser reports it although Zod carries on without. Off
// here, before any schema module is evaluated, so this import stays the first one of the editor's
// entry (`editor-workspace.tsx`). In the browser only: on the server Zod may compile.
if (typeof window !== "undefined") z.config({ jitless: true });
