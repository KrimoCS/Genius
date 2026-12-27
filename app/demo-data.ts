import { calendar } from "../lib/freethink/calendar";
import type { Course, Deadline } from "../lib/freethink/model";
import { questionsFor } from "../lib/freethink/practice";
import { scan } from "../lib/freethink/scan";
import { makeGuide } from "../lib/freethink/study";

// The public walkthrough has no connection to the visitor's planner.
export const course: Course = {
  id: "sample-photography",
  name: "Intro to Photography",
  color: "#6455d7",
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
