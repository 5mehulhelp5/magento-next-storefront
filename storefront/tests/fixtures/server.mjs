#!/usr/bin/env node
// The fixture origin (spec 10, section 2): answers the storefront's GraphQL requests from recorded
// responses, so builds and tests run without Magento.
//
//   node tests/fixtures/server.mjs [--port 4010] [--dir tests/fixtures/origin] [--record]
//
// --port 0 takes a free port. Started with an IPC channel (scripts/e2e.mjs), it sends {port} to its
// parent once it listens.
//
// Replay (default): a request is looked up by operation name and a hash of its store, currency and
// variables. A recording made from another version of the document, or no recording at all, answers
// 500 with a GraphQL error, which the storefront's client throws as MagentoServerError, and is listed
// at /__fixtures/state so a test can fail on it.
// Record (--record): every request is forwarded to FIXTURES_UPSTREAM (local Magento's GraphQL URL,
// sent with ORIGIN_SECRET), and each 200 answer without errors is written as a recording, as is a
// query's answer whose only errors say the entity does not exist (`graphql-no-such-entity`: Magento's
// answer for a missing or disabled CMS block, which the storefront reads as "none", #281). Recording
// merges into the existing set (#201): a recording the run did not ask for is kept, because a page
// that only some runs prefetch is still needed by the replays that do. POST /__fixtures/finish, sent
// once the run is over, brings those up to date (see below), so a changed document or catalogue
// does not leave them behind.
//
// Control endpoints for tests:
//   GET  /__fixtures/state                         {"counts": {operation: n}, "requests": {"<operation>
//                                                  <canonical variables>": n}, "unrecorded": [...]}
//   POST /__fixtures/reset                         clears counts and injections (unrecorded requests are
//                                                  kept for the whole run; scripts/e2e.mjs fails on them)
//   POST /__fixtures/inject?operation=X&times=1[&variables=<JSON>][&owner=<name>]
//                                                  the next n requests for X (with those variables, when
//                                                  given) answer 200 with errors[]; with a JSON body
//                                                  {"data": ...}, 200 with that data instead; with
//                                                  {"errors": [...]}, 200 with those errors (Magento's
//                                                  own refusal of an input, such as a page beyond
//                                                  the last, which is never recorded). With
//                                                  &token=T, only requests with T as their customer
//                                                  token, so specs in parallel keep their customers
//                                                  apart
//   DELETE /__fixtures/inject?operation=X[&variables=<JSON>]
//                                                  removes X's injections before they are used up:
//                                                  those for exactly these variables, or every one of
//                                                  X's when variables are left out; with &token=T
//                                                  those for that customer, without it only those
//                                                  for any token
//   DELETE /__fixtures/inject?owner=<name>         removes what was injected with that owner, and no
//                                                  other spec's answer to the same operation
//   POST /__fixtures/finish[?prune=1]              record mode only, at the end of the run: each
//                                                  recording the run did not write is asked again from
//                                                  upstream with the document the run sent for its
//                                                  operation (same store, currency and variables) and
//                                                  rewritten. One the run cannot refresh is kept and
//                                                  listed; prune=1 removes only those shown to be stale
//                                                  (operation never sent, or a 200 answer with
//                                                  errors[] other than no-such-entity), never one hit
//                                                  by an outage or a mutation. A recording with data
//                                                  whose refresh answers no-such-entity is kept as it
//                                                  was (the entity may be gone only for now).
//                                                  With a JSON body {"cartsReset": [masked IDs]} (the
//                                                  board carts scripts/e2e.mjs has just written again
//                                                  in Magento, #589), every recording of a query on
//                                                  one of those carts is asked again too, also one
//                                                  this run wrote: a read recorded after a test's add
//                                                  holds the cart as that test left it, and the replay
//                                                  serves one answer for every read, so a board cart's
//                                                  reads hold the state its reset writes. Such a read
//                                                  that cannot be asked again is never removed and is
//                                                  listed under "failed".
//                                                  Answers {"written", "refreshed", "cartReads" (the
//                                                  board carts' reads asked again), "kept", "removed",
//                                                  "failed"} with the files' paths.
//   POST /__fixtures/editor-code                   body {"type": "cms-page", "id": 2}: a one-time editor
//                                                  entry code, as Magento admin's "Edit visually" makes
//                                                  one; answers {"code"}
//   POST /__fixtures/editor-revoke                 body {"type", "id"}: ends every editor session started
//                                                  with a code for that entity, as an admin signing out
//                                                  or a revoked role would
//   POST /__fixtures/editor-touch                  body {"type", "id"}: raises the document's lock
//                                                  version, as another editor's save would
//   POST /__fixtures/editor-draft                  body {"type", "id", "json", "schemaVersion"?}:
//                                                  saves `json` (a tree) as the document's draft, as an
//                                                  editor's save would (schema version 1 by default)
//
// The CMS editor's REST routes (Shubo_Content, spec 04 sections 3.3 and 5) are played, not recorded,
// because codes and tokens are random. Under /rest/default/V1/shubo-content/ every call is checked
// against EDITOR_HMAC_SECRET and the ±60 s window ("Wire contract"; 400 when either fails), and every
// call but the exchange and DELETE /editor-session needs a live session (401). The exchange answers
// once per code (401 for an unknown or used one). Documents live in memory for the run, one per type
// and ID, created on first use with the title "E2E page <id>" or "E2E block <id>"; drafts, publishes,
// revisions, restores and lock versions follow D-081 (409 with the current lock version). POST /media
// (P3-7) plays the image upload: the body's base64 file, at most 4 MB, must be a PNG or GIF (the types
// the tests send; anything else is refused with Magento's message and `parameters.reason` "image"),
// and the answer's path is made as Magento makes it; nothing is stored.

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const { values: args } = parseArgs({
  options: {
    port: { type: "string", default: "4010" },
    dir: { type: "string", default: path.join(APP, "tests/fixtures/origin") },
    record: { type: "boolean", default: false },
  },
});

