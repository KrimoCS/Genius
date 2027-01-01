import type { Material, Planner, Skill } from "./model";
import { makeGuide } from "./study.ts";
import { exactMatch, questionsFor, type Question } from "./practice.ts";

export type Lesson = {
  key: string;
  source: string;
  topic: string;
  question: Question;
  level: number;
  reviewed?: number;
};
export type Turn = { question: string; reply: string; hint?: boolean };
export type Step = {
  stage: "recall" | "probe" | "apply" | "review";
  question: string;
  turns: Turn[];
  estimate: number;
};
export type FollowUp = { question: string; stage: "probe" | "apply" };
export const levels = [
  "New to me", "I recognize it", "I can follow along",
  "I can do it with help", "I can do it on my own", "I can teach it",
];
// Intervals are in days. Give a new topic another turn in ten minutes,
// leaving space for unseen topics even when several get a zero in a row.
export const intervals = [10 / (24 * 60), 1, 2, 4, 7, 14];

function questionLabel(prompt: string, number: number) {
  const text = prompt.replace(/\?$/, "");
  const chars = Array.from(text);
  const label = chars.length <= 76 ? text
    : chars.slice(0, 46).join("").replace(/\s+\S*$/, "") + " … " +
      chars.slice(-28).join("").replace(/^\S*\s+/, "");
  return "Q" + number + " · " + label;
}

export function lessonsFor(materials: Material[]): Lesson[] {
  const list: Lesson[] = [];
  for (const source of materials) {
    const seen = new Set<string>();
    const scores = new Map(source.skills?.map((s) => [s.topic, s]));
    const title = source.title.charAt(0).toUpperCase() + source.title.slice(1);
    let gaps = 0, longQuestions = 0;
    for (const question of questionsFor(makeGuide([source]).cards)) {
      // A cloze card's topic is the missing word. Never put it in the sidebar.
      let topic = question.topic.slice(0, 500);
      if (question.answer !== question.evidence) topic = "Key idea " + ++gaps;
      // Practice groups long Q&A prompts under the source title. Each needs
      // its own persistent skill, even when two prompts share a long prefix.
      else if (question.topic === title && question.prompt.length > 48 && question.prompt.endsWith("?"))
        topic = questionLabel(question.prompt, ++longQuestions);
      if (seen.has(topic)) continue;
      seen.add(topic);
      const score = scores.get(topic);
      list.push({
        key: JSON.stringify([source.id, topic]),
        source: source.id, topic, question,
        level: score && Number.isInteger(score.level) && levels[score.level] ? score.level : 0,
        reviewed: score?.reviewed,
      });
    }
  }
  return list;
}

// Scores belong to the saved source, so replacing its text or deleting it also
// removes stale progress. Never put the student's conversation in a planner.
export function withSkill(material: Material, skill: Skill): Material {
  return {
    ...material,
    skills: [...(material.skills || []).filter((s) => s.topic !== skill.topic), skill],
  };
}
export function recordSkill(plan: Planner, course: string, source: string, skill: Skill): Planner {
  return {
    ...plan,
    courses: plan.courses.map((c) => c.id !== course ? c : {
      ...c,
      materials: c.materials.map((m) => m.id === source ? withSkill(m, skill) : m),
    }),
  };
}

export function due(lesson: Lesson, now = Date.now()) {
  return lesson.reviewed !== undefined &&
    now >= lesson.reviewed + intervals[lesson.level] * 86_400_000;
}

// Serve overdue reviews before new material. When caught up, return to the
// weakest topics first. Don't immediately repeat the lesson just completed.
export function recommend(list: Lesson[], last = "", now = Date.now()) {
  const rank = (l: Lesson) => due(l, now) ? 0 : l.reviewed === undefined ? 1 : 2;
  const ordered = list.filter((l) => l.key !== last);
  return ordered.sort((a, b) =>
    rank(a) - rank(b) || a.level - b.level || (a.reviewed || 0) - (b.reviewed || 0),
  )[0] ?? list[0];
}

