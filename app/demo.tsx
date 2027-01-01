import { useEffect, useId, useRef, useState, type CSSProperties, type RefObject } from "react";
import {
  Aperture,
  BookOpen,
  CalendarDays,
  Check,
  CircleCheckBig,
  CircleX,
  Download,
  FileText,
  Layers,
  MousePointer2,
  RotateCw,
  ScanLine,
} from "lucide-react";
import { saveFile } from "../lib/freethink/model";
import { focusQuestions, type Question } from "../lib/freethink/practice";
import {
  cards, course, dates, firstQuestion, practiceQuestion, questions, reviewAnswer,
  sampleAnswer, sampleCalendar, schedule,
} from "./demo-data";
import "./demo.css";

const [card] = cards;
type Beat = { ms: number; target?: string; delay?: number; typing?: boolean };
type Point = { x: number; y: number };
const opening: Beat = { ms: 2450, target: "step-0", delay: 1230 };
const chapters: {
  name: string; short?: string; Icon: typeof FileText; lead: string; accent: string; beats: Beat[];
}[] = [
  { name: "Syllabus", Icon: FileText, lead: "Drop in your", accent: "syllabus", beats: [
    { ms: 2200, target: "scan", delay: 530 }, { ms: 2400, target: "step-1", delay: 1240 },
  ] },
  { name: "Deadlines", Icon: CircleCheckBig, lead: "See what’s", accent: "due next", beats: [
    { ms: 2050, target: "tick", delay: 530 }, { ms: 2380, target: "step-2", delay: 1200 },
  ] },
  { name: "Flashcards", short: "Cards", Icon: Layers, lead: "Turn notes into", accent: "flashcards", beats: [
    { ms: 2360, target: "flip", delay: 730 }, { ms: 3460, target: "step-3", delay: 2220 },
  ] },
  { name: "Study", Icon: BookOpen, lead: "Quiz yourself", accent: "by topic", beats: [
    { ms: 2380, target: "topic", delay: 850 }, { ms: 1580, target: "answer", delay: 460 },
    { ms: 1830, typing: true }, { ms: 1170, target: "check" },
    { ms: 5400, target: "step-4", delay: 4040 },
  ] },
  { name: "Apple Calendar", short: "Calendar", Icon: CalendarDays, lead: "Add dates to", accent: "Apple Calendar", beats: [
    { ms: 2310, target: "calendar", delay: 600 }, { ms: 3440 },
  ] },
];

