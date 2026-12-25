/** Starts Chrome and the site, and talks to Chrome, for the benchmarks and the stills of the film. */
import { spawn, type ChildProcess } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { createServer as createNetServer } from "node:net";

interface CdpMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
}

export class CdpConnection {
  readonly #socket: WebSocket;
  #nextId = 0;
  readonly #pending = new Map<
    number,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (error: Error) => void;
    }
  >();
  readonly #listeners = new Map<
    string,
    Set<(params: Record<string, unknown>) => void>
  >();

  private constructor(socket: WebSocket) {
    this.#socket = socket;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as CdpMessage;
      if (message.id !== undefined) {
        const pending = this.#pending.get(message.id);
        if (!pending) return;
        this.#pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result ?? {});
        return;
      }
      if (!message.method) return;
      for (const listener of this.#listeners.get(message.method) ?? []) {
        listener(message.params ?? {});
      }
    });
    socket.addEventListener("close", () => {
      for (const [id, pending] of this.#pending) {
        this.#pending.delete(id);
        pending.reject(new Error("Chrome DevTools connection closed."));
      }
    });
  }

  static async connect(url: string): Promise<CdpConnection> {
    const socket = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => resolve(), { once: true });
      socket.addEventListener(
        "error",
        () => reject(new Error("Could not connect to Chrome DevTools.")),
        { once: true },
      );
    });
    return new CdpConnection(socket);
  }

  call<T extends Record<string, unknown> = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    const id = ++this.#nextId;
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
      });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForEvent(method: string, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const listeners = this.#listeners.get(method) ?? new Set();
      this.#listeners.set(method, listeners);
      const listener = () => {
        clearTimeout(timeout);
        listeners.delete(listener);
        resolve();
      };
      const timeout = setTimeout(() => {
        listeners.delete(listener);
        reject(new Error(`Timed out waiting for Chrome event ${method}.`));
      }, timeoutMs);
      listeners.add(listener);
    });
  }

  async evaluate<T>(expression: string): Promise<T> {
    const response = await this.call<{
      result?: { value?: T; description?: string };
      exceptionDetails?: {
        text?: string;
        exception?: { description?: string };
      };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      throw new Error(
        response.exceptionDetails.exception?.description ??
          response.exceptionDetails.text ??
          "Browser evaluation failed.",
      );
    }
    return response.result?.value as T;
  }

  close() {
    this.#socket.close();
  }
}

export async function findChrome(): Promise<string> {
  const configured = process.env.CHROME_BIN;
  const candidates = [
    configured,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch {
      // Try the next supported Chrome location.
    }
  }
  throw new Error(
    "Chrome or Chromium was not found. Set CHROME_BIN to its executable path.",
  );
}

export async function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const listener = createNetServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      if (!address || typeof address === "string") {
        listener.close();
        reject(new Error("No port allocated"));
        return;
      }
      listener.close((error) =>
        error ? reject(error) : resolve(address.port),
      );
    });
  });
}

/** Starts a development server for the site in a folder, which is the only kind that lets others control the film. */
export async function serve(folder: string, programs: ChildProcess[]) {
  const port = await findFreePort(),
    url = `http://127.0.0.1:${port}/`,
    server = spawn(
      process.execPath,
      ["--bun", "node_modules/vite/bin/vite.js", "dev", "--host", "127.0.0.1"],
      {
        cwd: folder,
        env: { ...process.env, PORT: String(port) },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  let said = "";
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (data) => (said = (said + data).slice(-4_000)));
  programs.push(server);
  for (const end = Date.now() + 40_000; Date.now() < end; ) {
    if (server.exitCode !== null) break;
    try {
      if ((await fetch(url)).ok) return url;
    } catch {
      // It isn't listening yet.
    }
    await Bun.sleep(100);
  }
  throw new Error(`The development server in ${folder} didn't start.\n${said}`);
}

async function waitForFile(path: string, timeoutMs: number): Promise<string> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      return await readFile(path, "utf8");
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  throw new Error(`Timed out waiting for ${path}.`);
}

export async function startBrowser(
  chrome: string,
  profileDir: string,
  more: string[] = [],
) {
  const browser = spawn(
    chrome,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "--disable-extensions",
      "--disable-sync",
      "--enable-webgl",
      "--force-device-scale-factor=1",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      ...more,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  browser.on("error", () => {});

  try {
    const activePort = await waitForFile(
      `${profileDir}/DevToolsActivePort`,
      15_000,
    );
    const port = Number(activePort.split("\n")[0]);
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(
      (r) =>
        r.json() as Promise<
          Array<{ type: string; webSocketDebuggerUrl: string }>
        >,
    );
    const page = targets.find((target) => target.type === "page");
    if (!page) throw new Error("Chrome started without a page target.");
    return {
      browser,
      port,
      connection: await CdpConnection.connect(page.webSocketDebuggerUrl),
    };
  } catch (error) {
    try {
      browser.kill("SIGTERM");
    } catch {
      // The browser may already have exited.
    }
    throw error;
  }
}

export async function navigate(connection: CdpConnection, url: string) {
  const loaded = connection.waitForEvent("Page.loadEventFired", 30_000);
  const result = await connection.call<{ errorText?: string }>(
    "Page.navigate",
    {
      url,
    },
  );
  if (result.errorText) {
    throw new Error(`Navigation failed: ${result.errorText}`);
  }
  await loaded;
}
