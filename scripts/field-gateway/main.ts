import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { isIP } from "node:net";
import { endpointUrl, validBearer } from "./access.ts";
import { SnapshotCache } from "./snapshot.ts";
import { localServer } from "./serve.ts";

const { values } = parseArgs({
  options: {
    snapshot: { type: "string" },
    upstream: { type: "string" },
    host: { type: "string", default: "127.0.0.1" },
    port: { type: "string", default: "5340" },
    ups: { type: "string" },
    "public-url": { type: "string" },
    "token-file": { type: "string" },
  },
});
const port = Number(values.port);
if (!values.snapshot || !Number.isInteger(port) || port < 1 || port > 65535 || !isIP(values.host)) {
  throw new Error("Use --snapshot FILE, an IP address for --host and a valid port.");
}
const upstream = values.upstream ? endpointUrl(values.upstream) : undefined;
const base = values["public-url"] ? endpointUrl(values["public-url"], true) : undefined;
let token: string | undefined;
if (values["token-file"] !== undefined) {
  try {
    token = (await readFile(values["token-file"], "utf8")).trim();
  } catch {
    throw new Error("The access token file could not be read.");
  }
  if (!validBearer(token)) throw new Error("The access token file must contain one token.");
}
const cache = new SnapshotCache(values.snapshot);
const now = () => Date.now() / 1000;
await cache.load(now());
const server = localServer({
  port,
  host: values.host,
  cache,
  ...(values.ups ? { ups: values.ups } : {}),
  ...(token ? { token } : {}),
  ...(base ? { base } : {}),
});
server.listen(port, values.host);
let timer: ReturnType<typeof setTimeout> | undefined;
let stopped = false;
async function sync() {
  if (!upstream || stopped) return;
  await cache.refresh(upstream, now());
  if (!stopped) timer = setTimeout(() => void sync(), 15 * 60 * 1000);
}
if (upstream) {
  cache.sync = "waiting";
  void sync();
}
const stop = () => {
  stopped = true;
  clearTimeout(timer);
  server.close();
};
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