const DIR = path.resolve(args.dir);
const UPSTREAM = process.env.FIXTURES_UPSTREAM ?? "";
const ORIGIN_SECRET = process.env.ORIGIN_SECRET ?? "";
const EDITOR_SECRET = process.env.EDITOR_HMAC_SECRET ?? "";
const EDITOR_REST = "/rest/default/V1/shubo-content";
// Live editor entry codes: code → {type, id}.
const editorCodes = new Map();
// Live editor sessions: token → {type, id} of the code that started it.
const editorSessions = new Map();
// Editor documents: "<type>:<id>" → document state (editorDocument()).
const editorDocuments = new Map();
if (args.record && !/^https?:\/\//.test(UPSTREAM)) {
  console.error("fixture origin: --record needs FIXTURES_UPSTREAM, local Magento's GraphQL URL");
  process.exit(2);
}

const counts = new Map();
const requests = new Map();
// Each entry: { operation, variables (canonical JSON or null for any), times, data (undefined: an
// error answer) }.
let injections = [];
// Every customer token an injection named: that customer takes only the answers injected for it.
const scopedTokens = new Set();
const unrecorded = [];
// Record mode: the recordings written in this run (paths relative to DIR), and per operation the
// document the run sent and how ({query, method}), for POST /__fixtures/finish.
const written = new Set();
const documents = new Map();

/** JSON with object keys sorted at every depth, so equal values always hash alike. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

/** The file a request's recording lives in, relative to the recordings folder. */
export function recordingPath({ operationName, store, currency, variables }) {
  const key = sha256(canonical({ store, currency, variables })).slice(0, 16);
  return path.join(operationName.replace(/[^A-Za-z0-9_]/g, "_"), `${key}.json`);
}

function operationNameOf(query) {
  return /\b(?:query|mutation)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(query)?.[1] ?? "anonymous";
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(typeof body === "string" ? body : JSON.stringify(body));
}

function graphqlError(message) {
  return { errors: [{ message, extensions: { category: "fixture-origin" } }], data: null };
}

async function parseGraphql(request, url) {
  if (request.method === "GET") {
    return {
      query: url.searchParams.get("query") ?? "",
      variables: JSON.parse(url.searchParams.get("variables") || "{}"),
      operationName: url.searchParams.get("operationName"),
    };
  }
  const body = JSON.parse((await readBody(request)) || "{}");
  return {
    query: body.query ?? "",
    variables: body.variables ?? {},
    operationName: body.operationName,
  };
}

