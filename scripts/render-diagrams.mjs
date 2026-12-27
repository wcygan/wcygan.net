import { createServer } from "node:http";
import {
  access,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { spawn } from "node:child_process";
import net from "node:net";
import {
  gold,
  ground,
  materials,
  page,
  systems,
} from "../src/pieces/tokens.ts";

const root = resolve(import.meta.dirname, "..");
const diagramsDir = resolve(root, "src/diagrams");
const publicDir = resolve(root, "public");
// Freshness is keyed on this script too, so theme/config edits force a re-render.
const selfPath = resolve(import.meta.filename);

// Local Chrome is required to render. The script is best-effort: when no Chrome
// binary is found (e.g. the Cloudflare build container) it logs and exits 0 so
// the build keeps using the committed SVGs.
const CHROME_CANDIDATES = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

// This script is the sole owner of how Mermaid's diagrams look: the same faces,
// edges and lines as the pictures in `src/pieces`. Labels are SVG text and not
// HTML, so an <img> draws them the same way in every browser.
const { record, board, follow, second } = materials;
const fontFamily = "Inter, system-ui, sans-serif";
const mermaidConfig = {
  startOnLoad: false,
  securityLevel: "loose",
  logLevel: "error",
  theme: "base",
  // Sequence diagrams read this one, and not the size in the theme.
  fontSize: 14,
  htmlLabels: false,
  gitGraph: {
    diagramPadding: 6,
    // Removes the extra room Mermaid leaves for angled labels.
    rotateCommitLabel: false,
    showCommitLabel: false,
  },
  themeVariables: {
    git0: systems.database.line,
    git1: systems.queue.line,
    gitBranchLabel0: page.ground,
    gitBranchLabel1: page.ground,
    fontFamily,
    fontSize: "14px",
    background: page.ground,
    primaryColor: record.face,
    primaryBorderColor: record.edge,
    primaryTextColor: page.ink,
    secondaryColor: board.face,
    secondaryBorderColor: board.edge,
    tertiaryColor: ground.area,
    tertiaryBorderColor: board.edge,
    lineColor: ground.line,
    textColor: page.ink,
    titleColor: page.ink,
    edgeLabelBackground: page.ground,
    noteBkgColor: ground.area,
    noteBorderColor: board.edge,
    actorLineColor: record.edge,
    signalColor: ground.line,
    signalTextColor: page.ink,
  },
  themeCSS: `
    .node rect, .node polygon, rect.actor {
      stroke-width: 1px;
      filter: drop-shadow(1px 2px 1.5px rgb(33 32 28 / ${ground.shadowOpacity}));
    }
    .node rect, rect.actor { rx: 8px; ry: 8px; }
    .node .label tspan, text.actor tspan { font-weight: 600; }
    text.actor tspan { dominant-baseline: central; }
    .edgeLabel rect { opacity: 1; fill: ${page.ground}; }
    .flowchart-link { stroke-width: 1.5px; }
    .node.change rect, rect.actor[name="Browser"] { fill: ${second.face}; stroke: ${second.edge}; }
    .node.decision polygon { fill: ${gold.face}; stroke: ${gold.edge}; }
    .node.success rect { fill: color-mix(in srgb, ${systems.connector.line} 64%, white); stroke: ${systems.connector.line}; }
    .node.retry rect, rect.actor[name="Server"] { fill: ${follow.face}; stroke: ${follow.edge}; }
    .actor-line { stroke-width: 1px; stroke-dasharray: 5 3; }
    .messageLine0, .messageLine1 { stroke-width: 2px; }
    .messageLine0 { stroke: ${second.edge}; }
    .messageLine1 { stroke: ${follow.edge}; }
  `,
  flowchart: {
    useMaxWidth: true,
    curve: "basis",
    // The pictures begin where the text does.
    diagramPadding: 1,
    padding: 14,
    nodeSpacing: 44,
    rankSpacing: 44,
  },
  sequence: {
    useMaxWidth: true,
    diagramMarginX: 1,
    diagramMarginY: 8,
    actorMargin: 96,
    width: 100,
    height: 40,
    messageMargin: 32,
    boxMargin: 8,
    mirrorActors: false,
  },
};

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (await exists(candidate)) return candidate;
  }
  return null;
}