// Follow real moving targets as the camera zooms, the layout wraps and the
// chapters change. A visual cursor never dispatches clicks, focus or downloads.
function usePointer(beat: Beat, active: boolean) {
  const pointer = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLElement>(null);
  const position = useRef<Point | null>(null);
  const path = useRef<{ clock: Animation; origin: typeof position.current } | null>(null);
  useEffect(() => {
    const el = pointer.current;
    const progress = line.current;
    const clock = progress?.getAnimations?.()[0];
    const frame = el?.parentElement;
    if (!active || !el || !frame || !clock) return;
    const target = beat.target && frame.querySelector<HTMLElement>(`[data-aim="${beat.target}"]`);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    // Resuming a paused scene must retrace the same curve at the same time.
    if (path.current?.clock !== clock)
      path.current = { clock, origin: beat === opening ? null : position.current };
    const { origin } = path.current;
    const delay = beat.delay ?? 0;
    let from = origin;
    let aim: Point | null = null;
    let settled: Point | null = null;
    let pressed = false;
    let raf = 0, wake = 0;
    let opacity = "";
    const fadeTo = (value: number) => {
      const next = String(value);
      if (next !== opacity) el.style.opacity = opacity = next;
    };
    // A transform does not resize the control. Measure it once at departure
    // and once after the zoom, then ease the small correction into the arc.
    const settleAt = beat.ms - 500;
    const resize = typeof ResizeObserver !== "undefined" && target
      ? new ResizeObserver(() => { aim = settled = null; }) : null;
    if (target && resize) {
      resize.observe(frame);
      resize.observe(target);
    }
    const draw = () => {
      if (line.current !== progress) return;
      const ms = Number(clock.currentTime ?? 0);
      if (target && ms >= delay) {
        if (!aim || (!settled && ms >= settleAt)) {
          const area = frame.getBoundingClientRect();
          const bounds = target.getBoundingClientRect();
          const center = {
            x: bounds.left - area.left + bounds.width * (beat.target === "answer" ? .2 : .55),
            y: bounds.top - area.top + bounds.height * .58,
          };
          from ??= { x: area.width * .6, y: area.height * .45 };
          aim ??= center;
          if (ms >= settleAt || beat.target?.startsWith("step-")) settled = center;
        }
        const correction = Math.min(1, Math.max(0, (ms - settleAt) / 290));
        const mix = correction * correction * (3 - 2 * correction);
        const x = aim.x + ((settled?.x ?? aim.x) - aim.x) * mix;
        const y = aim.y + ((settled?.y ?? aim.y) - aim.y) * mix;
        const t = Math.min(1, (ms - delay) / (beat.ms - delay - 175));
        const ease = t * t * (3 - 2 * t);
        const dx = from!.x - x;
        const dy = from!.y - y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const travel = reduced.matches ? Math.min(1, 125 / distance) : 1;
        const curve = Math.sin(ease * Math.PI) * Math.min(.19, 63 / distance);
        const point = {
          x: x + (dx * (1 - ease) + dy * curve) * travel,
          y: y + (dy * (1 - ease) - dx * curve) * travel,
        };
        position.current = point;
        const press = Math.max(0, 1 - (beat.ms - ms) / 130);
        const turn = Math.sin(t * Math.PI) * (dx > 0 ? -15 : 15) * travel;
        el.style.transform = `translate3d(${point.x}px,${point.y}px,0) rotate(${turn}deg) scale(${1 - .24 * press})`;
        fadeTo(origin && !reduced.matches && delay > 0 ? 1 : Math.min(1, (ms - delay) / 175));
        if (press > 0 && !pressed) {
          target.setAttribute("data-press", "");
          pressed = true;
        }
      } else if (origin) {
        // Keep the full sweep continuous. Shorter arcs fade out at the old
        // control and back in near the new one without a visible jump.
        const fade = reduced.matches || !target;
        const p = Math.min(ms / 385, 1);
        el.style.transform = `translate3d(${origin.x + (fade ? 18 * p * p : 0)}px,${origin.y}px,0) scale(${.76 + .24 * Math.min(1, ms / 135)})`;
        fadeTo(fade ? 1 - p * p : 1);
      } else {
        fadeTo(0);
      }
      // Only wake up during movement. The CSS clock continues to advance
      // while the cursor rests, regardless of the screen's refresh rate.
      const resting = !origin || ms >= (reduced.matches || !target ? 385 : 135);
      if (resting && !target) return;
      if (resting && ms < delay - 32)
        wake = window.setTimeout(() => { raf = requestAnimationFrame(draw); }, delay - ms - 24);
      else raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(wake);
      resize?.disconnect();
      if (target && pressed) target.removeAttribute("data-press");
    };
  }, [active, beat]);
  return { pointer, line };
}

// The opening and closing shot of the loop. Paths and icons share a 100 × 100 stage.
const orbits = [
  { x: 16, y: 25, path: "M40 49 Q31 16 16 25" },
  { x: 20, y: 76, path: "M39 51 Q32 83 20 76" },
  { x: 71, y: 20, path: "M54 41 Q59 13 71 20" },
  { x: 85, y: 54, path: "M65 50 Q79 43 85 54" },
  { x: 63, y: 81, path: "M49 57 Q50 88 63 81" },
];

function Opening() {
  return (
    <div className="demoOrbit" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {orbits.map(({ path }) => (
          <path key={path} d={path} pathLength="1" />
        ))}
      </svg>
      {orbits.map(({ x, y }, i) => {
        const { Icon, name } = chapters[i];
        return (
          <span className="demoSatellite" key={name}
            style={{ left: x + "%", top: y + "%", "--order": i } as CSSProperties}>
            <Icon />
          </span>
        );
      })}
      <div className="demoBrand">
        <img src="/epiphany.svg" alt="" />
        <span>Genius</span>
      </div>
    </div>
  );
}