/** Sends a GraphQL request to upstream as the storefront sent it: GET with URL parameters or POST. */
async function forward({ method, store, currency, query, variables, operationName }) {
  const target = new URL(UPSTREAM);
  const headers = { Store: store, "Content-Currency": currency };
  if (ORIGIN_SECRET) headers["X-Origin-Secret"] = ORIGIN_SECRET;
  let init;
  if (method === "GET") {
    target.searchParams.set("query", query);
    target.searchParams.set("variables", JSON.stringify(variables));
    if (operationName) target.searchParams.set("operationName", operationName);
    init = { method: "GET", headers };
  } else {
    headers["Content-Type"] = "application/json";
    const body = { query, variables };
    if (operationName) body.operationName = operationName;
    init = { method: "POST", headers, body: JSON.stringify(body) };
  }
  const upstream = await fetch(target, { ...init, redirect: "manual" });
  return { status: upstream.status, text: await upstream.text() };
}

/**
 * Whether a 200's errors all say only that the entity does not exist: an answer, not a refusal.
 * Magento answers a CMS block that is missing or disabled in the store this way, and the storefront
 * reads it as no block (`fetchCmsBlock`), so a replay must give the same answer (#281).
 */
export function isNoSuchEntity(body) {
  return (
    Array.isArray(body?.errors) &&
    body.errors.length > 0 &&
    body.errors.every((error) => error?.extensions?.category === "graphql-no-such-entity")
  );
}

/**
 * Writes a recording when upstream answered 200 without errors, or, for a query, with only
 * no-such-entity errors (`isNoSuchEntity`; a mutation's, such as "the cart isn't active", is a
 * refusal). Returns "written", "errors" (200 with other errors[]: Magento refuses the request) or
 * "failed" (anything else: an outage, not an answer).
 */
