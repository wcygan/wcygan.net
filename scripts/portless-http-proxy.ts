/**
 * Runs the shared Portless proxy over plain HTTP without asking for a password.
 *
 * `portless proxy start` uses sudo for every port below 1024. macOS requires
 * that only for a listener on a single address, so this one covers every address
 * and refuses connections from other computers.
 *
 * Usage: bun scripts/portless-http-proxy.ts <state folder> <port>
 */
import { rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { createProxyServer, RouteStore } from "portless";

const THIS_COMPUTER = /^(::1$|(::ffff:)?127\.)/;

const [stateFolder, port] = process.argv.slice(2);
const store = new RouteStore(stateFolder);
const server = createProxyServer({
  getRoutes: () => store.loadRoutes(),
  proxyPort: Number(port),
}) as Server;

server.on("connection", (socket) => {
  if (!THIS_COMPUTER.test(socket.remoteAddress ?? "")) socket.destroy();
});

server.listen(Number(port), () => {
  // Portless commands read these files to find the running proxy.
  store.ensureDir();
  writeFileSync(store.pidPath, String(process.pid));
  writeFileSync(store.portFilePath, port);
  for (const setting of ["proxy.tls", "proxy.tld", "proxy.lan"]) {
    rmSync(join(stateFolder, setting), { force: true });
  }
  console.log(`HTTP proxy listening on port ${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    rmSync(store.pidPath, { force: true });
    rmSync(store.portFilePath, { force: true });
    process.exit();
  });
}
