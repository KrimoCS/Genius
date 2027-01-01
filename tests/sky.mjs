import { strict as assert } from "node:assert";
import { test } from "node:test";
import { animateSky } from "../app/sky-paint.ts";

const width = 50, height = 40;

function sky(t, gentle) {
  const callbacks = new Map();
  let ticket = 0;
  globalThis.requestAnimationFrame = (fn) => { callbacks.set(++ticket, fn); return ticket; };
  globalThis.cancelAnimationFrame = (id) => { callbacks.delete(id); };
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  let frame;
  const update = animateSky({
    canvas: { width, height },
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: ({ data }) => { frame = data.slice(); },
  });
  function run(running) {
    update({ running, gentle });
    assert.equal(callbacks.size, running ? 1 : 0);
  }
  function draw(now) {
    assert.equal(callbacks.size, 1);
    const drawFrame = callbacks.get(ticket);
    callbacks.clear();
    frame = undefined;
    drawFrame(now);
    assert.ok(frame, `Skipped a frame at ${now} ms`);
    for (let i = 3; i < frame.length; i += 4) {
      if (frame[i] !== 255) assert.fail(`Transparent pixel at ${(i - 3) / 4}`);
    }
    return frame;
  }
  return { run, draw };
}

// Mean absolute RGB channel change (0–255), measured independently in each
// quadrant so one fast-moving stripe cannot hide a motionless background.
function shifts(a, b) {
  const totals = [0, 0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const q = (y < height / 2 ? 0 : 2) + (x < width / 2 ? 0 : 1);
      const p = (y * width + x) * 4;
      for (let c = p; c < p + 3; c++) totals[q] += Math.abs(a[c] - b[c]);
    }
  }
  return totals.map((sum) => sum * 4 / (width * height * 3));
}

for (const gentle of [false, true]) {
  const mode = gentle ? "reduced" : "full";
  test(`The ${mode} gradient moves smoothly across the canvas each second`, (t) => {
    const { run, draw } = sky(t, gentle);
    run(true);
    let previous = draw(1000);
    for (let second = 1; second <= 3; second++) {
      const start = previous;
      for (let i = 1; i <= 60; i++) {
        const current = draw(second * 1000 + i * 1000 / 60);
        const delta = Math.max(...shifts(previous, current));
        assert.ok(delta > 0 && delta < 3, `Frozen frame or abrupt color change: ${delta}`);
        previous = current;
      }
      const change = shifts(start, previous);
      const moving = change.filter((value) => value >= (gentle ? 2.5 : 7));
      assert.ok(moving.length >= 3, `Second ${second} quadrant changes: ${change.map((v) => v.toFixed(2))}`);
    }
    run(false);
  });

  test(`The ${mode} gradient keeps its pace at 60 and 120 Hz and resumes without a jump`, (t) => {
    const sample = (hz) => {
      const { run, draw } = sky(t, gentle);
      run(true);
      for (let i = 0; i < hz; i++) draw(1000 + i * 1000 / hz);
      const before = draw(2000);
      run(false);
      run(true);
      run(true);
      assert.deepEqual(draw(60000), before);
      const after = draw(60000 + 1000 / 60);
      assert.notDeepEqual(after, before);
      run(false);
      return after;
    };
    assert.deepEqual(sample(60), sample(120));
  });
}