function writeRecording(relative, identity, query, status, text) {
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (status === 200 && body?.errors && (isMutation(query) || !isNoSuchEntity(body))) {
    return "errors";
  }
  if (status !== 200 || !body) return "failed";
  const file = path.join(DIR, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  const documentHash = sha256(query).slice(0, 16);
  writeFileSync(
    file,
    `${JSON.stringify({ ...identity, documentHash, response: body }, null, 2)}\n`,
  );
  return "written";
}

function parsedOrNull(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Whether a document holds a mutation, whatever its operation is named. */
function isMutation(query) {
  return /^\s*mutation\b/m.test(query.replace(/#[^\n]*/g, ""));
}

async function graphql(request, response, url) {
  let parsed;
  try {
    parsed = await parseGraphql(request, url);
  } catch {
    send(response, 400, graphqlError("fixture origin: unreadable GraphQL request"));
    return;
  }
  const operationName = parsed.operationName || operationNameOf(parsed.query);
  counts.set(operationName, (counts.get(operationName) ?? 0) + 1);
  const requestKey = `${operationName} ${canonical(parsed.variables)}`;
  requests.set(requestKey, (requests.get(requestKey) ?? 0) + 1);
  // Sent in this run, whatever happens to the request (an injection, an upstream error).
  if (args.record) {
    documents.set(operationName, {
      query: parsed.query,
      method: request.method,
      operationName: parsed.operationName,
    });
  }

  const matching = injections.filter(
    (i) =>
      i.operation === operationName &&
      (i.variables === null || i.variables === canonical(parsed.variables)),
  );
  const token = request.headers.authorization?.replace(/^Bearer /, "");
  // A customer with answers of its own never takes, or uses up, another spec's for any token.
  const injection = matching.find((i) => i.token === (scopedTokens.has(token) ? token : null));
  if (injection) {
    injection.times -= 1;
    injections = injections.filter((i) => i.times > 0);
    // Magento answers a refused order or cart (`graphql-authorization`) with HTTP 403 (2.4.9,
    // `Magento\GraphQl\Controller\GraphQl::getHttpResponseCode`).
    const forbidden = (injection.errors ?? []).some(
      (error) => error?.extensions?.category === "graphql-authorization",
    );
    send(
      response,
      forbidden ? 403 : 200,
      injection.errors !== undefined
        ? { errors: injection.errors, data: null }
        : injection.data === undefined
          ? graphqlError(`fixture origin: injected error for ${operationName}`)
          : { data: injection.data },
    );
    return;
  }

  const identity = {
    operationName,
    store: String(request.headers.store ?? ""),
    currency: String(request.headers["content-currency"] ?? ""),
    variables: parsed.variables,
  };
  const file = path.join(DIR, recordingPath(identity));
  const documentHash = sha256(parsed.query).slice(0, 16);

  if (args.record) {
    const { status, text } = await forward({
      method: request.method,
      store: identity.store,
      currency: identity.currency,
      query: parsed.query,
      variables: parsed.variables,
      operationName: parsed.operationName,
    });
    const relative = recordingPath(identity);
    if (writeRecording(relative, identity, parsed.query, status, text) === "written") {
      written.add(relative);
    } else {
      console.error(`fixture origin: not recorded, ${operationName} answered ${status}`);
    }
    send(response, status, text);
    return;
  }

  let recording;
  try {
    recording = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    recording = null;
  }
  if (!recording || recording.documentHash !== documentHash) {
    const reason = recording ? "recorded for another version of the document" : "not recorded";
    const relative = path.relative(APP, file);
    unrecorded.push({ operationName, variables: parsed.variables, file: relative, reason });
    console.error(
      `fixture origin: ${operationName} ${reason} (${relative}); run pnpm fixtures:record`,
    );
    send(response, 500, graphqlError(`fixture origin: ${operationName} ${reason}`));
    return;
  }
  send(response, 200, recording.response);
}

/** The recordings in DIR, as paths relative to it. */
function recordingFiles() {
  let operations;
  try {
    operations = readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return [];
  }
  return operations.flatMap((d) =>
    readdirSync(path.join(DIR, d.name))
      .filter((name) => name.endsWith(".json"))
      .map((name) => path.join(d.name, name)),
  );
}

/** The masked cart ID a recording's variables name, or null. */
function cartIdOf(variables) {
  const cartId = variables?.cartId;
  return typeof cartId === "string" ? cartId : null;
}

/**
 * Whether a recording is a query on one of the carts just reset (#589). Only a query: a mutation is
 * never sent again, and its answer is the change it made to the cart as its spec's reset left it.
 */
function readsResetCart(relative, cartsReset) {
  if (cartsReset.size === 0) return false;
  const recording = parsedOrNull(readFileSync(path.join(DIR, relative), "utf8"));
  const sent = documents.get(recording?.operationName);
  return (
    cartsReset.has(cartIdOf(recording?.variables)) && sent !== undefined && !isMutation(sent.query)
  );
}

/**
 * Refreshes (or, with prune, removes) every recording this run did not write, and asks again those
 * of queries on the carts in `cartsReset`, written or not; see the header.
 */
async function finish(prune, cartsReset = new Set()) {
  const refreshed = [];
  const cartReads = [];
  const kept = [];
  const removed = [];
  const failed = [];
  // Only a recording the run has shown to be stale is removable: its operation was not sent, or
  // Magento answers it with errors[]. One that could not be checked (an outage) is always kept. A
  // board cart's read that could not be asked again after the reset is never removed (the replay
  // needs it) and fails the finish: it may hold the cart as a test's add left it (#589).
  const leave = (relative, reason, removable = false) => {
    if (readsResetCart(relative, cartsReset)) {
      failed.push({ file: relative, reason });
    } else if (prune && removable) {
      rmSync(path.join(DIR, relative));
      removed.push({ file: relative, reason });
    } else kept.push({ file: relative, reason });
  };
  const pending = recordingFiles().filter(
    (relative) => !written.has(relative) || readsResetCart(relative, cartsReset),
  );
  const refresh = async (relative) => {
    let recording;
    try {
      recording = JSON.parse(readFileSync(path.join(DIR, relative), "utf8"));
    } catch {
      leave(relative, "unreadable");
      return;
    }
    const { operationName, store, currency, variables } = recording;
    const sent = documents.get(operationName);
    if (!sent) return leave(relative, "operation not sent in this run", true);
    if (isMutation(sent.query)) {
      return leave(relative, "a mutation is never sent again");
    }
    // A recording whose identity no longer maps to its file would be rewritten under another name.
    if (recordingPath({ operationName, store, currency, variables }) !== relative) {
      return leave(relative, "its identity does not match its file name");
    }
    let answer;
    try {
      answer = await forward({ ...sent, store, currency, variables });
    } catch (error) {
      return leave(relative, `upstream failed: ${error.message}`);
    }
    // A recording with data is not replaced by "it does not exist": a block switched off in the
    // admin, or a page a test has deleted, may be needed again as it was.
    if (
      answer.status === 200 &&
      !recording.response?.errors &&
      isNoSuchEntity(parsedOrNull(answer.text))
    ) {
      return leave(
        relative,
        "Magento answers that it does not exist; the recording with data is kept",
      );
    }
    const identity = { operationName, store, currency, variables };
    const outcome = writeRecording(relative, identity, sent.query, answer.status, answer.text);
    if (outcome === "written") {
      (cartsReset.has(cartIdOf(variables)) ? cartReads : refreshed).push(relative);
    } else if (outcome === "errors") leave(relative, "Magento answers it with errors", true);
    else leave(relative, `upstream answered ${answer.status}`);
  };
  // A few at a time: local Magento answers most from Varnish, and a cold one in seconds.
  const queue = [...pending];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length) await refresh(queue.shift());
    }),
  );
  return {
    written: [...written].sort(),
    refreshed: refreshed.sort(),
    cartReads: cartReads.sort(),
    kept,
    removed,
    failed,
  };
}