function Syllabus({ scanned, scan }: { scanned: boolean; scan: (keyboard: boolean) => void }) {
  return (
    <div className="demoSheet demoDocument" data-scanned={scanned}>
      <div className="demoHeading">
        <span className="demoFile"><FileText /></span>
        <div>
          <strong>{course.name}</strong>
          <small>Sample syllabus · Fall 2027</small>
        </div>
        <button type="button" className="pill dark demoScan" data-aim="scan" aria-label="Scan sample syllabus"
          onClick={(event) => scan(event.detail === 0)}>
          {scanned ? <><Check /> {dates.length} dates</> : <><ScanLine /> Scan</>}
        </button>
      </div>
      <div className="demoPaper">
        {schedule.map((line) => {
          const [date, task] = line.split(" — ");
          return <div key={line}><mark>{date}</mark><span>{task}</span></div>;
        })}
      </div>
    </div>
  );
}

export function Flashcard({ back, flip }: { back: boolean; flip: () => void }) {
  return (
    <div className="demoDeck">
      <button type="button" className="demoCard" onClick={flip} data-back={back}>
        {[false, true].map((answer) => (
          <span key={String(answer)} className="demoFace demoSheet" aria-hidden={back !== answer}>
            <small><Aperture /> {card.from} · {answer ? "Answer" : "Question"}</small>
            <strong>{answer ? card.a : card.q}</strong>
            <span className="demoFlip" data-aim={answer ? undefined : "flip"}>
              <RotateCw /> {answer ? "Show question" : "Reveal answer"}
            </span>
          </span>
        ))}
      </button>
    </div>
  );
}