export const binarySearch: Material = {
  id: "binary-search", title: "Binary search", syllabus: false,
  text: [
    "Sorted input: The entries must be in order so a comparison tells us which side we can rule out.",
    "Halving the range: Each comparison eliminates about half of the remaining candidates.",
    "Search bounds: If the target is larger than the middle value, move the lower bound past the middle, and if it’s smaller, move the upper bound below the middle.",
    "Stopping rule: Stop on a match or when no candidates remain.",
    "Edge cases: With an empty list there is no match, and a single entry needs at most one comparison.",
  ].join("\n"),
};

// Each example has an opening, two progressively narrower probes and a transfer
// question. A student's own material always uses its own evidence instead.
const dictionary: Record<string, [string, string, string, string]> = {
  "Sorted input": [
    "How would you find a word in a paper dictionary without reading every page?",
    "You open to “moon” and want “river.” Which way would you turn, and why?",
    "If the pages were shuffled, could you still rule out the pages before “moon”?",
    "What would have to be true about a list of prices for that same trick to work?",
  ],
  "Halving the range": [
    "You open a 1,000-page dictionary in the middle. After one comparison, about how many pages are still possible?",
    "If the word comes before the middle page, which pages can you set aside?",
    "Try it with eight pages. After checking the middle, how many pages could still contain your word?",
    "If you keep halving 1,000 pages, about how many checks will it take to get down to one?",
  ],
  "Search bounds": [
    "You’re looking for 17 in a sorted list. The middle value is 12. Where should the next search begin?",
    "Could 17 be to the left of 12 in a list sorted from low to high?",
    "If 12 has already been ruled out, should the next range include it?",
    "If the middle value were 23 instead, which end of the search range would you move?",
  ],
  "Stopping rule": [
    "How would you know a word is missing from a dictionary?",
    "What happens when you check the last possible page and the word isn’t there?",
    "If the lower bound passes the upper bound, how many entries are left?",
    "If the first page you try contains the word, do you need to check any others? Why?",
  ],
  "Edge cases": [
    "What would you do differently if the list had just one entry?",
    "How many candidates are there before the first comparison?",
    "Would a second look at the same entry tell you anything new?",
    "How many comparisons should a search of an empty list make? Why?",
  ],
};

function dictionaryStep(lesson: Lesson) {
  return lesson.source === binarySearch.id && Object.hasOwn(dictionary, lesson.topic)
    ? dictionary[lesson.topic] : undefined;
}
export function begin(lesson: Lesson): Step {
  const { prompt } = lesson.question;
  const definition = prompt.match(/^Explain (.+) in your own words\.$/);
  const recall = definition ? "What do you already know about " + definition[1] + "?" : prompt;
  const opening = dictionaryStep(lesson)?.[0] ?? recall;
  return {
    stage: "recall", turns: [], estimate: 0,
    question: lesson.level >= 4 ? "Teach a beginner from memory. " + opening : opening,
  };
}

