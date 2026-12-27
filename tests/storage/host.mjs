import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { owner as disabledOwner } from "../../server/policy.ts";

// Only the host's session and D1 binding are simulated. Reuse the real policy.
export * from "../../server/policy.ts";
const sessions = new AsyncLocalStorage();
export async function owner() {
  return sessions.getStore()?.user ?? disabledOwner();
}
export const env = {
  get DB() {
    return sessions.getStore().DB;
  },
};

export async function loadHandlers() {
  const server = (name) => new URL("../../server/" + name, import.meta.url).href;
  const files = [server("route.ts"), server("profiles.ts")];
  const aliases = new Map([
    ["cloudflare:workers", import.meta.url],
    ["./policy", import.meta.url],
    ["../lib/freethink/model", server("../lib/freethink/model.ts")],
  ]);
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (files.includes(context.parentURL) && aliases.has(specifier))
        return { url: aliases.get(specifier), shortCircuit: true };
      return next(specifier, context);
    },
  });
  try {
    const [{ GET, PUT, DELETE }, { POST }] = await Promise.all(
      files.map((file) => import(file)),
    );
    return { GET, PUT, DELETE, POST };
  } finally {
    hooks.deregister();
  }
}

export function openDatabase(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of ["initial.sql", "profiles.sql"]) {
    const migration = new URL("../../server/" + file, import.meta.url);
    db.exec(readFileSync(migration, "utf8"));
  }

  let statements = 0;
  const DB = {
    prepare(sql) {
      statements++;
      const statement = db.prepare(sql);
      return {
        bind(...values) {
          return {
            first: () => statement.get(...values) ?? null,
            run: () => ({ meta: { changes: statement.run(...values).changes } }),
          };
        },
      };
    },
    batch(queries) {
      db.exec("BEGIN");
      try {
        const result = queries.map((query) => query.run());
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return {
    get statements() {
      return statements;
    },
    as: (user, handle) => sessions.run({ user, DB }, handle),
  };
}
