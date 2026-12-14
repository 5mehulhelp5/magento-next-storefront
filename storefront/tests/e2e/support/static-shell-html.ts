// The static shell of a document, from its HTML alone (D-061). No Playwright here, so unit tests
// can import it (tests/unit/static-shell-html.test.ts).
//
// A page with request-time parts is answered with its prelude (what Next.js prerendered and stored)
// followed by the render it resumes for the request; the response then carries
// `x-nextjs-postponed: 1`. The prelude ends where the resumed render starts: the first inline script
// of the RSC payload, which a prelude never contains, because Next.js inlines the payload only when
// it resumes. Measured on `next start` (16.4.6): the document cut there is byte for byte what the
// Instant Navigation testing API serves as the page's static shell (#164).
//
// Inside the prelude, React (19.2 and later) may write a Suspense boundary that completed during the
// prerender out of place: a `<div hidden id="S:n">` segment and a `$RC("B:m","S:n")` script that moves
// it into its boundary, once 12.8 KB of the document are written and the boundary holds over 500
// bytes (#170). That content is in the static shell: the script shows it before anything arrives from
// the server. So it is moved into its boundary here, as the script would do. Segments of the
// resumed render come after the cut and are not part of the shell.

/** The first script of the resumed render: the RSC payload's initialisation. */
export const RESUME_MARKER = "<script>(self.__next_f=self.__next_f||[]).push([0])</script>";

export interface StaticShell {
  /** The prelude, with the segments React outlined inside it moved into their boundaries. */
  html: string;
  /** The boundaries (`B:n`) whose prerendered content React outlined; hidden without JavaScript. */
  outlined: string[];
}

const OPENERS = new Set(["$", "$?", "$~", "$!", "&"]);
const CLOSERS = new Set(["/$", "/&"]);

/** Where the comment that closes the boundary opened just before `from` starts. */
function boundaryEnd(html: string, from: string, at: number): number {
  let depth = 0;
  let index = at;
  for (;;) {
    const start = html.indexOf("<!--", index);
    if (start === -1) throw new Error(`static shell: no end for the boundary of ${from}`);
    const end = html.indexOf("-->", start);
    if (end === -1) throw new Error(`static shell: unterminated comment after ${from}`);
    const data = html.slice(start + 4, end);
    if (CLOSERS.has(data)) {
      if (depth === 0) return start;
      depth--;
    } else if (OPENERS.has(data)) depth++;
    index = end + 3;
  }
}

// React's segment wrappers, by where the boundary sits (react-dom-server, `startSegment…`).
const WRAPPERS: [open: string, close: string][] = [
  ['<div hidden id="', "</div>"],
  ['<svg aria-hidden="true" style="display:none" id="', "</svg>"],
  ['<math aria-hidden="true" style="display:none" id="', "</math>"],
  ['<table hidden id="', "</table>"],
  ['<table hidden><tbody id="', "</tbody></table>"],
  ['<table hidden><tr id="', "</tr></table>"],
  ['<table hidden><colgroup id="', "</colgroup></table>"],
];

/** The inner HTML of segment `id` and its extent, given the script position that reveals it. */
function segment(html: string, id: string, scriptStart: number) {
  let found: { start: number; open: string; close: string } | null = null;
  for (const [prefix, close] of WRAPPERS) {
    const open = `${prefix}${id}">`;
    const start = html.lastIndexOf(open, scriptStart);
    if (start !== -1 && (!found || start > found.start)) found = { start, open, close };
  }
  if (!found || !html.startsWith(found.close, scriptStart - found.close.length)) {
    throw new Error(`static shell: segment ${id} is not where React writes it`);
  }
  return {
    start: found.start,
    end: scriptStart,
    inner: html.slice(found.start + found.open.length, scriptStart - found.close.length),
  };
}

