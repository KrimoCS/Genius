import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build, createServer, preview } from "vite";
import { empty } from "../../lib/freethink/model.ts";

async function componentServer(t) {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  return vite;
}

test("Profile and study views render untrusted labels as text", async (t) => {
  const vite = await componentServer(t);
  const { Account } = await vite.ssrLoadModule("/app/account.tsx");
  const { Guide } = await vite.ssrLoadModule("/app/guide.tsx");
  const label = "<mark>Sample</mark>";
  const course = { name: label, color: "#6455d7", materials: [] };
  for (const element of [
    createElement(Account, { current: { label }, plan: empty }),
    createElement(Guide, { course, items: [] }),
  ]) {
    const html = renderToStaticMarkup(element);
    assert.ok(html.includes("&lt;mark&gt;Sample&lt;/mark&gt;"));
    assert.ok(!html.includes(label));
  }
});

test("A fresh visit opens the syllabus upload and walkthrough without an age prompt", async (t) => {
  const vite = await componentServer(t);
  const { default: Genius } = await vite.ssrLoadModule("/app/page.tsx");
  const globals = {
    window: { location: new URL("http://localhost/") },
    sessionStorage: { getItem: () => null },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  const html = renderToStaticMarkup(createElement(Genius));
  assert.match(html, /<textarea\b[^>]*aria-label="Syllabus"/);
  assert.match(html, /<button\b[^>]*aria-label="Upload file"/);
  assert.match(html, /<button\b[^>]*aria-label="Dark mode"[^>]*aria-pressed="false"/);
  assert.match(html, /<section\b[^>]*aria-label="How Genius works"/);
  assert.doesNotMatch(html, /<select\b[^>]*id="age"|Choose your age group|Select age range/i);
});

test("The automatic walkthrough offers all five steps without a play prompt", async (t) => {
  const vite = await componentServer(t);
  const { Demo } = await vite.ssrLoadModule("/app/demo.tsx");
  const html = renderToStaticMarkup(createElement(Demo));
  assert.ok(html.includes('aria-label="How Genius works"'));
  assert.ok(html.includes(">Genius</span>"));
  for (const step of ["Syllabus", "Deadlines", "Flashcards", "Study", "Apple Calendar"])
    assert.ok(html.includes('aria-label="' + step + '"'), step);
  for (const target of ["scan", "tick", "flip", "topic", "answer", "check", "calendar"]) {
    assert.equal(html.split(`data-aim="${target}"`).length - 1, 1, target);
  }
  const calendar = html.match(/<button[^>]*data-aim="calendar"[^>]*>.*?<\/button>/s)?.[0];
  assert.ok(calendar?.includes("Preview dates"));
  assert.ok(html.includes("Download sample .ics"));
  assert.doesNotMatch(html, /aria-label="(?:play|pause|resume)\b/i);
  // Controls inside inactive scenes must be unreachable during the opening.
  assert.equal((html.match(/\sinert=""/g) ?? []).length, 5);
});

test("The walkthrough flashcard exposes only the active face and its next action", async (t) => {
  const vite = await componentServer(t);
  const { Demo, Flashcard } = await vite.ssrLoadModule("/app/demo.tsx");
  const { cards: [card] } = await vite.ssrLoadModule("/app/demo-data.ts");
  const tour = renderToStaticMarkup(createElement(Demo));
  const question = `${card.from} · Question ${card.q} Reveal answer`;
  const answer = `${card.from} · Answer ${card.a} Show question`;

  for (const back of [false, true]) {
    const html = renderToStaticMarkup(createElement(Flashcard, { back, flip() {} }));
    if (!back) assert.ok(tour.includes(html), "The tour starts with this question");
    assert.equal(html.match(/<button\b/g)?.length, 1);
    assert.match(html, /<button\b[^>]*type="button"/);
    // The other steps keep their own cursor targets, even on the answer side.
    const targets = Array.from(html.matchAll(/data-aim="([^"]+)"/g), (m) => m[1]);
    assert.deepEqual(targets, ["flip"]);
    const faces = html.split(/(?=<span\b[^>]*aria-hidden="(?:true|false)")/).slice(1);
    assert.deepEqual(faces.map((face) => ({
      hidden: /^<span\b[^>]*aria-hidden="true"/.test(face),
      text: face.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
    })), [
      { hidden: back, text: question },
      { hidden: !back, text: answer },
    ]);
  }
});

test("Production build keeps private configuration out of the browser", async (t) => {
  // The component renderer above starts Vite in development mode.
  process.env.NODE_ENV = "production";
  const canary = crypto.randomUUID();
  process.env.VITE_TEST_API_KEY = canary;
  t.after(() => { delete process.env.VITE_TEST_API_KEY; });
  await build({
    logLevel: "warn",
    plugins: [{
      name: "check-public-environment",
      configResolved(config) {
        assert.equal(config.env.PROD, true);
        assert.ok(!Object.hasOwn(config.env, "VITE_TEST_API_KEY"));
      },
    }],
  });
  for (const entry of await readdir("dist", { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = await readFile(join(entry.parentPath, entry.name));
    assert.ok(!file.includes(canary), "Unexpected test key in public files");
  }
  const server = await preview({
    preview: { host: "127.0.0.1", port: 0, open: false },
    logLevel: "warn",
  });
  t.after(() => server.close());
  const root = "http://127.0.0.1:" + server.httpServer.address().port;
  const get = (path) => fetch(root + path, {
    headers: { Accept: "text/html" },
    redirect: "error",
  });
  await t.test("The app loads only on the public routes", async () => {
    for (const path of ["/", "/index.html", "/?view=deadlines"]) {
      const res = await get(path);
      assert.equal(res.status, 200, path);
      assert.match(await res.text(), /<div id="root">/);
    }
    for (const path of ["/admin", "/admin/", "/api/profiles", "/api/workspace"]) {
      const res = await get(path);
      assert.equal(res.status, 404, path);
      assert.ok(!(await res.text()).includes('id="root"'));
    }
  });
  await t.test("The production response and static build restrict scripts and forms", async () => {
    const res = await get("/");
    const policy = res.headers.get("content-security-policy");
    const html = await res.text();
    assert.ok(html.includes("<title>Genius · Your semester, sorted</title>"));
    assert.ok(html.includes('property="og:site_name" content="Genius"'));
    assert.ok(html.includes('name="twitter:title" content="Genius · Your semester, sorted"'));
    const meta = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
    assert.ok(meta && meta.index < html.indexOf("<script"));
    assert.equal(policy, meta[1] + "; frame-ancestors 'none'");
    const rules = new Set(policy.split("; "));
    for (const rule of [
      "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'",
      "worker-src 'self'", "form-action 'none'", "object-src 'none'",
      "base-uri 'none'", "connect-src 'self' blob:",
    ])
      assert.ok(rules.has(rule), rule);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    const headers = await readFile("dist/_headers", "utf8");
    assert.ok(headers.includes("Content-Security-Policy: " + policy));
    const vercel = JSON.parse(await readFile("vercel.json", "utf8"));
    const deployed = vercel.headers.find(({ source }) => source === "/(.*)");
    const expected = headers.trim().split(/\r?\n/).slice(1).map((line) => {
      const separator = line.indexOf(": ");
      const key = line.slice(0, separator).trim();
      const value = line.slice(separator + 2);
      assert.equal(res.headers.get(key), value, key);
      return { key, value };
    });
    assert.deepEqual(deployed.headers, expected);
  });
});