// Discover every `.mmd` under src/diagrams and mirror its path into public/.
// A sibling `<name>.css` becomes an inlined <style> in the SVG so charts that
// rely on styling stay self-contained when embedded via <img>.
async function collectDiagrams() {
  const diagrams = [];

  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (!entry.name.endsWith(".mmd")) continue;

      const relativePath = relative(diagramsDir, fullPath);
      const outputPath = resolve(
        publicDir,
        relativePath.replace(/\.mmd$/, ".svg"),
      );
      const cssPath = fullPath.replace(/\.mmd$/, ".css");
      diagrams.push({
        sourcePath: fullPath,
        outputPath,
        cssPath: (await exists(cssPath)) ? cssPath : null,
        id: relativePath.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, ""),
      });
    }
  }

  await walk(diagramsDir);
  return diagrams.sort((a, b) => a.sourcePath.localeCompare(b.sourcePath));
}

// Skip rendering when the SVG is newer than both its source and its sidecar CSS.
async function isUpToDate(diagram) {
  if (!(await exists(diagram.outputPath))) return false;
  const outputTime = (await stat(diagram.outputPath)).mtimeMs;
  const inputs = [diagram.sourcePath, diagram.cssPath, selfPath].filter(
    Boolean,
  );
  for (const input of inputs) {
    if ((await stat(input)).mtimeMs > outputTime) return false;
  }
  return true;
}

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolvePort(address.port));
    });
  });
}

function createRendererServer() {
  const html = `<!doctype html>
<meta charset="utf-8">
<div id="target"></div>
<script type="module">
  import mermaid from "/node_modules/mermaid/dist/mermaid.esm.mjs";

  window.renderMermaid = async (id, diagram, config) => {
    mermaid.initialize(config);
    return (await mermaid.render(id, diagram.trim())).svg;
  };

  window.__ready = true;
</script>`;

  return createServer(async (request, response) => {
    if (request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    if (request.url?.startsWith("/node_modules/")) {
      const filePath = resolve(root, `.${request.url}`);
      if (!filePath.startsWith(resolve(root, "node_modules"))) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }

      try {
        const body = await readFile(filePath);
        response.writeHead(200, {
          "Content-Type": filePath.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        });
        response.end(body);
        return;
      } catch {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
    }

    response.writeHead(404);
    response.end("Not found");
  });
}

async function listen(server, port) {
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolveListen);
  });
}

async function waitForBrowser(debugPort) {
  const url = `http://127.0.0.1:${debugPort}/json/version`;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch {
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }

  throw new Error("Timed out waiting for Chrome DevTools Protocol");
}

async function createCdpSession(webSocketDebuggerUrl) {
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    socket.addEventListener("open", resolveOpen, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let id = 1;
  const pending = new Map();

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (!message.id || !pending.has(message.id)) return;

    const { resolve: resolveMessage, reject } = pending.get(message.id);
    pending.delete(message.id);

    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolveMessage(message.result);
  });

  // Reject everything in flight if Chrome goes away mid-render, otherwise a
  // crashed browser leaves send() promises hanging and the build never returns.
  const failPending = (reason) => {
    for (const { reject } of pending.values()) reject(new Error(reason));
    pending.clear();
  };
  socket.addEventListener("close", () => failPending("CDP socket closed"), {
    once: true,
  });
  socket.addEventListener("error", () => failPending("CDP socket error"), {
    once: true,
  });

  function send(method, params = {}, sessionId) {
    return new Promise((resolveMessage, reject) => {
      const requestId = id;
      id += 1;
      pending.set(requestId, { resolve: resolveMessage, reject });
      socket.send(
        JSON.stringify({
          id: requestId,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        }),
      );
    });
  }

  return { socket, send };
}

async function evaluate(cdp, sessionId, expression) {
  const result = await cdp.send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  );

  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }

  return result.result.value;
}

async function waitForReady(cdp, sessionId) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await evaluate(cdp, sessionId, "window.__ready === true")) return;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }

  throw new Error("Timed out waiting for Mermaid renderer page");
}

async function waitForProcessExit(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolveExit) => child.once("exit", resolveExit));
}

