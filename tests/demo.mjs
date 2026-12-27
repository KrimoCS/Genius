import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { exactMatch, focusQuestions } from "../lib/freethink/practice.ts";

// Node requires explicit extensions for the imports Vite resolves in the app.
const source = new URL("../app/demo-data.ts", import.meta.url);
const hooks = registerHooks({
  resolve(name, context, next) {
    return next(context.parentURL === source.href && name.startsWith("../lib/") ? name + ".ts" : name);
  },
});
const { cards, course, dates, questions, sampleCalendar, schedule } =
  await import(source.href).finally(() => hooks.deregister());

test("Each walkthrough topic has its own practice question from the flashcard material", () => {
  assert.deepEqual(questions.map((q) => q.topic), ["Aperture", "Exposure", "Contrast"]);
  for (const { topic } of questions) {
    const [question] = focusQuestions(questions, [topic], 1);
    assert.equal(question.topic, topic);
    assert.ok(cards.some((card) => card.q === question.prompt && card.a === question.answer));
    const notes = course.materials.find((m) => m.title === question.from);
    assert.ok(notes.text.includes(question.answer));
    assert.ok(exactMatch(question.answer.toLowerCase(), question.answer));
  }
});

test("The sample file contains every scanned deadline once, labeled as a sample and without alarms", () => {
  assert.equal(dates.length, schedule.length);
  assert.deepEqual(dates.map((d) => d.date), ["2027-09-08", "2027-09-15", "2027-09-22"]);
  const file = sampleCalendar().replaceAll("\r\n ", "");
  const events = file.split("BEGIN:VEVENT\r\n").slice(1);
  assert.equal(events.length, dates.length);
  assert.doesNotMatch(file, /VALARM|ATTENDEE|ORGANIZER/);
  for (const [i, item] of dates.entries()) {
    assert.ok(schedule[i].endsWith(item.title));
    const event = events[i];
    assert.ok(event.includes("SUMMARY:" + item.title + " · " + course.name + " (sample)"));
    assert.ok(event.includes("DTSTART;VALUE=DATE:" + item.date.replaceAll("-", "")));
  }
});