function editorSignature(timestamp, method, pathWithQuery, body) {
  const at = pathWithQuery.indexOf("?");
  const parts =
    at === -1
      ? []
      : pathWithQuery
          .slice(at + 1)
          .split("&")
          .filter(Boolean)
          .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  const path = at === -1 ? pathWithQuery : pathWithQuery.slice(0, at);
  const canonicalPath = parts.length ? `${path}?${parts.join("&")}` : path;
  const payload = `${timestamp}.${method}.${canonicalPath}.${body}`;
  return `v1=${createHmac("sha256", EDITOR_SECRET).update(payload).digest("hex")}`;
}

function editorDocument(type, id) {
  const key = `${type}:${id}`;
  if (!editorDocuments.has(key)) {
    editorDocuments.set(key, {
      type,
      id,
      title: `E2E ${type === "cms-page" ? "page" : "block"} ${id}`,
      identifier: `e2e-${type}-${id}`,
      draft: null,
      draftSchema: 1,
      draftUpdatedAt: null,
      published: null,
      publishedSchema: 1,
      publishedRevision: null,
      publishedAt: null,
      lock: 0,
      revisions: [],
    });
  }
  return editorDocuments.get(key);
}

const EMPTY_TREE = '{"root":{"props":{}},"content":[]}';

function documentAnswer(doc) {
  const answer = {
    type: doc.type,
    id: doc.id,
    title: doc.title,
    identifier: doc.identifier,
    is_active: true,
    json: doc.draft ?? doc.published ?? EMPTY_TREE,
    schema_version: doc.draft !== null ? doc.draftSchema : doc.publishedSchema,
    lock_version: doc.lock,
    has_unpublished_changes: doc.draft !== null,
  };
  // Magento leaves null fields out of its answers.
  if (doc.draftUpdatedAt) answer.draft_updated_at = doc.draftUpdatedAt;
  if (doc.publishedRevision !== null) answer.published_revision = doc.publishedRevision;
  if (doc.publishedAt) answer.published_at = doc.publishedAt;
  return answer;
}

function revisionAnswer(doc, revision, withJson) {
  const answer = {
    revision: revision.revision,
    schema_version: revision.schema,
    created_at: revision.createdAt,
    author_name: "e2e",
    is_published: revision.revision === doc.publishedRevision,
  };
  if (withJson) answer.json = revision.json;
  if (revision.note) answer.note = revision.note;
  return answer;
}

const isoNow = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

function isTree(json) {
  try {
    const tree = JSON.parse(json);
    return (
      tree !== null &&
      typeof tree === "object" &&
      typeof tree.root === "object" &&
      Array.isArray(tree.content)
    );
  } catch {
    return false;
  }
}

/** Writes draft columns as Shubo_Content does: a draft equal to the published tree is stored as none. */
function writeDraft(doc, json, schema) {
  const same = json === doc.published && schema === doc.publishedSchema;
  doc.draft = same ? null : json;
  doc.draftSchema = schema;
  doc.draftUpdatedAt = isoNow();
  doc.lock += 1;
}

/** The stored name's readable part, as Shubo_Content's MediaUpload::slug() makes it. */
function uploadSlug(fileName) {
  const base = path.basename(String(fileName).replaceAll("\\", "/")).replace(/\.[^.]*$/, "");
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug || "image";
}

