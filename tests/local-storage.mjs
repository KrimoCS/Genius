import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { empty } from "../lib/freethink/model.ts";

const source = new URL("../lib/freethink/storage.ts", import.meta.url);
const hooks = registerHooks({
  resolve(name, context, next) {
    return next(context.parentURL === source.href && name === "./model" ? "./model.ts" : name);
  },
});
const { storePlanner, getPlanner, readProfile, writeProfile, deleteProfile, eraseAll } =
  await import(source.href).finally(() => hooks.deregister());

// Each test owns a fresh synthetic browser. No real planner data or keys are used.
function browser(t, locks) {
  const data = Object.create({
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  });
  for (const [key, value] of Object.entries({ localStorage: data, navigator: { locks } })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  return data;
}
const lookup = "a".repeat(64);
const record = { version: 0, salt: "a".repeat(32), nonce: "c".repeat(24), sealed: "example" };

test("Simultaneous saves accept a version only once, even without Web Locks", async (t) => {
  browser(t);
  for (let version = 0; version < 10; version++) {
    for (const save of [
      () => storePlanner(empty, version),
      () => writeProfile(lookup, { ...record, version }),
    ]) {
      const results = await Promise.allSettled(Array.from({ length: 12 }, save));
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      for (const result of results.filter((r) => r.status === "rejected"))
        assert.match(result.reason.message, /changed|already uses/);
    }
    assert.equal((await getPlanner()).version, version + 1);
    assert.equal((await readProfile(lookup)).version, version + 1);
  }
});

test("A stale tab cannot overwrite or delete a replacement profile at the same version", async (t) => {
  browser(t);
  await writeProfile(lookup, record);
  const stale = await readProfile(lookup);
  await deleteProfile(lookup, stale.version, stale.salt);
  const replacement = { ...record, salt: "b".repeat(32), sealed: "replacement" };
  await writeProfile(lookup, replacement);
  await assert.rejects(writeProfile(lookup, stale), /changed/);
  await assert.rejects(deleteProfile(lookup, stale.version, stale.salt), /changed/);
  assert.deepEqual(await readProfile(lookup), { ...replacement, version: 1 });
});

test("Planner and profile mutations share one cross-tab write lock with erasure", async (t) => {
  const queue = [];
  const data = browser(t, {
    request(name, run) {
      return new Promise((resolve) => queue.push({ name, release: () => resolve(run()) }));
    },
  });
  data.setItem("unrelated", "keep");
  const creation = writeProfile(lookup, record);
  const save = storePlanner(empty, 0);
  assert.equal(await readProfile(lookup), null);
  assert.equal((await getPlanner()).version, 0);
  assert.equal(queue.length, 2);
  queue[0].release();
  queue[1].release();
  await Promise.all([creation, save]);
  const removal = deleteProfile(lookup, 1, record.salt);
  const erase = eraseAll();
  assert.equal(queue.length, 4);
  assert.equal(new Set(queue.map(({ name }) => name)).size, 1);
  queue[2].release();
  queue[3].release();
  await Promise.all([removal, erase]);
  assert.deepEqual(Object.keys(data), ["unrelated"]);
});