const skip = new Set("the and for from how with but have can into than that their its this what was where when are which they about does your them those these through each only will because also using much very some been has would could should there between under who why way did any not makes controls makes refers appear allows means used describes".split(" "));
function concepts(text: string) {
  return [...new Set(text.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu))]
    .filter((word) => word.length > 2 && word.length < 34 && !skip.has(word));
}
const uncertain = /^(?:i\s+)?(?:don[’']?t know|do not know|am not sure|not sure|idk|no idea|i[’']?m stuck|i[’']?m not sure|help|unsure)[.?! ]*$/i;
const negation = /\b(?:no|not|never|without|cannot|\w+n[’']t|cant|isnt|arent|doesnt|dont|wont|shouldnt)\b/i;

// A shared keyword is weak evidence if the student denies the idea. The
// last two sample challenges explicitly ask for a negative or zero answer.
function needsClarification(lesson: Lesson, reply: string, applying: boolean) {
  if (exactMatch(reply, lesson.question.answer)) return false;
  if (!dictionaryStep(lesson))
    return negation.test(reply) !== negation.test(lesson.question.answer);
  switch (lesson.topic) {
    case "Sorted input":
      return negation.test(reply.replace(/^no[.,!]\s+/i, "")) || /\b(?:random\w*|arbitrary|any order|shuffl\w*|unsorted|unordered|disordered)\b/i.test(reply);
    case "Stopping rule":
      return applying ? /\b(?:yes|keep searching|continue|not stop|\w+n[’']t stop)\b/i.test(reply)
        : /\b(?:still|keep|continue|not empty)\b/i.test(reply);
    case "Edge cases":
      if (applying) return /\b(?:not (?:zero|0)|one|once|1|more than)\b/i.test(reply);
  }
  return negation.test(reply);
}

function sampleProgress(lesson: Lesson, text: string, attempt: number) {
  switch (lesson.topic) {
    case "Sorted input": return /\b(sort(ed)?|order(ed)?|alphabet\w*|after|later|right|forward|half|middle|midpoint|center|centre)\b/i.test(text);
    case "Halving the range": return /\b(500|half|halve|five hundred)\b/i.test(text) ||
      (attempt === 3 && /\b(4|four)\b/i.test(text));
    case "Search bounds": return /\b(right|past|after|above|higher|greater|larger|next)\b/i.test(text);
    case "Stopping rule": return /\b(none|empty|nothing|exhausted|no (?:more|pages|entries)|cross|pass|zero|found)\b/i.test(text);
    case "Edge cases": return /\b(one|1|once|only|single|just)\b/i.test(text);
    default: return false;
  }
}

function applicationClue(lesson: Lesson, reply: string, cautious: boolean) {
  if (!dictionaryStep(lesson))
    return cautious ? "What would happen if you tried the opposite? Which version fits your notes?" : undefined;
  switch (lesson.topic) {
    case "Sorted input":
      if (cautious || !/\b(sort(ed)?|order(ed)?|ascending|descending|lowest|highest|increasing|decreasing)\b/i.test(reply))
        return "On a price list that jumps from $8 to $40 to $2, can one price tell you which way to look?";
      break;
    case "Halving the range":
      if (cautious || !/\b(10|ten)\b/i.test(reply))
        return "After five halvings you have about 32 pages left. How many more checks would bring you to one?";
      break;
    case "Search bounds":
      if (cautious || !/\b(upper|right|high|end|maximum)\b/i.test(reply))
        return "Could any price above 23 be your target of 17? Which bound rules those values out?";
      break;
    case "Stopping rule":
      if (cautious || !/\b(no|stop|found|done|already|match)\b/i.test(reply))
        return "Once you’ve found the word, what more would you need to know?";
      break;
    case "Edge cases":
      if (cautious || !/\b(0|zero|none|no|nothing)\b/i.test(reply))
        return "Which entry could you actually compare if the list were empty?";
  }
}

function probe(lesson: Lesson, list: Lesson[], turns: Turn[], cautious: boolean) {
  const { answer, prompt, evidence } = lesson.question;
  const last = turns.at(-1)!;
  const reply = last.reply;
  const attempt = turns.length;
  const sample = dictionaryStep(lesson);
  const matched = exactMatch(reply, answer);
  const words = new Set(concepts(reply));
  const title = new Set(concepts(lesson.topic));
  const terms = concepts(answer).filter((w) => !title.has(w));
  const mentioned = terms.filter((w) => words.has(w));
  const missing = terms.filter((w) => !words.has(w));
  const unsure = last.hint || uncertain.test(reply);
  const math = answer.includes("=");
  const short = answer !== evidence || terms.length < 2;
  const close = matched || (!math && !short &&
    mentioned.length >= Math.max(2, Math.ceil(terms.length * 0.55)));
  if (!unsure && !cautious && (close || (sample && sampleProgress(lesson, reply, attempt)))) {
    const follow = sample?.[3] ?? (math
      ? "Choose simple values. How could you check whether your result has the right units?"
      : answer !== evidence
        ? "How would you use that word in a different sentence with the same meaning?"
        : lesson.level >= 4
          ? "What mistake might a beginner make here, and how would you help them spot it?"
        : "What’s a real example of that idea, and why does it fit?");
    return { stage: "apply", question: follow } as const;
  }
  let question: string;
  if (sample) {
    question = sample[Math.min(attempt, 2)];
  } else if (math) {
    const operation = answer.split("=")[1].match(/[+*/×÷−-]/)?.[0];
    question = attempt === 1
      ? "Which quantities are you starting with, and what units should the result have?"
      : operation
        ? "What would the “" + operation + "” operation do to those units?"
        : "What could you substitute into the formula to check your reasoning?";
  } else if (answer !== evidence) {
    question = attempt === 1
      ? "Read the words on both sides of the gap. What kind of word belongs there?"
      : Array.from(answer).length > 2
        ? "The missing word begins with “" + Array.from(answer)[0] + "”. What would make the sentence work?"
        : "Which word would make the original sentence true?";
  } else if (short) {
    question = attempt === 1 ? "What clue in the question could help you narrow it down?"
      : "Can you rule out one possible answer and explain why?";
  } else {
    const mixup = !unsure && !mentioned.length && attempt === 1 && list.find((other) =>
      other !== lesson && other.topic !== lesson.topic &&
      concepts(other.question.answer).filter((w) => words.has(w)).length >= 2,
    );
    if (mixup) question = "Your idea sounds close to " + mixup.topic + ". What distinguishes it from " + lesson.topic + "?";
    else if (cautious && !unsure && mentioned.length && attempt === 1)
      question = "If you reversed that statement, which version would fit your notes? What makes you think so?";
    else if (attempt === 1 && mentioned.length && missing.length)
      question = "You mentioned “" + mentioned[0] + "”. How does it relate to “" + missing[0] + "”?";
    else if (attempt === 1)
      question = "Your notes mention “" + terms[0] + "”. How might that help you answer the question?";
    else if (terms.length > 2)
      question = "What connection can you make between “" + terms[0] + "” and “" + terms.at(-1) + "”?";
    else question = "Imagine a situation where this idea is missing. What would change?";
  }
  if (turns.some((t) => t.question === question)) question = prompt;
  return { stage: "probe", question } as const;
}

export function review(step: Step): Step {
  return { ...step, stage: "review", question: "How does your reasoning compare?" };
}

// Use independent retrieval and the amount of scaffolding to suggest a level.
// Wording overlap isn't a grade. The learner checks the source before saving.
export function respond(
  lesson: Lesson, list: Lesson[], step: Step, turn: Turn, generated?: FollowUp,
): Step {
  if (step.stage === "review") return step;
  const turns = [...step.turns, turn];
  const assisted = turns.some((t) => t.hint || uncertain.test(t.reply));
  const tried = !turn.hint && !uncertain.test(turn.reply);
  const cautious = needsClarification(lesson, turn.reply, step.stage === "apply");
  if (step.stage === "apply") {
    const clue = generated?.stage === "probe" ? generated.question
      : generated && !cautious ? undefined : applicationClue(lesson, turn.reply, cautious);
    if (tried && clue && !turns.some((t) => t.question === clue) && turns.length < 4)
      return { ...step, turns, question: clue, estimate: 2 };
    const independent = tried && !clue && (generated || dictionaryStep(lesson) || concepts(turn.reply).length >= 3)
      && !assisted && turns.length === 2;
    const estimate = independent ? (lesson.level >= 4 ? 5 : 4) : tried && !clue ? 3 : 2;
    return review({ ...step, turns, estimate });
  }
  const next = tried && generated && (!cautious || generated.stage === "probe")
    ? generated : probe(lesson, list, turns, cautious);
  const estimate = next.stage === "apply" ? (assisted || turns.length > 1 ? 3 : 4)
    : tried ? 2 : 1;
  const result = { ...next, turns, estimate };
  return turns.length >= 3 && next.stage === "probe" ? review(result) : result;
}