/** [status, body] for POST /media, as Shubo_Content answers it for a PNG or GIF, or an MP4 or WebM video. */
function editorUpload(input) {
  const refuse = (message) => [400, { message, parameters: { reason: "image" } }];
  const content = typeof input.content === "string" ? input.content : "";
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(content) || content.length % 4 !== 0) {
    return refuse("The file is not valid base64.");
  }
  const bytes = Buffer.from(content, "base64");
  if (bytes.length === 0) return refuse("The file is empty.");
  if (bytes.length > 4 * 1024 * 1024) return refuse("The file is larger than 4 MB.");
  let mime;
  let type;
  let width;
  let height;
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.length >= 24
  ) {
    [type, width, height] = ["png", bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  } else if (
    bytes.subarray(4, 8).toString("latin1") === "ftyp" &&
    /^(?:isom|iso[2456]|mp4[12]|avc1|dash|M4V |mmp4)$/.test(
      bytes.subarray(8, 12).toString("latin1"),
    )
  ) {
    [type, mime, width, height] = ["mp4", "video/mp4", 0, 0];
  } else if (
    bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) &&
    /\x42\x82.webm/s.test(bytes.subarray(0, 64).toString("latin1"))
  ) {
    [type, mime, width, height] = ["webm", "video/webm", 0, 0];
  } else if (/^GIF8[79]a$/.test(bytes.subarray(0, 6).toString("latin1")) && bytes.length >= 10) {
    [type, width, height] = ["gif", bytes.readUInt16LE(6), bytes.readUInt16LE(8)];
  } else {
    return refuse("Only JPEG, PNG, GIF and WebP images, or MP4 and WebM videos, can be uploaded.");
  }
  if (
    mime === undefined &&
    (width < 1 || height < 1 || width > 8000 || height > 8000 || width * height > 40_000_000)
  ) {
    return refuse(
      `The image is ${width} × ${height} pixels; at most 8000 pixels a side and 40 megapixels are accepted.`,
    );
  }
  const hash = sha256(bytes);
  return [
    200,
    {
      path: `wysiwyg/storefront/${hash.slice(0, 2)}/${uploadSlug(input.file_name)}-${hash.slice(0, 16)}.${type}`,
      width,
      height,
      mime: mime ?? `image/${type}`,
      size: bytes.length,
    },
  ];
}