function DemoStudy({
  question,
  answer: value,
  revealed,
  typingClock,
  running,
  manual,
  interact,
}: {
  question: Question;
  answer: string;
  revealed: boolean;
  typingClock: RefObject<HTMLElement | null> | null;
  running: boolean;
  manual: boolean;
  interact: (topic: Question, text: string, showAnswer: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const answerId = useId();
  // A new letter only updates this form. Read the same animation clock as
  // the cursor so a pause, hidden page or delayed frame never skips ahead.
  const [letters, type] = useState(0);
  useEffect(() => {
    if (!typingClock) {
      type(0);
      return;
    }
    const line = typingClock.current;
    const clock = line?.getAnimations?.()[0];
    if (!clock || !running) return;
    let timer = 0, raf = 0;
    const tick = () => {
      if (typingClock.current !== line) return;
      const ms = Number(clock.currentTime ?? 0);
      const count = Math.min(sampleAnswer.length, Math.floor(ms / 115));
      type(count);
      if (count < sampleAnswer.length) {
        timer = window.setTimeout(() => {
          raf = requestAnimationFrame(tick);
        }, (count + 1) * 115 - ms);
      }
    };
    tick();
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [typingClock, running]);
  const answer = typingClock ? sampleAnswer.slice(0, letters) : value;
  const typing = !!typingClock || (!manual && !revealed && !!answer);
  const result = reviewAnswer(question, answer);
  const Status = result.kind === "incorrect" ? CircleX : result.kind === "correct" ? CircleCheckBig : BookOpen;
  return (
    <div className="demoStudy demoSheet">
      <div className="demoStudyHeading">
        <BookOpen aria-hidden="true" /> {question.from}
        <small>Pick a topic</small>
      </div>
      <div className="demoTopics" role="group" aria-label="Topics to practice">
        {questions.map(({ topic }) => (
          <button
            type="button"
            className="pill"
            key={topic}
            data-aim={topic === practiceQuestion.topic ? "topic" : undefined}
            aria-pressed={question.topic === topic}
            onClick={() => interact(focusQuestions(questions, [topic], 1)[0], "", false)}
          >
            {topic}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (revealed) input.current?.focus({ preventScroll: true });
        interact(question, revealed ? "" : answer, !revealed);
      }}>
        <label key={question.topic} htmlFor={answerId}>
          {question.prompt.split(" ").map((word, i) => (
            <span key={i} style={{ "--word": i } as CSSProperties}>{word} </span>
          ))}
        </label>
        <div className="demoAnswer">
          <div className="demoField" data-typing={typing}>
            <input
              id={answerId}
              aria-describedby={revealed ? answerId + "-notes" : undefined}
              ref={input}
              data-aim="answer"
              value={answer}
              placeholder={typing ? "" : "Your answer"}
              autoComplete="off"
              maxLength={300}
              onFocus={() => interact(question, manual ? answer : "", manual && revealed)}
              onChange={(e) => interact(question, e.target.value, false)}
            />
            {typing && <span aria-hidden="true">{answer}</span>}
          </div>
          <button type="submit" className="pill dark" data-aim="check">
            {revealed ? "Try again" : answer.trim() ? "Check answer" : "Show answer"}
          </button>
        </div>
      </form>
      <div className="demoReview" data-result={result.kind} aria-hidden={!revealed}>
        <div>
          <p className="demoFeedback" id={answerId + "-notes"}>
            <strong><Status aria-hidden="true" /> {result.title}</strong>
            {result.text}
          </p>
        </div>
      </div>
    </div>
  );
}

const firstDay = new Date(dates[0].date.slice(0, 7) + "-01");
const month = firstDay.toLocaleDateString("en-US", {
  month: "long", year: "numeric", timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", timeZone: "UTC",
});
const days = new Date(
  Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth() + 1, 0),
).getUTCDate();
const eventDays = dates.map(({ date }) => new Date(date).getUTCDate());

function DemoCalendar({ highlight, preview }: { highlight: boolean; preview: (show: boolean) => void }) {
  const [message, setMessage] = useState("");
  function download() {
    preview(true);
    try {
      saveFile(sampleCalendar(), "Genius-sample.ics", "text/calendar");
      setMessage("Open Genius-sample.ics in Apple Calendar.");
    } catch {
      setMessage("Couldn’t download the sample. Please try again.");
    }
  }
  return (
    <div className="demoCalendar demoSheet" data-highlight={highlight}>
      <div className="demoMonth" aria-hidden="true">
        <strong>{month}</strong>
        <div>
          {Array.from("SMTWTFS", (letter, i) => <b key={i}>{letter}</b>)}
          {Array.from({ length: days }, (_, i) => (
            <span
              key={i}
              data-event={eventDays.includes(i + 1)}
              style={{
                gridColumnStart: i === 0 ? firstDay.getUTCDay() + 1 : undefined,
                "--order": eventDays.indexOf(i + 1),
              } as CSSProperties}
            >
              {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="demoAgenda">
        <strong>{course.name}</strong>
        <small>{dates.length} sample events<span> · {month}</span></small>
        <button type="button" data-aim="calendar" className="demoPreview"
          aria-pressed={highlight} onClick={() => preview(!highlight)}>
          {highlight ? <Check /> : <CalendarDays />}
          {highlight ? "Dates highlighted" : "Preview dates"}
        </button>
        <ul>
          {dates.map(({ id, date, title }, i) => (
            <li key={id} style={{ "--order": i } as CSSProperties}>
              <time dateTime={date}>{dayLabel.format(new Date(date))}</time>
              {title}
            </li>
          ))}
        </ul>
      </div>
      <div className="demoExport">
        <small>{message || "Open in Apple Calendar for a one-time import."}</small>
        <button type="button" className="pill dark" onClick={download}>
          <Download aria-hidden="true" /> Download sample .ics
        </button>
      </div>
    </div>
  );
}

export function Demo() {
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const [chapter, setChapter] = useState(-1);
  const [phase, setPhase] = useState(0);
  const [question, setQuestion] = useState(firstQuestion);
  const [manualAnswer, setManualAnswer] = useState("");
  const [manual, setManual] = useState(false);
  const running = visible && !focused;
  const beats = chapters[chapter]?.beats ?? [opening];
  const beat = beats[phase];
  const last = phase === beats.length - 1;
  const duration = beats.reduce((total, cue) => total + cue.ms, 0);
  const start = beats.slice(0, phase).reduce((total, cue) => total + cue.ms, 0);
  const { pointer, line } = usePointer(beat, running && !manual);
  const example = chapter === 3 && (beat.target === "check" || last) ? sampleAnswer : "";

  useEffect(() => {
    let inView = false;
    const sync = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.1;
        sync();
      },
      { threshold: 0.1 },
    );
    observer.observe(stage.current!);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  function enter(next: number) {
    setChapter(next);
    setPhase(0);
    setManual(false);
    if (next === 3) {
      setQuestion(firstQuestion);
      setManualAnswer("");
    }
  }

  function interact(next: number, reveal = false) {
    setChapter(next);
    setPhase(reveal ? chapters[next].beats.length - 1 : 0);
    setManual(true);
  }

  // A single animation clock drives both the simulated clicks and the progress
  // line. No catch-up timers when the tab is in the background or someone types.
  function advance() {
    if (last || manual) {
      const finished = chapter === chapters.length - 1;
      if (finished) setDone([]);
      enter(finished ? -1 : chapter + 1);
    } else {
      if (beat.target === "tick" && !done.length) setDone([dates[0].title]);
      if (beat.target === "topic") setQuestion(practiceQuestion);
      setPhase(phase + 1);
    }
  }

  const clock = (
    <span className="demoLine" aria-hidden="true">
      <i ref={line} key={chapter + ":" + phase + ":" + manual} onAnimationEnd={advance} />
    </span>
  );

  return (
    <section
      aria-label="How Genius works"
      className="demo"
      data-running={running}
      data-manual={manual}
      data-closeup={!last && !manual && !focused}
      data-offscreen={!visible}
      style={{
        "--beat": (manual ? 7000 : beat.ms) + "ms",
        "--start": manual ? 0 : start / duration,
        "--finish": manual ? 1 : (start + beat.ms) / duration,
      } as CSSProperties}
      onFocus={(event) => setFocused(
        event.target.matches(":focus-visible") || !!event.target.closest(".demoStudy, .demoExport"),
      )}
      onBlur={() => setFocused(false)}
    >
      <div className="demoSteps" role="group" aria-label="Preview steps">
        {chapters.map(({ name, short, Icon }, index) => (
          <button
            type="button"
            key={name}
            aria-label={name}
            data-aim={"step-" + index}
            aria-pressed={chapter === index}
            onClick={() => enter(index)}
          >
            <Icon aria-hidden="true" />
            {short ? (
              <>
                <span className="demoLong">{name}</span>
                <span className="demoShort">{short}</span>
              </>
            ) : name}
            {chapter === index && clock}
          </button>
        ))}
      </div>
      <div className="demoStage" ref={stage} aria-live={running ? "off" : "polite"}>
        <div className="demoScene demoOpening" inert={chapter !== -1}>
          <Opening />
          {chapter === -1 && clock}
        </div>
        {chapters.map(({ name, lead, accent }, index) => {
          const revealed = chapter > index || (chapter === index && last);
          return (
            <div className="demoScene" key={name} inert={chapter !== index}
              data-reverse={index === 2 || index === 3}>
              <h2 className="demoTitle">
                <span>{lead}</span>{" "}
                <em>{accent}</em>
              </h2>
              <div className="demoArt">
                {index === 0 && (
                  <Syllabus scanned={revealed} scan={(keyboard) => {
                    interact(1);
                    if (keyboard) requestAnimationFrame(() =>
                      stage.current?.querySelector<HTMLButtonElement>(".demoTask")?.focus(),
                    );
                  }} />
                )}
                {index === 1 && (
                  <div className="demoList">
                    <div className="demoTally">
                      <span>{done.length} of {dates.length} complete</span>
                      <div className="demoTrack" aria-hidden="true">
                        <div style={{ transform: "scaleX(" + done.length / dates.length + ")" }} />
                      </div>
                    </div>
                    {dates.map(({ title, date }, i) => {
                      const checked = done.includes(title);
                      return (
                        <button type="button" key={title} className="demoTask"
                          aria-pressed={checked}
                          onClick={() => {
                            interact(1, true);
                            setDone(checked ? done.filter((t) => t !== title) : [...done, title]);
                          }}>
                          <span className="demoTick" data-aim={i === 0 ? "tick" : undefined}>
                            {checked && <Check aria-hidden="true" />}
                          </span>
                          <strong>{title}</strong>
                          <time dateTime={date}>{dayLabel.format(new Date(date))}</time>
                        </button>
                      );
                    })}
                  </div>
                )}
                {index === 2 && (
                  <Flashcard back={revealed} flip={() => interact(2, !revealed)} />
                )}
                {index === 3 && (
                  <DemoStudy question={question} answer={manual ? manualAnswer : example} revealed={revealed}
                    manual={manual} running={running} typingClock={!manual && beat.typing ? line : null}
                    interact={(topic, text, show) => {
                      setQuestion(topic);
                      setManualAnswer(text);
                      interact(3, show);
                    }} />
                )}
                {index === 4 && (
                  <DemoCalendar key={String(chapter === index)}
                    highlight={revealed}
                    preview={(show) => interact(4, show)} />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <span className="demoPointer" aria-hidden="true" ref={pointer}>
        <MousePointer2 />
        {chapter >= 0 && <i key={chapter + ":" + phase} />}
      </span>
    </section>
  );
}
