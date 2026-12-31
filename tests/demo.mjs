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
const { cards, course, dates, firstQuestion, practiceQuestion, questions, reviewAnswer,
  sampleAnswer, sampleCalendar, schedule } =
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

test("The Study walkthrough changes topic and explains its intentional mix-up from the notes", () => {
  assert.notEqual(firstQuestion.prompt, cards[0].q);
  assert.notEqual(practiceQuestion.topic, firstQuestion.topic);
  assert.equal(practiceQuestion.topic, "Contrast");
  assert.equal(exactMatch(sampleAnswer, practiceQuestion.answer), false);
  const result = reviewAnswer(practiceQuestion, sampleAnswer);
  assert.equal(result.kind, "incorrect");
  assert.match(result.title, /incorrect.*aperture/i);
  assert.match(result.text, /contrast.*light and dark/i);
  const aperture = questions.find((q) => q.topic === "Aperture");
  assert.match(aperture.answer, /opening in a lens/i);
  assert.equal(reviewAnswer(aperture, sampleAnswer).kind, "correct");
});

test("Sample practice checks actual notes and leaves unknown paraphrases open to comparison", () => {
  for (const q of questions) {
    assert.equal(reviewAnswer(q, q.answer).kind, "correct");
    assert.equal(reviewAnswer(q, "").text, q.answer);
    assert.equal(reviewAnswer(q, "An answer in my own words").kind, "compare");
    const other = questions.find((other) => other.topic !== q.topic);
    assert.equal(reviewAnswer(q, other.answer).kind, "incorrect");
  }
});

test("The sample file contains every scanned deadline once, labeled as a sample and without alarms", () => {
  assert.equal(dates.length, schedule.length);
  assert.deepEqual(dates.map((d) => d.date), ["2027-09-08", "2027-09-15", "2027-09-22"]);
  const file = sampleCalendar().replaceAll("\r\n ", "");
  assert.match(file, /^X-WR-CALNAME:Genius$/m);
  assert.ok(file.includes("PRODID:-//Genius//Semester Planner//EN"));
  const events = file.split("BEGIN:VEVENT\r\n").slice(1);
  assert.equal(events.length, dates.length);
  assert.doesNotMatch(file, /VALARM|ATTENDEE|ORGANIZER/);
  for (const [i, item] of dates.entries()) {
    assert.ok(schedule[i].endsWith(item.title));
    const event = events[i];
    assert.ok(event.includes("SUMMARY:" + item.title + " · " + course.name + " (sample)"));
    // Renaming the app must not change the identity of existing calendar items.
    assert.ok(event.includes("UID:" + item.id + "@freethink"));
    assert.ok(event.includes("DTSTART;VALUE=DATE:" + item.date.replaceAll("-", "")));
  }
});