async function editorRest(request, response, url) {
  const body = await readBody(request);
  const timestamp = String(request.headers["x-shubo-timestamp"] ?? "");
  const given = Buffer.from(String(request.headers["x-shubo-signature"] ?? ""));
  const expected = Buffer.from(
    editorSignature(timestamp, request.method, url.pathname + url.search, body),
  );
  if (
    EDITOR_SECRET.length < 32 ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 60 ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  ) {
    send(response, 400, { message: "The request signature or its timestamp was rejected." });
    return;
  }
  let input = {};
  if (body) {
    try {
      input = JSON.parse(body);
    } catch {
      send(response, 400, { message: "The body must be JSON." });
      return;
    }
  }
  const route = url.pathname.slice(EDITOR_REST.length);
  const token = String(request.headers["x-shubo-editor-session"] ?? "");

  if (route === "/editor-session/exchange" && request.method === "POST") {
    const entry = editorCodes.get(input.code);
    editorCodes.delete(input.code);
    if (!entry) {
      send(response, 401, { message: "This entry link has expired or was already used." });
      return;
    }
    const sessionToken = randomBytes(32).toString("hex");
    editorSessions.set(sessionToken, entry);
    send(response, 200, {
      token: sessionToken,
      expires_at: Math.floor(Date.now() / 1000) + 8 * 3600,
      store_code: "default",
      entity_type: entry.type,
      entity_id: entry.id,
      permissions: [`${entry.type}:edit`, `${entry.type}:publish`, `${entry.type}:restore`],
    });
    return;
  }
  if (route === "/editor-session" && request.method === "DELETE") {
    editorSessions.delete(token);
    send(response, 200, true);
    return;
  }
  if (!editorSessions.has(token)) {
    send(response, 401, {
      message: "The editor session has expired. Open the editor again from Magento admin.",
    });
    return;
  }
  if (route === "/media" && request.method === "POST") {
    send(response, ...editorUpload(input));
    return;
  }
  const match =
    /^\/document\/(cms-page|cms-block)\/([1-9]\d*)(\/draft|\/publish|\/discard-draft|\/revisions(?:\/([1-9]\d*)(\/restore)?)?)?$/.exec(
      route,
    );
  if (!match) {
    send(response, 404, { message: "Not found." });
    return;
  }
  const [, type, id, action = "", revisionNo, restore] = match;
  const doc = editorDocument(type, Number(id));
  const stale = () =>
    send(response, 409, {
      message: "The document was changed by another save. Load it again or overwrite it.",
      parameters: { lock_version: doc.lock },
    });
  const write = ["/draft", "/publish", "/discard-draft"].includes(action) || restore;
  if (write && input.lock_version !== doc.lock) return stale();

  if (action === "" && request.method === "GET") {
    send(response, 200, documentAnswer(doc));
  } else if (action === "/draft" && request.method === "PUT") {
    if (typeof input.json !== "string" || !isTree(input.json)) {
      send(response, 400, { message: "The tree is not valid." });
      return;
    }
    writeDraft(doc, input.json, input.schema_version ?? 1);
    send(response, 200, { lock_version: doc.lock, saved_at: doc.draftUpdatedAt });
  } else if (action === "/publish" && request.method === "POST") {
    if (doc.draft === null) {
      send(response, 400, { message: "There is nothing to publish." });
      return;
    }
    const revision = {
      revision: doc.revisions.length + 1,
      json: doc.draft,
      schema: doc.draftSchema,
      createdAt: isoNow(),
      note: typeof input.note === "string" ? input.note : null,
    };
    doc.revisions.push(revision);
    doc.published = doc.draft;
    doc.publishedSchema = doc.draftSchema;
    doc.publishedRevision = revision.revision;
    doc.publishedAt = revision.createdAt;
    doc.draft = null;
    send(response, 200, {
      revision: revision.revision,
      published_at: revision.createdAt,
      lock_version: doc.lock,
    });
  } else if (action === "/discard-draft" && request.method === "POST") {
    doc.draft = null;
    doc.lock += 1;
    send(response, 200, documentAnswer(doc));
  } else if (action.startsWith("/revisions")) {
    const revision = revisionNo
      ? doc.revisions.find((r) => r.revision === Number(revisionNo))
      : undefined;
    if (revisionNo && !revision) {
      send(response, 404, { message: "No such revision." });
    } else if (restore && request.method === "POST") {
      writeDraft(doc, revision.json, revision.schema);
      send(response, 200, documentAnswer(doc));
    } else if (revision && request.method === "GET") {
      send(response, 200, revisionAnswer(doc, revision, true));
    } else if (!revisionNo && request.method === "GET") {
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
      const items = [...doc.revisions].reverse().slice((page - 1) * 20, page * 20);
      send(response, 200, {
        items: items.map((r) => revisionAnswer(doc, r, false)),
        total: doc.revisions.length,
        page,
        page_size: 20,
      });
    } else {
      send(response, 404, { message: "Not found." });
    }
  } else {
    send(response, 404, { message: "Not found." });
  }
}

/** The entity of an editor control request's body (and its `json`), or null when it names none. */
function editorEntity(body) {
  try {
    const { type, id, json, schemaVersion } = JSON.parse(body);
    if ((type === "cms-page" || type === "cms-block") && Number.isSafeInteger(id) && id > 0) {
      return { type, id, json, schemaVersion };
    }
  } catch {
    // Answered below.
  }
  return null;
}

/** The canonical JSON of an injection's `variables` parameter, or null for any variables. */
function injectedVariables(url) {
  const variables = url.searchParams.get("variables");
  return variables === null ? null : canonical(JSON.parse(variables));
}

