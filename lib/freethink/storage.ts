import { empty, type Planner } from "./model";
import type { Sealed } from "./profile";

const key = "freethink.planner.v1";
export const hosted = false;

// Serialize writes across tabs, including deletions. Keep each read/check/write
// synchronous so same-tab saves also work in browsers without Web Locks.
async function mutate<T>(run: () => T) {
  const locks = navigator.locks;
  return locks ? locks.request("freethink.storage.v1", run) : run();
}

function planner(): { data: Planner; version: number } {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : { data: empty, version: 0 };
}
export async function getPlanner() {
  return planner();
}
export function storePlanner(data: Planner, version: number) {
  return mutate(() => {
    if (planner().version !== version)
      throw new Error("This planner changed in another tab. Please refresh.");
    localStorage.setItem(key, JSON.stringify({ data, version: version + 1 }));
    return version + 1;
  });
}

function profile(lookup: string): Sealed | null {
  const raw = localStorage.getItem("freethink.profile." + lookup);
  return raw ? JSON.parse(raw) : null;
}
export async function readProfile(lookup: string) {
  return profile(lookup);
}
export function writeProfile(lookup: string, data: Sealed) {
  return mutate(() => {
    const found = profile(lookup);
    if (data.version === 0) {
      if (found) throw new Error("A profile already uses that login. Choose Log in.");
    } else if (!found || found.version !== data.version || found.salt !== data.salt) {
      throw new Error("Profile changed in another tab. Please refresh.");
    }
    const version = data.version + 1;
    localStorage.setItem(
      "freethink.profile." + lookup,
      JSON.stringify({ ...data, version }),
    );
    return version;
  });
}
export function deleteProfile(
  lookup: string,
  version: number,
  salt: string,
) {
  return mutate(() => {
    const found = profile(lookup);
    if (!found || found.version !== version || found.salt !== salt)
      throw new Error("Profile changed. Please log in again.");
    localStorage.removeItem("freethink.profile." + lookup);
  });
}
export function eraseAll() {
  return mutate(() => {
    for (const name of Object.keys(localStorage)) {
      if (name === key || /^freethink\.profile\.[0-9a-f]{64}$/.test(name))
        localStorage.removeItem(name);
    }
  });
}
