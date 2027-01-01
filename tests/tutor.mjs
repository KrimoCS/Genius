import assert from "node:assert/strict";
import { test } from "node:test";
import { empty } from "../lib/freethink/model.ts";
import {
  begin, binarySearch, due, lessonsFor, recommend, recordSkill, respond, review, withSkill,
} from "../lib/freethink/tutor.ts";
import { askOnDevice, contextFor, modelStatus, parseFollowUp } from "../lib/freethink/tutor-ai.ts";

const notes = {
  id: "photo", title: "Lecture one", syllabus: false,
  text: [
    "Aperture is the opening in a lens that controls how much light enters the camera.",
    "Contrast is the difference between the light and dark areas of a photograph.",
    "Speed = distance / time",
    "Reflections echo in the lake, and reflections fade.",
  ].join("\n"),
};
const sample = lessonsFor([binarySearch]);
const topics = lessonsFor([notes]);
const [aperture, contrast, speed, gap] = topics;
function reply(lesson, step, answer, hint = false) {
  return respond(lesson, topics, step, { question: step.question, reply: answer, hint });
}

test("The dictionary lesson narrows a misconception before transferring it to a new situation", () => {
  assert.equal(sample.length, 5);
  const lesson = sample[0];
  let s = begin(lesson);
  assert.match(s.question, /dictionary/);
  s = reply(lesson, s, "I would guess.");
  assert.equal(s.stage, "probe");
  assert.match(s.question, /moon/);
  assert.ok(!s.question.includes(lesson.question.answer));
  s = reply(lesson, s, "look after moon because of alphabetical order");
  assert.equal(s.stage, "apply");
  assert.match(s.question, /prices/);
  s = reply(lesson, s, "random prices");
  assert.equal(s.stage, "apply");
  assert.match(s.question, /\$40/);
  s = reply(lesson, s, "the list has to be sorted");
  assert.equal(s.stage, "review");
  assert.equal(s.estimate, 3);
  assert.equal(s.turns[0].reply, "I would guess.");
});
test("Contradictory answers get a probe even when they include the expected keywords", () => {
  const [sorted, half, bounds, stopping, edge] = sample;
  let step = reply(sorted, begin(sorted), "random order");
  assert.equal(step.stage, "probe");
  step = reply(sorted, step, "not sorted");
  assert.equal(step.stage, "probe");
  assert.ok(step.estimate < 3);
  const advance = { stage: "apply", question: "How might you apply this idea?" };
  for (const [lesson, first, contradiction] of [
    [sorted, "In alphabetical order", "They don’t need to be sorted"],
    [half, "500", "Definitely not 10"],
    [bounds, "Move right", "Don't move the upper bound"],
    [stopping, "When no pages remain", "Yes, keep searching after the match"],
    [edge, "Check the one entry", "Not zero, one comparison"],
    [aperture, aperture.question.answer, "The lens opening doesn't affect light"],
  ]) {
    const apply = reply(lesson, begin(lesson), first);
    assert.equal(apply.stage, "apply", lesson.topic);
    for (const suggestion of [undefined, advance]) {
      const probe = respond(lesson, topics, apply, { question: apply.question, reply: contradiction }, suggestion);
      assert.notEqual(probe.stage, "review", lesson.topic);
      assert.ok(probe.estimate < 3, lesson.topic);
      assert.ok(reply(lesson, probe, contradiction).estimate < 3, lesson.topic);
    }
  }
  const stop = reply(stopping, begin(stopping), "No pages remain");
  assert.equal(reply(stopping, stop, "No, the word was already found.").estimate, 4);
  const empty = reply(edge, begin(edge), "One comparison");
  assert.equal(reply(edge, empty, "Zero, there's nothing to check.").estimate, 4);
});
test("Hints get more specific, lead to a finite review, and do not earn independent credit", () => {
  const lesson = sample[1];
  let s = begin(lesson);
  const seen = new Set([s.question]);
  for (let i = 0; i < 3; i++) {
    s = reply(lesson, s, "I need a hint", true);
    assert.ok(!seen.has(s.question));
    seen.add(s.question);
  }
  assert.equal(s.stage, "review");
  assert.equal(s.estimate, 1);
  assert.equal(s.turns.length, 3);
  assert.equal(reply(lesson, s, "again"), s);
});
test("Partial replies and neighboring concepts get different questions, never a canned correction", () => {
  const start = begin(aperture);
  const partial = reply(aperture, start, "the lens opening");
  assert.equal(partial.stage, "probe");
  assert.match(partial.question, /light/);
  const other = reply(contrast, begin(contrast), "a lens opening");
  assert.match(other.question, /Aperture/);
  assert.notEqual(other.question, partial.question);
  assert.ok(!other.question.includes(contrast.question.answer));
  const good = reply(aperture, start, aperture.question.answer);
  assert.equal(good.stage, "apply");
  assert.match(good.question, /example/);
  assert.equal(reply(aperture, good, "A wide lens opening lets in more light").estimate, 4);
  assert.equal(reply(aperture, start, "not " + aperture.question.answer).stage, "probe");
  assert.equal(review(partial).stage, "review");
  const previous = { ...aperture, level: 4 };
  const revisit = begin(previous);
  assert.match(revisit.question, /Teach a beginner/);
  const extend = reply(previous, revisit, aperture.question.answer);
  assert.match(extend.question, /mistake/);
  assert.equal(reply(previous, extend, "Show them how a wider lens lets in more light").estimate, 5);
});
test("Formulas and cloze questions don't give away missing answers in the map or first hint", () => {
  assert.equal(reply(speed, begin(speed), "Speed=distance*time").stage, "probe");
  assert.equal(reply(speed, begin(speed), "Speed=distance/time").stage, "apply");
  assert.equal(gap.topic, "Key idea 1");
  const s = begin(gap);
  assert.doesNotMatch(s.question, /reflections/i);
  assert.doesNotMatch(reply(gap, s, "something").question, /reflections/i);
  assert.equal(reply(gap, s, "reflections").stage, "apply");
  assert.deepEqual(lessonsFor([]), []);
  assert.deepEqual(lessonsFor([{ ...notes, text: "Chapter One" }]), []);
});
test("Long questions with a shared prefix stay distinct across saving, filtering and source renames", () => {
  const stem = "How does a photographer compensate for changing light when photographing";
  const source = { ...notes, title: "lecture notes", text: [
    stem + " fast moving wildlife?", "Raise the sensitivity to avoid a longer exposure.",
    stem + " a distant night sky?", "Use a long exposure on a tripod.",
  ].join("\n") };
  const list = lessonsFor([source]);
  assert.equal(list.length, 2);
  assert.notEqual(list[0].key, list[1].key);
  assert.match(list[0].topic, /wildlife/);
  assert.match(list[1].topic, /night sky/);
  const saved = withSkill(source, { topic: list[1].topic, level: 4, reviewed: 123 });
  const restored = lessonsFor([binarySearch, { ...saved, title: "Week two" }])
    .filter((l) => l.source === source.id);
  assert.deepEqual(restored.map((l) => l.key), list.map((l) => l.key));
  assert.deepEqual(restored.map((l) => l.level), [0, 4]);
});
test("Skill levels stay with their class and source, without student replies", () => {
  const twin = { ...notes, id: "photo2" };
  const course = { id: "a", name: "Art", materials: [notes, twin] };
  const original = { ...empty, courses: [course, { ...course, id: "b" }] };
  const mark = { level: 4, reviewed: 100, topic: aperture.topic };
  const next = recordSkill(original, "a", notes.id, mark);
  assert.deepEqual(next.courses[0].materials[0].skills, [mark]);
  assert.equal(next.courses[0].materials[1], twin);
  assert.equal(next.courses[1], original.courses[1]);
  assert.ok(!notes.skills);
  const restored = lessonsFor(JSON.parse(JSON.stringify(next.courses[0].materials)));
  assert.equal(restored.filter((l) => l.level === 4).length, 1);
  assert.equal(new Set(restored.map((l) => l.key)).size, restored.length);
  const changed = withSkill(next.courses[0].materials[0], { ...mark, level: 2 });
  assert.equal(changed.skills.length, 1);
  assert.equal(lessonsFor([changed])[0].level, 2);
  assert.equal(lessonsFor([twin])[0].level, 0);
});
test("Zero levels give unseen topics a turn, then return for review after exactly ten minutes", () => {
  const now = Date.UTC(2027, 1, 1, 12);
  const retryAt = now + 10 * 60_000;
  const list = sample.slice();
  let last = "";
  for (let i = 0; i < list.length; i++) {
    const next = recommend(list, last, now + i);
    assert.equal(next, sample[i]);
    list[i] = { ...next, level: 0, reviewed: now + i };
    last = next.key;
  }
  assert.equal(due(sample[0], retryAt), false);
  assert.equal(due(list[0], retryAt - 1), false);
  assert.equal(due(list[0], retryAt), true);
  assert.equal(recommend([...list, gap], "", retryAt - 1), gap);
  assert.equal(recommend([...list, gap], "", retryAt), list[0]);
  assert.equal(recommend([...list, gap], list[0].key, retryAt), gap);
});
test("Weaker topics come back sooner, due topics precede unseen ones and the next lesson rotates", () => {
  const day = 86400000;
  const low = { ...aperture, level: 1, reviewed: 0 };
  const high = { ...contrast, level: 5, reviewed: 0 };
  const list = [high, speed, low];
  assert.equal(due(low, day - 1), false);
  assert.equal(due(high, day), false);
  assert.equal(due(high, 14 * day), true);
  assert.equal(recommend(list, "", day - 1), speed);
  assert.equal(recommend(list, "", day), low);
  assert.equal(recommend(list, low.key, day), speed);
  assert.equal(recommend([high, low], "", 20 * day), low);
  assert.equal(recommend([low], low.key), low);
});
test("A model gets only a bounded note and exchange. Malformed, repeated and revealing output is ignored", () => {
  const turn = { question: "Which part of this changes?", reply: "my idea", unrelated: "private field" };
  const input = contextFor(aperture.question, Array(7).fill(turn));
  assert.equal(input.turns.length, 3);
  assert.deepEqual(Object.keys(input.turns[0]), ["question", "reply"]);
  assert.equal(JSON.stringify(input).includes("private field"), false);
  assert.equal(JSON.stringify(input).includes(notes.title), false);
  for (const question of ["Not a question.", "How? Why?", turn.question, "Visit https://example.org?",
    "Is it " + input.evidence + "?", "What is <img src=x>?", "What is your password?"]) {
    assert.equal(parseFollowUp(JSON.stringify({ stage: "apply", question }), input), undefined);
  }
  assert.equal(parseFollowUp("garbage", input), undefined);
  assert.equal(parseFollowUp(JSON.stringify({ stage: "probe", question: "Could it be reflections?" }),
    contextFor(gap.question, [])), undefined);
  const valid = { stage: "probe", question: "What changes when you widen the opening?" };
  assert.deepEqual(parseFollowUp(JSON.stringify(valid), input), valid);
});
test("On-device provider uses the model only if ready, handles cancellation and releases each session", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "LanguageModel");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "LanguageModel", previous);
    else delete globalThis.LanguageModel;
  });
  let ready = "downloadable", calls = 0, released = 0;
  const output = { stage: "probe", question: "Which part lets the light in?" };
  const input = contextFor(aperture.question, [{ question: "What is aperture?", reply: "lens" }]);
  globalThis.LanguageModel = {
    availability: async () => ready,
    create: async () => {
      calls++;
      return {
        prompt: async (data) => {
          assert.deepEqual(JSON.parse(data), input);
          return JSON.stringify(output);
        },
        destroy: () => { released++; },
      };
    },
  };
  const signal = new AbortController().signal;
  assert.equal(await modelStatus(), "downloadable");
  assert.equal(await askOnDevice(input, signal), undefined);
  assert.equal(calls, 0);
  ready = "available";
  assert.equal(await askOnDevice(input, AbortSignal.abort()), undefined);
  const result = await askOnDevice(input, signal);
  assert.deepEqual(result, output);
  assert.equal(calls, 1);
  assert.equal(released, 1);
  const s = begin(aperture);
  const next = respond(aperture, topics, s, { question: s.question, reply: "lens" }, result);
  assert.equal(next.question, output.question);
});