async function control(request, response, url) {
  if (url.pathname === "/__fixtures/state" && request.method === "GET") {
    send(response, 200, {
      counts: Object.fromEntries(counts),
      requests: Object.fromEntries(requests),
      unrecorded,
    });
  } else if (url.pathname === "/__fixtures/finish" && request.method === "POST") {
    if (!args.record) {
      send(response, 400, { error: "finish is for record mode" });
      return;
    }
    const body = await readBody(request);
    let cartsReset = [];
    try {
      if (body) cartsReset = JSON.parse(body)?.cartsReset ?? [];
    } catch {
      cartsReset = null;
    }
    if (!Array.isArray(cartsReset) || !cartsReset.every((id) => typeof id === "string")) {
      send(response, 400, { error: "cartsReset must be an array of masked cart IDs" });
      return;
    }
    send(response, 200, await finish(url.searchParams.get("prune") === "1", new Set(cartsReset)));
  } else if (url.pathname === "/__fixtures/reset" && request.method === "POST") {
    counts.clear();
    requests.clear();
    injections = [];
    send(response, 200, { ok: true });
  } else if (url.pathname === "/__fixtures/inject" && request.method === "POST") {
    const operation = url.searchParams.get("operation");
    const times = Number(url.searchParams.get("times") ?? "1");
    if (!operation || !Number.isInteger(times) || times < 1) {
      send(response, 400, { error: "operation and a positive times are required" });
      return;
    }
    let canonicalVariables;
    let data;
    let errors;
    try {
      canonicalVariables = injectedVariables(url);
      const body = await readBody(request);
      ({ data, errors } = body ? JSON.parse(body) : {});
    } catch {
      send(response, 400, { error: "variables and the body must be JSON" });
      return;
    }
    if (errors !== undefined && !Array.isArray(errors)) {
      send(response, 400, { error: "errors must be an array" });
      return;
    }
    const owner = url.searchParams.get("owner");
    const token = url.searchParams.get("token");
    if (token !== null) scopedTokens.add(token);
    injections.push({
      operation,
      variables: canonicalVariables,
      times,
      data,
      errors,
      owner,
      token,
    });
    send(response, 200, { ok: true });
  } else if (
    [
      "/__fixtures/editor-code",
      "/__fixtures/editor-revoke",
      "/__fixtures/editor-touch",
      "/__fixtures/editor-draft",
    ].includes(url.pathname) &&
    request.method === "POST"
  ) {
    const entity = editorEntity(await readBody(request));
    if (!entity) {
      send(response, 400, {
        error: "a JSON body with type cms-page or cms-block and a positive id",
      });
      return;
    }
    if (url.pathname === "/__fixtures/editor-code") {
      const code = randomBytes(32).toString("hex");
      editorCodes.set(code, { type: entity.type, id: entity.id });
      send(response, 200, { code });
    } else if (url.pathname === "/__fixtures/editor-revoke") {
      for (const [token, started] of editorSessions) {
        if (started.type === entity.type && started.id === entity.id) editorSessions.delete(token);
      }
      send(response, 200, { ok: true });
    } else if (url.pathname === "/__fixtures/editor-draft") {
      const schema = entity.schemaVersion ?? 1;
      if (
        typeof entity.json !== "string" ||
        !isTree(entity.json) ||
        !Number.isSafeInteger(schema)
      ) {
        send(response, 400, { error: "json must be a tree, schemaVersion an integer" });
        return;
      }
      writeDraft(editorDocument(entity.type, entity.id), entity.json, schema);
      send(response, 200, { ok: true });
    } else {
      editorDocument(entity.type, entity.id).lock += 1;
      send(response, 200, { ok: true });
    }
  } else if (url.pathname === "/__fixtures/inject" && request.method === "DELETE") {
    const operation = url.searchParams.get("operation");
    const owner = url.searchParams.get("owner");
    if (owner && !operation) {
      injections = injections.filter((i) => i.owner !== owner);
      send(response, 200, { ok: true });
      return;
    }
    if (!operation) {
      send(response, 400, { error: "operation or owner is required" });
      return;
    }
    let canonicalVariables;
    try {
      canonicalVariables = injectedVariables(url);
    } catch {
      send(response, 400, { error: "variables must be JSON" });
      return;
    }
    const token = url.searchParams.get("token");
    injections = injections.filter(
      (i) =>
        i.operation !== operation ||
        i.token !== token ||
        (canonicalVariables !== null && i.variables !== canonicalVariables),
    );
    send(response, 200, { ok: true });
  } else {
    send(response, 404, { error: "unknown control endpoint" });
  }
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://fixture-origin");
  const handle = url.pathname.startsWith("/__fixtures/")
    ? control(request, response, url)
    : url.pathname === "/graphql" && (request.method === "GET" || request.method === "POST")
      ? graphql(request, response, url)
      : url.pathname.startsWith(`${EDITOR_REST}/`)
        ? editorRest(request, response, url)
        : Promise.resolve(send(response, 404, { error: "not found" }));
  handle.catch((error) => {
    console.error("fixture origin:", error);
    if (!response.headersSent)
      send(response, 502, graphqlError(`fixture origin: ${error.message}`));
  });
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(Number(args.port), "127.0.0.1", () => {
    const { port } = server.address();
    const mode = args.record ? `recording from ${new URL(UPSTREAM).host}` : "replaying";
    console.log(`fixture origin on http://127.0.0.1:${port} (${mode}, ${path.relative(APP, DIR)})`);
    process.send?.({ port });
  });
}
