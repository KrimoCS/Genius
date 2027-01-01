// Run from the repository root after npm run build. No target URL or external requests.
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { Agent, get } from "node:http";
import { preview } from "vite";

const host = "127.0.0.1";
const cold = process.argv.includes("--cold");
const html = await readFile("dist/index.html", "utf8");
const paths = new Set(["/"]);
for (const [, path] of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) {
  assert.match(path, /^\/(?:[\w-]+\/)*[\w.-]+$/, "Only local build assets are allowed");
  paths.add(path);
}
// The stylesheet and the running app also request these on the first visit.
paths.add("/line.svg");
for (const file of await readdir("dist/assets")) {
  if (/^sky\.worker-[\w-]+\.js$/.test(file)) paths.add("/assets/" + file);
}
assert.ok([...paths].some((p) => p.endsWith(".js") && !p.includes("worker")));
assert.ok([...paths].some((p) => p.endsWith(".css")));
const assets = await Promise.all([...paths].map(async (path) => ({
  path, size: (await stat(path === "/" ? "dist/index.html" : "dist" + path)).size,
})));

// Use a fresh port and serve dist only, without project plugins, proxies or env files.
const server = await preview({
  configFile: false, envDir: false, appType: "mpa", logLevel: "warn",
  preview: { host, port: 0, strictPort: true, open: false },
});

function request(port, agent, { path, size }) {
  return new Promise((resolve, reject) => {
    // A fixed numeric address, no DNS or redirect following, and one request per visitor at a time.
    const req = get({ host, port, path, agent, signal: AbortSignal.timeout(15_000) }, (res) => {
      let received = 0;
      res.on("data", (chunk) => { received += chunk.length; });
      res.on("error", reject);
      res.on("end", () => {
        if (res.statusCode !== 200 || received !== size) {
          reject(new Error(`${path} returned ${res.statusCode} and ${received}/${size} bytes`));
        } else resolve(req.reusedSocket);
      });
    });
    req.on("error", reject);
  });
}

async function wave(port, visitors) {
  const clients = Array.from({ length: visitors }, () => new Agent({ keepAlive: true, maxSockets: 1 }));
  let requests = 0, reused = 0;
  async function visit(client) {
    const begin = performance.now();
    for (const asset of assets) {
      const existing = await request(port, client, asset);
      if (asset.path === "/" && existing) reused++;
      requests++;
    }
    return performance.now() - begin;
  }
  let results, seconds;
  try {
    // Establish each socket with a tiny static GET before starting all visits together.
    // --cold also measures the host's TCP accept queue during a simultaneous start.
    if (!cold) {
      const probe = assets.find(({ path }) => path === "/line.svg");
      for (let i = 0; i < visitors; i += 50) {
        await Promise.all(clients.slice(i, i + 50).map((c) => request(port, c, probe)));
      }
    }
    const start = performance.now();
    results = await Promise.allSettled(clients.map(visit));
    seconds = (performance.now() - start) / 1000;
  } finally {
    for (const client of clients) client.destroy();
  }
  const times = results.filter((r) => r.status === "fulfilled").map((r) => r.value).sort((a, b) => a - b);
  const failed = visitors - times.length;
  if (!cold && reused !== visitors) {
    process.exitCode = 1;
    console.error(`Only ${reused} of ${visitors} visitors reused their probe connection`);
  }
  if (failed) {
    process.exitCode = 1;
    console.error(results.find((r) => r.status === "rejected").reason);
  }
  const percentile = (p) => Math.round(times[Math.ceil(times.length * p) - 1]) || 0;
  return {
    visitors, reused, failed, requests, seconds: +seconds.toFixed(2),
    visitsPerSecond: +(times.length / seconds).toFixed(1),
    p50ms: percentile(0.5), p95ms: percentile(0.95), maxMs: percentile(1),
  };
}

try {
  const { address, port } = server.httpServer.address();
  assert.equal(address, host);
  console.log(`Local production assets on ${host}:${port}`, cold ? "cold" : "connected", assets);
  const warmup = await wave(port, 1);
  assert.equal(warmup.failed, 0, "Check the production build before running the load test.");
  for (const visitors of [100, 500, 1000]) console.log(await wave(port, visitors));
} finally {
  await server.close();
}
