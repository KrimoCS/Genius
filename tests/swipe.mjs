import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { plannerTabs, swipeOffset, usePlannerSwipe } from "../app/swipe.ts";

const point = (clientX, clientY = 120) => ({ clientX, clientY, identifier: 1 });

test("A swipe needs distance, a horizontal direction and a deliberate start", () => {
  assert.equal(swipeOffset(point(270), point(100), 360, 250), 1);
  assert.equal(swipeOffset(point(100), point(270), 360, 250), -1);
  for (const [from, to, ms] of [
    [point(180), point(155), 80], [point(180), point(60, 260), 220],
    [point(10), point(160), 260], [point(350), point(180), 260],
    [point(240), point(110), 950],
  ]) assert.equal(swipeOffset(from, to, 360, ms), 0);
});

// Render the hook, then deliver touch events without requiring a browser or a touch device.
function gestures(t) {
  class Element {
    constructor(...selectors) { this.selectors = selectors; }
    closest(query) { return query.split(", ").some((s) => this.selectors.includes(s)) ? this : null; }
  }
  const win = { innerWidth: 360, scrollY: 0, getSelection: () => null };
  const doc = { querySelector: () => null };
  for (const [key, value] of Object.entries({ window: win, document: doc, Element })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  const destinations = [], transitions = [];
  const fields = [];
  function run({ page = "Deadlines", target = new Element("#planner.workspace"),
    right = false, enabled = true, during = () => {} } = {}) {
    let handlers;
    function Harness() {
      handlers = usePlannerSwipe(page, enabled, (next) => destinations.push(next), (update, offset) => {
        transitions.push(offset);
        update();
      });
      return null;
    }
    renderToStaticMarkup(createElement(Harness));
    handlers.onTouchStart({
      target, currentTarget: { querySelectorAll: () => fields },
      timeStamp: 10, touches: [point(right ? 100 : 260)],
    });
    during(handlers);
    handlers.onTouchEnd({ timeStamp: 250, touches: [], changedTouches: [point(right ? 260 : 100)] });
  }
  return { run, destinations, fields, win, doc, Element, transitions };
}

test("Planner swipes advance a single section and stop at both ends", (t) => {
  const { run, destinations } = gestures(t);
  for (const page of plannerTabs) run({ page });
  for (const page of plannerTabs.toReversed()) run({ page, right: true });
  assert.deepEqual(destinations, ["Deadlines", "Drafts", "Study guides", "Drafts", "Deadlines", "Classes"]);
});

test("Interactive targets, edits, scrolling, multi-touch and dialogs keep control", (t) => {
  const { run, destinations, fields, win, doc, Element } = gestures(t);
  run({ enabled: false });
  for (const target of ["input", "textarea", "button", "select", "a", "summary", ".skillList"])
    run({ target: new Element("#planner.workspace", target) });
  run({ during: (h) => h.onTouchCancel() });
  run({ during: (h) => h.onTouchMove({ touches: [point(255, 185)] }) });
  run({ during: (h) => h.onTouchMove({ touches: [point(220), point(110)] }) });
  run({ during: () => { win.scrollY = 45; } });
  fields.push({ value: "Half a reply" });
  run();
  fields.pop();
  run({ during: () => { doc.querySelector = () => ({}); } });
  assert.deepEqual(destinations, []);
});

test("Study and demo rows use their own step buttons even at the last step", (t) => {
  const { run, destinations, Element, transitions } = gestures(t);
  const clicks = [];
  for (const selector of ["#planner .tabs", "#planner .demoSteps"]) {
    const row = new Element(selector, "button");
    let selected = 0;
    row.isConnected = true;
    row.querySelectorAll = () => [0, 1].map((index) => ({
      getAttribute: () => String(selected === index),
      click() { selected = index; clicks.push(index); },
    }));
    const page = selector.includes("demo") ? "Home" : "Study guides";
    run({ target: row, page });
    run({ target: row, page });
    run({ target: row, page, right: true });
  }
  assert.deepEqual(clicks, [1, 0, 1, 0]);
  assert.deepEqual(transitions, [1, -1]);
  assert.deepEqual(destinations, []);
});
