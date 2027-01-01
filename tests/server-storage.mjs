import assert from "node:assert/strict";
import { test } from "node:test";
import { empty } from "../lib/freethink/model.ts";
import { loadHandlers, openDatabase } from "./storage/host.mjs";

const handlers = await loadHandlers();
const origin = "https://planner.example";
const lookup = "a".repeat(64);
const salt = "b".repeat(32);
const record = (letter, version = 0) => ({
  salt, nonce: "c".repeat(24), sealed: letter.repeat(24), version,
});
const material = { id: "note", title: "Notes", text: "Résumé", syllabus: false };
const course = { id: "one", name: "Art", color: "#6455d7", materials: [material] };
const item = {
  id: "work", course: course.id, title: "Sketch", kind: "Assignment",
  date: "2026-11-30", time: "12:00", details: "", done: false,
};
const plan = {
  ...empty,
  courses: [course],
  items: [item],
  acceptance: {
    terms: "2026-12-19", privacy: "2026-12-19", acceptedAt: "2026-12-20T12:00:00Z",
  },
};

function storage(t) {
  const db = openDatabase(t);
  async function send(user, method, body) {
    const path = method === "POST" ? "/api/profiles" : "/api/workspace";
    const request = new Request(origin + path, {
      method,
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const response = await db.as(user, () => handlers[method](request));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    return response;
  }
  return {
    db,
    get: (id) => send(id, "GET"),
    put: (id, data, version = 0) => send(id, "PUT", { data, version }),
    erase: (id) => send(id, "DELETE", { confirm: "erase-my-planners" }),
    read: (id, key = lookup) => send(id, "POST", { action: "read", lookup: key }),
    write: (id, data, key = lookup) =>
      send(id, "POST", { action: "write", lookup: key, ...data }),
    remove: (id, version, value = salt) =>
      send(id, "POST", { action: "delete", lookup, version, salt: value }),
  };
}

async function result(request, expected = 200) {
  const response = await request;
  assert.equal(response.status, expected);
  const value = await response.json();
  if (!response.ok) {
    assert.deepEqual(Object.keys(value), ["error"]);
    assert.equal(typeof value.error, "string");
  }
  return value;
}

test("Every storage handler requires a host session before preparing SQL", async (t) => {
  const api = storage(t);
  for (const id of [undefined, "  "]) {
    await result(api.get(id), 401);
    await result(api.put(id, plan), 401);
    await result(api.erase(id), 401);
    await result(api.read(id), 401);
    await result(api.write(id, record("A")), 401);
    await result(api.remove(id, 1), 401);
  }
  assert.equal(api.db.statements, 0);
});

test("Planner validation rejects unknown properties and missing courses before SQL", async (t) => {
  const api = storage(t);
  const extra = { selected: true };
  for (const changes of [
    extra,
    { acceptance: { ...plan.acceptance, ...extra } },
    { courses: [{ ...course, ...extra }] },
    { courses: [{ ...course, materials: [{ ...material, ...extra }] }] },
    { items: [{ ...item, ...extra }] },
    { items: [{ ...item, course: "removed" }] },
  ]) await result(api.put("owner", { ...plan, ...changes }), 400);
  assert.equal(api.db.statements, 0);
});

test("Study progress stores only a topic, review time and bounded level", async (t) => {
  const api = storage(t);
  const skill = { topic: "Contrast", reviewed: 1000, level: 4 };
  const data = (record) => ({ ...plan, courses: [
    { ...course, materials: [{ ...material, skills: [record] }] },
  ] });
  for (const change of [{ level: 6 }, { level: -1 }, { level: 1.5 }, { reviewed: -1 }, { reply: "text" }])
    await result(api.put("one", data({ ...skill, ...change })), 400);
  assert.equal(api.db.statements, 0);
  await result(api.put("one", data(skill)));
  assert.deepEqual((await result(api.get("one"))).data, data(skill));
});

test("Concurrent owners keep separate planners and profiles across three save cycles", async (t) => {
  const api = storage(t);
  const owners = Array.from({ length: 12 }, (_, i) => "owner-" + i);
  await Promise.all(owners.map(async (id, index) => {
    for (let version = 0; version < 3; version++) {
      const data = { ...plan, items: [{ ...item, title: id + " revision " + version }] };
      const profile = record(String.fromCharCode(65 + index + version), version);
      const next = { version: version + 1 };
      assert.deepEqual(await result(api.put(id, data, version)), next);
      assert.deepEqual(await result(api.write(id, profile)), next);
      assert.deepEqual(await result(api.get(id)), { data, ...next });
      assert.deepEqual(await result(api.read(id)), { record: { ...profile, ...next } });
    }
  }));
});

async function race(writes, version) {
  const responses = await Promise.all(writes);
  const winner = responses.findIndex((response) => response.ok);
  assert.notEqual(winner, -1);
  for (const [i, response] of responses.entries()) {
    if (i === winner) assert.deepEqual(await result(response), { version: version + 1 });
    else await result(response, 409);
  }
  return winner;
}

test("Only one of eight saves can create or update the same planner and profile version", async (t) => {
  const api = storage(t);
  const id = "owner";
  for (const version of [0, 1]) {
    const plans = Array.from("ABCDEFGH", (name) => ({
      ...plan, courses: [{ ...course, name: name + version }],
    }));
    const profiles = Array.from("ABCDEFGH", (letter) => record(letter + version, version));
    const planWinner = await race(plans.map((data) => api.put(id, data, version)), version);
    const profileWinner = await race(profiles.map((data) => api.write(id, data)), version);
    assert.deepEqual(await result(api.get(id)), {
      data: plans[planWinner], version: version + 1,
    });
    assert.deepEqual(await result(api.read(id)), {
      record: { ...profiles[profileWinner], version: version + 1 },
    });
  }
});

test("Profile deletion and replacement invalidate stale versions and salts", async (t) => {
  const api = storage(t);
  const id = "owner";
  await result(api.write(id, record("A")));
  assert.deepEqual(await result(api.read("other")), { record: null });
  await result(api.remove("other", 1), 409);
  await result(api.write("other", record("E")));
  await result(api.write("other", record("F", 1)));
  await result(api.write(id, record("B", 1)));
  await result(api.remove(id, 1), 409);
  assert.deepEqual(await result(api.read(id)), { record: record("B", 2) });
  assert.deepEqual(await result(api.remove(id, 2)), { deleted: true });
  assert.deepEqual(await result(api.read(id)), { record: null });
  const replacement = { ...record("C"), salt: "d".repeat(32) };
  await result(api.write(id, replacement));
  await result(api.write(id, record("D", 1)), 409);
  await result(api.remove(id, 1), 409);
  assert.deepEqual(await result(api.read(id)), { record: { ...replacement, version: 1 } });
  assert.deepEqual(await result(api.read("other")), { record: record("F", 2) });
});

test("Erasure clears all profiles and the planner for just the current owner", async (t) => {
  const api = storage(t);
  const keys = [lookup, "f".repeat(64)];
  for (const id of ["A", "B"]) {
    await result(api.put(id, plan));
    for (const key of keys) await result(api.write(id, record(id), key));
  }
  assert.deepEqual(await result(api.erase("A")), { deleted: true });
  assert.deepEqual(await result(api.get("A")), { data: empty, version: 0 });
  assert.deepEqual(await result(api.get("B")), { data: plan, version: 1 });
  for (const key of keys) {
    assert.deepEqual(await result(api.read("A", key)), { record: null });
    assert.deepEqual(await result(api.read("B", key)), { record: record("B", 1) });
  }
});

test("The planner limit counts UTF-8 bytes and leaves the last complete save intact", async (t) => {
  const api = storage(t);
  const bytes = 1_800_000 - Buffer.byteLength(JSON.stringify(plan));
  const details = "é".repeat(Math.floor(bytes / 2)) + "x".repeat(bytes % 2);
  const data = { ...plan, items: [{ ...item, details }] };
  assert.deepEqual(await result(api.put("owner", data)), { version: 1 });
  const before = api.db.statements;
  const over = { ...plan, items: [{ ...item, details: details + "x" }] };
  await result(api.put("owner", over, 1), 413);
  assert.equal(api.db.statements, before);
  const saved = await result(api.get("owner"));
  assert.equal(saved.version, 1);
  assert.equal(saved.data.items[0].details.length, details.length);
});

test("The profile limit accepts exactly 1,800,000 characters and refuses larger saves before SQL", async (t) => {
  const api = storage(t);
  const profile = { ...record("A"), sealed: "A".repeat(1_800_000) };
  assert.deepEqual(await result(api.write("owner", profile)), { version: 1 });
  const before = api.db.statements;
  await result(api.write("owner", { ...profile, version: 1, sealed: profile.sealed + "AAAA" }), 400);
  assert.equal(api.db.statements, before);
  const saved = await result(api.read("owner"));
  assert.equal(saved.record.version, 1);
  assert.equal(saved.record.sealed.length, profile.sealed.length);
});