// Bake the viewBox dimensions into width/height so the SVG has a stable
// intrinsic size, and drop max-width so CSS owns responsive sizing.
function makeStableSvg(svg) {
  return svg
    .replace(/\s*style="max-width: [^"]+"/, "")
    .replace(/<svg\b([^>]*)>/, (match, attributes) => {
      const viewBox = attributes.match(/\bviewBox="([^"]+)"/)?.[1];
      if (!viewBox) return match;

      const [, , width, height] = viewBox.split(/\s+/).map(Number);
      if (!Number.isFinite(width) || !Number.isFinite(height)) return match;

      const withoutSize = attributes
        .replace(/\swidth="[^"]*"/, "")
        .replace(/\sheight="[^"]*"/, "");

      return `<svg${withoutSize} width="${width}" height="${height}">`;
    });
}

function injectStyle(svg, css) {
  return svg.replace(
    /(<svg\b[^>]*>)/,
    (match) => `${match}<style>\n${css.trim()}\n</style>`,
  );
}

function readSvgSize(svg) {
  const width = svg.match(/<svg\b[^>]*\swidth="([^"]+)"/)?.[1];
  const height = svg.match(/<svg\b[^>]*\sheight="([^"]+)"/)?.[1];
  return { width, height };
}

async function renderAll(diagrams) {
  const chromePath = await findChrome();
  if (!chromePath) {
    console.log(
      "[render-diagrams] No Chrome binary found; keeping committed SVGs.",
    );
    return;
  }

  const serverPort = await getFreePort();
  const debugPort = await getFreePort();
  const userDataDir = await mkdtemp(join(tmpdir(), "wcygan-mermaid-render-"));
  const server = createRendererServer();

  await listen(server, serverPort);

  const chrome = spawn(chromePath, [
    "--headless=new",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "about:blank",
  ]);
  // Prevent an async spawn failure (e.g. the binary lost its exec bit between
  // the access() check and here) from crashing the process as an unhandled
  // 'error' event. The CDP wait below then times out and we skip gracefully.
  chrome.once("error", () => {});

  try {
    const { webSocketDebuggerUrl } = await waitForBrowser(debugPort);
    const cdp = await createCdpSession(webSocketDebuggerUrl);
    const { targetId } = await cdp.send("Target.createTarget", {
      url: `http://127.0.0.1:${serverPort}/`,
    });
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });

    await cdp.send("Runtime.enable", {}, sessionId);
    await waitForReady(cdp, sessionId);

    // Render each diagram in isolation: a syntax error in one .mmd must not
    // skip the others (they would silently keep stale committed SVGs).
    const failures = [];
    for (const diagram of diagrams) {
      try {
        const source = await readFile(diagram.sourcePath, "utf8");
        let svg = await evaluate(
          cdp,
          sessionId,
          `window.renderMermaid(${JSON.stringify(diagram.id)}, ${JSON.stringify(source)}, ${JSON.stringify(mermaidConfig)})`,
        );

        svg = makeStableSvg(svg);
        if (diagram.cssPath) {
          svg = injectStyle(svg, await readFile(diagram.cssPath, "utf8"));
        }

        await mkdir(dirname(diagram.outputPath), { recursive: true });
        await writeFile(diagram.outputPath, `${svg}\n`);

        const { width, height } = readSvgSize(svg);
        console.log(
          `${relative(root, diagram.sourcePath)} -> ${relative(root, diagram.outputPath)}  (${width} x ${height})`,
        );
      } catch (error) {
        failures.push(relative(root, diagram.sourcePath));
        console.error(
          `[render-diagrams] Failed: ${relative(root, diagram.sourcePath)}: ${error?.message ?? error}`,
        );
      }
    }

    await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
    cdp.socket.close();

    if (failures.length > 0) {
      throw new Error(`Failed to render ${failures.length} diagram(s)`);
    }
  } finally {
    chrome.kill("SIGTERM");
    await waitForProcessExit(chrome);
    server.close();
    await rm(userDataDir, { recursive: true, force: true });
  }
}

export async function renderDiagrams({ force = false } = {}) {
  const all = await collectDiagrams();
  if (all.length === 0) {
    console.log("[render-diagrams] No .mmd sources found.");
    return;
  }

  const pending = [];
  for (const diagram of all) {
    if (force || !(await isUpToDate(diagram))) pending.push(diagram);
  }

  if (pending.length === 0) {
    console.log("[render-diagrams] All SVGs up to date.");
    return;
  }

  await renderAll(pending);
}

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);

if (invokedDirectly) {
  renderDiagrams({ force: process.argv.includes("--force") }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