/** Applies `$RC(boundary, segment)` (and `$RR`, the same once its stylesheets load). */
function completeBoundary(html: string, boundary: string, id: string, scriptStart: number) {
  const seg = segment(html, id, scriptStart);
  const shell = html.slice(0, seg.start) + html.slice(seg.end);
  const pending = `<!--$?--><template id="${boundary}"></template>`;
  const start = shell.indexOf(pending);
  if (start === -1) throw new Error(`static shell: no pending boundary ${boundary} for ${id}`);
  const end = boundaryEnd(shell, boundary, start + pending.length);
  return shell.slice(0, start) + "<!--$-->" + seg.inner + shell.slice(end);
}

/** Applies `$RS(segment, placeholder)`: the segment replaces the placeholder. */
function replaceSegment(html: string, id: string, placeholder: string, scriptStart: number) {
  const seg = segment(html, id, scriptStart);
  const shell = html.slice(0, seg.start) + html.slice(seg.end);
  const tag = `<template id="${placeholder}"></template>`;
  const start = shell.indexOf(tag);
  if (start === -1) throw new Error(`static shell: no placeholder ${placeholder} for ${id}`);
  return shell.slice(0, start) + seg.inner + shell.slice(start + tag.length);
}

// A call with string arguments; the definitions (`$RC=function…`) never match. `$RR` takes a third
// argument, its stylesheets, which is left in the script.
const INSTRUCTION = /\$R([A-Z])\("([^"]*)"(?:,"([^"]*)")?\)?/g;

/**
 * The static shell of a document. `postponed` is whether the response carried
 * `x-nextjs-postponed: 1`; without it the whole document was prerendered.
 */
export function staticShell(document: string, postponed: boolean): StaticShell {
  let html = document;
  if (postponed) {
    const cut = document.indexOf(RESUME_MARKER);
    if (cut === -1) {
      throw new Error(
        "static shell: a postponed response without the resumed render's first script; " +
          "has Next.js changed how it resumes? (tests/e2e/support/static-shell-html.ts)",
      );
    }
    html = document.slice(0, cut);
  }
  const outlined: string[] = [];
  for (let step = revealNext(html); step; step = revealNext(step.html)) {
    if (step.boundary) outlined.push(step.boundary);
    html = step.html;
  }
  return { html, outlined };
}

/**
 * The document as each of React's reveal instructions leaves it, in document order: first with none
 * applied (every boundary React wrote out of place shows its fallback, as before its script runs),
 * then after each one. The whole document, the resumed render included, so request-time holes are
 * revealed too (#577).
 */
export function revealSteps(document: string): string[] {
  const steps = [document];
  for (let step = revealNext(document); step; step = revealNext(step.html)) steps.push(step.html);
  return steps;
}

/**
 * The first reveal instruction left in `html`, applied, and the boundary it completed (none for a
 * replaced segment or a failed boundary); null when none is left. One instruction at a time, on the
 * HTML as the previous ones left it: a segment can hold the pending boundary of a later one, as in
 * the browser.
 */
function revealNext(html: string): { html: string; boundary: string | null } | null {
  INSTRUCTION.lastIndex = 0;
  const match = INSTRUCTION.exec(html);
  if (!match) return null;
  const [call, kind, first, second] = match;
  const scriptStart = html.lastIndexOf("<script", match.index);
  // The call is dropped from its script first, so the loop moves on whatever the script holds.
  const before = html.slice(0, match.index) + html.slice(match.index + call.length);
  if ((kind === "C" || kind === "R") && second !== undefined) {
    return { html: completeBoundary(before, first, second, scriptStart), boundary: first };
  }
  if (kind === "S" && second !== undefined) {
    return { html: replaceSegment(before, first, second, scriptStart), boundary: null };
  }
  // A boundary that failed in the prerender: the client renders it, so its fallback stays.
  if (kind === "X") return { html: before, boundary: null };
  throw new Error(`static shell: unknown React instruction ${call}…`);
}
