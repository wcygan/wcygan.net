/** Serves a built site as a phone would get it, for `bench-start.ts`. */
import { spawnSync } from "node:child_process";
import { X509Certificate, createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { createSecureServer, type ServerHttp2Stream } from "node:http2";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

/** Bytes per millisecond, and milliseconds there and back. */
export const CONNECTIONS = {
  phone: { speed: 9_000 / 8, trip: 60 },
  cable: { speed: 60_000 / 8, trip: 20 },
  none: { speed: Infinity, trip: 0 },
};
/** Bytes in a packet, and how many of those a server sends before it has heard anything back. */
const PACKET = 1_460,
  FIRST = 10;

/** A file on its way, and when, in milliseconds since the visit began. */
export interface Sent {
  name: string;
  size: number;
  /** The browser asked for it, and got its first and its last byte. */
  asked: number;
  first: number;
  last: number;
}
interface Sending extends Sent {
  body: Uint8Array;
  /** So much of it is gone. */
  at: number;
  /** When the server can begin with it. */
  since: number;
  /** What the browser says about it: 0 matters most, and those that share take turns. */
  urgency: number;
  shares: boolean;
  put: (part: Uint8Array, last: boolean) => void;
}

/**
 * One connection for all files. The first round trip carries ten packets, and every packet that has arrived lets two more go, until the connection is full.
 * What matters most to the browser goes first, as on Cloudflare.
 */
export class Pipe {
  private sending: Sending[] = [];
  private window = 0;
  private away = 0;
  /** Word of packets that have arrived, on its way back. */
  private word: { at: number; size: number }[] = [];
  /** Packets on their way, the next one first. */
  private flying: { at: number; land: () => void }[] = [];
  private landing?: ReturnType<typeof setTimeout>;
  /** When the wire is free, and when the window last opened. */
  private free = 0;
  private opened = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private began = 0;
  bytes = 0;
  files: Sent[] = [];

  constructor(readonly kind: { speed: number; trip: number }) {}

  /** Call before every visit. */
  reset() {
    clearTimeout(this.timer);
    clearTimeout(this.landing);
    this.sending = [];
    this.word = [];
    this.flying = [];
    this.files = [];
    this.window = FIRST * PACKET;
    this.away = this.free = this.opened = this.began = this.bytes = 0;
  }

  send(
    name: string,
    body: Uint8Array,
    priority: string,
    put: Sending["put"],
  ): void {
    const now = performance.now();
    this.began ||= now;
    const file: Sending = {
      name,
      size: body.length,
      asked: now - this.began,
      first: 0,
      last: 0,
      body,
      at: 0,
      since: now + this.kind.trip / 2,
      urgency: Number(/u=(\d)/.exec(priority)?.[1] ?? 3),
      shares: /\bi\b/.test(priority),
      put,
    };
    this.files.push(file);
    if (this.kind.speed === Infinity) {
      this.bytes += body.length;
      file.first = file.last = file.asked;
      put(body, true);
      return;
    }
    this.sending.push(file);
    this.go();
  }

  /** Sends every packet whose time has come. Timers are late, but the times it counts with are exact. */
  private go() {
    clearTimeout(this.timer);
    const { speed, trip } = this.kind;
    for (;;) {
      const { sending, word } = this;
      if (!sending.length) return;
      while (this.away + PACKET > this.window) {
        const { at, size } = word[0];
        if (at > performance.now()) return this.wait(at);
        word.shift();
        this.away -= size;
        this.window += size;
        this.opened = at;
      }
      const start = Math.max(
        this.free,
        this.opened,
        Math.min(...sending.map((s) => s.since)),
      );
      if (start > performance.now()) return this.wait(start);
      const file = sending
          .filter((s) => s.since <= start)
          .reduce((a, b) =>
            b.urgency < a.urgency ||
            (b.urgency === a.urgency && a.shares && !b.shares)
              ? b
              : a,
          ),
        part = file.body.subarray(file.at, (file.at += PACKET)),
        last = file.at >= file.body.length;
      sending.splice(sending.indexOf(file), 1);
      // Those that take turns go to the end of the line.
      if (!last) file.shares ? sending.push(file) : sending.unshift(file);
      this.free = start + part.length / speed;
      this.away += part.length;
      this.bytes += part.length;
      word.push({ at: this.free + trip, size: part.length });
      const there = this.free + trip / 2;
      file.first ||= there - this.began;
      file.last = there - this.began;
      this.flying.push({ at: there, land: () => file.put(part, last) });
      if (this.flying.length === 1) this.land();
    }
  }
  private wait(until: number) {
    this.timer = setTimeout(
      () => this.go(),
      Math.max(0, until - performance.now()),
    );
  }
  /** Hands over what has arrived, one after the other, because timers of their own might change the order. */
  private land() {
    const { flying } = this;
    while (flying.length && flying[0].at <= performance.now())
      flying.shift()!.land();
    if (flying.length)
      this.landing = setTimeout(
        () => this.land(),
        Math.max(0, flying[0].at - performance.now()),
      );
  }
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  json: "application/json",
  svg: "image/svg+xml",
  avif: "image/avif",
  webp: "image/webp",
  woff2: "font/woff2",
};

/** Browsers only say what matters most to them over a safe connection. This makes the keys for one, and tells Chrome to trust them. */
export async function keys(folder: string) {
  const [key, cert] = ["key.pem", "cert.pem"].map((name) => join(folder, name)),
    made = spawnSync("openssl", [
      ..."req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost".split(
        " ",
      ),
      ...["-keyout", key, "-out", cert],
    ]);
  if (made.status !== 0) throw new Error(`openssl failed: ${made.stderr}`);
  const pem = { key: await readFile(key), cert: await readFile(cert) },
    mark = createHash("sha256")
      .update(
        new X509Certificate(pem.cert).publicKey.export({
          type: "spki",
          format: "der",
        }),
      )
      .digest("base64");
  return { pem, flag: `--ignore-certificate-errors-spki-list=${mark}` };
}

interface File {
  type: string;
  /** Text, which goes out compressed. */
  text?: string;
  body: Uint8Array;
}

/** Serves a built site. Computers remember shaders for good, so in every visit their numbers differ a little from all before. */
export async function serveBuilt(
  folder: string,
  pipe: Pipe,
  pem: { key: Buffer; cert: Buffer },
) {
  const files = new Map<string, Promise<File | null>>();
  const pack = (file: File) => {
      const { type, text } = file;
      if (text === undefined) return file;
      const changed = /html|javascript/.test(type)
        ? text.replace(/#version 300 es[^"`]*/g, (shader) =>
            shader.replace(
              /(?<![\w.])\d*\.\d{4,}(?!\d)/g,
              (n) => n + Math.floor(100 + Math.random() * 900),
            ),
          )
        : text;
      file.body = brotliCompressSync(changed, {
        // As quick as Cloudflare does it.
        params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
      });
      return file;
    },
    read = async (path: string): Promise<File | null> => {
      try {
        let name = join(folder, decodeURIComponent(path));
        if ((await stat(name)).isDirectory()) name = join(name, "index.html");
        const body = await readFile(name),
          type = TYPES[name.split(".").at(-1)!] ?? "application/octet-stream";
        return pack({
          type,
          body,
          text: /text|json|svg/.test(type) ? body.toString() : undefined,
        });
      } catch {
        return null;
      }
    },
    server = createSecureServer(pem);
  server.on("stream", (stream: ServerHttp2Stream, asked) => {
    const path = new URL(String(asked[":path"]), "https://localhost").pathname;
    stream.on("error", () => {});
    if (!files.has(path)) files.set(path, read(path));
    void files.get(path)!.then((file) => {
      if (!file) {
        stream.respond({ ":status": 404 });
        stream.end();
        return;
      }
      let begun = false;
      pipe.send(path, file.body, String(asked.priority ?? ""), (part, last) => {
        if (stream.destroyed) return;
        if (!begun)
          stream.respond({
            ":status": 200,
            "content-type": file.type,
            // As the real site does it. Without this, each worker would fetch the same code once more.
            "cache-control": path.startsWith("/assets/")
              ? "public, max-age=31536000, immutable"
              : "public, max-age=0, must-revalidate",
            ...(file.text !== undefined && { "content-encoding": "br" }),
          });
        begun = true;
        if (last) stream.end(part);
        else stream.write(part);
      });
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `https://localhost:${(server.address() as AddressInfo).port}/`,
    /** Call before every visit. Whatever was asked for before is made ready, because compressing would hold up the others. */
    async next() {
      for (const file of files.values()) {
        const f = await file;
        if (f && /html|javascript/.test(f.type)) pack(f);
      }
      pipe.reset();
    },
    stop: () => void server.close(),
  };
}
