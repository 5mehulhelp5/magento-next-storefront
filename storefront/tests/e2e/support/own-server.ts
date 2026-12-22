import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

// A `next start` of the test's own, on the run's build, whose Magento is a forwarder that the test
// can make fail: the shared server, Magento and fixture origin are never stopped (spec 02 check 8,
// spec 10 section 4 item 3).

export type Forwarder = {
  readonly port: number;
  /** GraphQL operations that reached it by POST since it started, in order. */
  readonly posts: string[];
  /** `down`: every request is answered 503, as a proxy in front of a stopped Magento does. */
  setDown(down: boolean): void;
  /** Keeps every POST of that operation unanswered until the function it returns is called. */
  hold(operation: string): () => void;
  /** Stops listening: every connection is refused. */
  close(): Promise<void>;
};

function operationOf(body: Buffer): string {
  try {
    return String((JSON.parse(body.toString()) as { operationName?: unknown }).operationName);
  } catch {
    return "unknown";
  }
}

export async function startForwarder(upstream: URL): Promise<Forwarder> {
  const posts: string[] = [];
  let down = false;
  let held: { operation: string; released: Promise<void> } | null = null;
  const server = createServer(async (incoming, outgoing) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    if (incoming.method === "POST") {
      posts.push(operationOf(body));
      if (held?.operation === operationOf(body)) await held.released;
    }
    if (down) {
      outgoing.writeHead(503, { "content-type": "text/html" }).end("<h1>Unavailable</h1>");
      return;
    }
    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (name !== "host" && name !== "connection" && typeof value === "string") {
        headers.set(name, value);
      }
    }
    try {
      const response = await fetch(new URL(incoming.url ?? "/", upstream.origin), {
        method: incoming.method,
        headers,
        body: chunks.length ? body : undefined,
        redirect: "manual",
      });
      const answer = Buffer.from(await response.arrayBuffer());
      const kept: Record<string, string> = {};
      response.headers.forEach((value, name) => {
        if (
          name !== "content-encoding" &&
          name !== "content-length" &&
          name !== "transfer-encoding"
        ) {
          kept[name] = value;
        }
      });
      outgoing.writeHead(response.status, kept).end(answer);
    } catch {
      outgoing.writeHead(502).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    posts,
    setDown: (value) => {
      down = value;
    },
    hold: (operation) => {
      const { promise, resolve } = Promise.withResolvers<void>();
      held = { operation, released: promise };
      return () => {
        held = null;
        resolve();
      };
    },
    close: () =>
      new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

function freePort(): Promise<number> {
  const probe = createServer();
  return new Promise((resolve) =>
    probe.listen(0, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    }),
  );
}

async function answers(server: ChildProcess, base: string): Promise<void> {
  for (let i = 0; i < 120; i += 1) {
    // If its port was taken meanwhile, `next start` exits and something else answers on base.
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`next start exited before it answered on ${base} (port in use?)`);
    }
    try {
      if ((await fetch(base, { redirect: "manual" })).status < 500) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`next start did not answer on ${base}`);
}

/** Starts the run's build on a free port, with `env` over the run's own. */
export async function startOwnServer(
  env: Record<string, string>,
): Promise<{ base: string; stop: () => void }> {
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const server = spawn("node_modules/.bin/next", ["start", "--port", String(port)], {
    env: { ...process.env, NEXT_DIST_DIR: ".next-e2e", ...env },
    stdio: "ignore",
  });
  try {
    await answers(server, base);
  } catch (error) {
    server.kill();
    throw error;
  }
  return { base, stop: () => server.kill() };
}
