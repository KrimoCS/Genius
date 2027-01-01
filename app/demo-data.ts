import { calendar } from "../lib/freethink/calendar";
import type { Course, Deadline } from "../lib/freethink/model";
import { exactMatch, focusQuestions, questionsFor, type Question } from "../lib/freethink/practice";
import { scan } from "../lib/freethink/scan";
import { makeGuide } from "../lib/freethink/study";

// The public walkthrough has no connection to the visitor's planner.
export const course: Course = {
  id: "sample-photography",
  name: "Intro to Photography",
  color: "#3975dc",
  materials: [{
    id: "sample-notes",
    title: "Exposure notes",
    syllabus: false,
    text: [
      "What is aperture?",
      "The opening in a lens that controls how much light enters the camera.",
      "What is exposure?",
      "The amount of light captured by the camera.",
      "What is contrast?",
      "The difference between the light and dark areas of a photograph.",
    ].join("\n"),
  }],
};
export const { cards } = makeGuide(course.materials);
export const questions = questionsFor(cards);
export const firstQuestion = questions.find((q) => q.prompt !== cards[0].q) ?? questions[0];
export const [practiceQuestion] = focusQuestions(questions, ["Contrast"], 1);
export const sampleAnswer = "Lens opening";

// Only flag a specific mix-up we can identify in these notes. A paraphrase
// that differs from the card's wording is still up to the student to assess.
export function reviewAnswer(question: Question, value: string) {
  const matches = (q: Question) =>
    exactMatch(value, q.answer) || (q.topic === "Aperture" && exactMatch(value, sampleAnswer));
  if (matches(question)) {
    return { kind: "correct", title: "That matches your notes.", text: question.answer };
  }
  const other = questions.find(matches);
  if (other) {
    return {
      kind: "incorrect",
      title: `Incorrect. That’s ${other.topic.toLowerCase()}.`,
      text: `${question.topic} is ${question.answer[0].toLowerCase()}${question.answer.slice(1)}`,
    };
  }
  return {
    kind: "compare",
    title: value.trim() ? "Compare with your notes." : "Your notes say",
    text: question.answer,
  };
}
export const schedule = [
  "Sep 8 — Aperture worksheet",
  "Sep 15 — Portrait project",
  "Sep 22 — Midterm exam",
];
export const dates: Deadline[] = scan(
  [course.name, "Fall 2027", ...schedule].join("\n"),
  2027,
).map((item) => ({
  ...item,
  id: course.id + "-" + item.date,
  course: course.id,
  done: false,
}));

// Include every example, even if checked off in the walkthrough. Keep alarms off.
export function sampleCalendar() {
  return calendar({
    courses: [{ ...course, name: course.name + " (sample)" }],
    items: dates,
    timezone: "UTC",
    paused: false,
  }, dates, false);
}
