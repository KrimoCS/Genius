import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  Aperture,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  Download,
  FileText,
  Layers,
  MousePointer2,
  Pause,
  Play,
  RotateCw,
  ScanLine,
} from "lucide-react";
import { saveFile, showDate } from "../lib/freethink/model";
import { exactMatch, focusQuestions } from "../lib/freethink/practice";
import {
  cards,
  course,
  dates,
  questions,
  sampleCalendar,
  schedule,
} from "./demo-data";
import "./demo.css";

const [card] = cards;
// Start practice with a fresh question after the aperture flashcard.
const firstQuestion = questions.find((q) => q.prompt !== card.q) ?? questions[0];
const chapters = [
  { name: "Syllabus", Icon: FileText },
  { name: "Deadlines", Icon: CalendarDays },
  { name: "Flashcards", short: "Cards", Icon: Layers },
  { name: "Study", Icon: BookOpen },
  { name: "Apple Calendar", short: "Calendar", Icon: CalendarPlus },
];
// Each scene has an action followed by a moment to read the result.
const delays = [2700, 1900, 2600, 2100, 2900, 3500, 3400, 3500, 1600, 3600];
const reducedMotion = "(prefers-reduced-motion: reduce)";

function Pointer() {
  return (
    <span className="demoPointer" aria-hidden="true">
      <MousePointer2 />
    </span>
  );
}

function DemoStudy({
  revealed,
  interact,
}: {
  revealed: boolean;
  interact: (showAnswer: boolean) => void;
}) {
  const [question, setQuestion] = useState(firstQuestion);
  const [answer, write] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const answerId = useId();
  const matched = exactMatch(answer, question.answer);
  return (
    <div className="demoStudy">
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
            aria-pressed={question.topic === topic}
            onClick={() => {
              setQuestion(focusQuestions(questions, [topic], 1)[0]);
              write("");
              interact(false);
            }}
          >
            {topic}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (revealed) {
          write("");
          input.current?.focus();
        }
        interact(!revealed);
      }}>
        <label htmlFor={answerId}>{question.prompt}</label>
        <div className="demoAnswer">
          <input
            id={answerId}
            aria-describedby={revealed ? answerId + "-notes" : undefined}
            ref={input}
            value={answer}
            placeholder="Your answer"
            autoComplete="off"
            maxLength={300}
            onFocus={() => interact(revealed)}
            onChange={(e) => {
              write(e.target.value);
              interact(false);
            }}
          />
          <button type="submit" className="pill dark">
            {revealed ? "Try again" : answer.trim() ? "Check answer" : "Show answer"}
            {!revealed && <Pointer />}
          </button>
        </div>
      </form>
      {revealed && (
        <p className="demoFeedback" id={answerId + "-notes"}>
          <strong>
            {matched ? "That matches your notes." : answer.trim()
              ? "Compare with your notes." : "Your notes say"}
          </strong>{" "}
          <q>{question.answer}</q>
        </p>
      )}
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

function DemoCalendar({ highlight, pause }: { highlight: boolean; pause: () => void }) {
  const [message, setMessage] = useState("");
  function download() {
    pause();
    try {
      saveFile(sampleCalendar(), "Freethink-sample.ics", "text/calendar");
      setMessage("Open Freethink-sample.ics in Apple Calendar to import the sample.");
    } catch {
      setMessage("Couldn’t download the sample. Please try again.");
    }
  }
  return (
    <div className="demoCalendar" data-highlight={highlight}>
      <div className="demoMonth" aria-hidden="true">
        <strong>{month}</strong>
        <div>
          {Array.from("SMTWTFS", (letter, i) => <b key={i}>{letter}</b>)}
          {Array.from({ length: days }, (_, i) => (
            <span
              key={i}
              data-event={eventDays.includes(i + 1)}
              style={i === 0 ? { gridColumnStart: firstDay.getUTCDay() + 1 } : undefined}
            >
              {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="demoAgenda">
        <h3>Apple Calendar</h3>
        <small>{dates.length} sample events<span> · {month}</span></small>
        <ul>
          {dates.map(({ id, date, title }) => (
            <li key={id}>
              <time dateTime={date}>{dayLabel.format(new Date(date))}</time>
              {title}
            </li>
          ))}
        </ul>
      </div>
      <div className="demoExport">
        <small>{message || "Open the file in Apple Calendar for a one-time import."}</small>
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
  const [paused, setPaused] = useState(() =>
    typeof window !== "undefined" && window.matchMedia(reducedMotion).matches,
  );
  const [keyboard, setKeyboard] = useState(false);
  const [frame, setFrame] = useState(0);
  const [done, setDone] = useState<string[]>([]);
  const [manual, setManual] = useState(false);
  const chapter = Math.floor(frame / 2);
  const running = visible && !paused && !keyboard;
  const duration = manual ? 6500 : delays[frame];

  useEffect(() => {
    let inView = false;
    const motion = window.matchMedia(reducedMotion);
    const respectMotion = () => {
      if (motion.matches) setPaused(true);
    };
    const sync = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.25;
        sync();
      },
      { threshold: 0.25 },
    );
    observer.observe(stage.current!);
    motion.addEventListener("change", respectMotion);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", respectMotion);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  // Drive the loop from the progress line, so pausing also holds its exact position.
  function advance() {
    if (frame === 2 && !done.length) setDone([dates[0].title]);
    if (frame === delays.length - 1) setDone([]);
    setManual(false);
    setFrame((frame + 1) % delays.length);
  }

  function jump(next: number) {
    setManual(true);
    setFrame(next);
  }

  return (
    <section
      aria-label="How Freethink works"
      className="demo"
      data-running={running}
      data-manual={manual}
      style={{
        "--beat": duration + "ms",
        "--start": frame % 2 ? 0.55 : 0,
        "--finish": frame % 2 ? 1 : 0.55,
      } as CSSProperties}
      onFocus={(e) => setKeyboard(e.target.matches(":focus-visible"))}
      onBlur={() => setKeyboard(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setPaused(true);
      }}
    >
      <div className="demoChrome">
        <span className="demoDots" aria-hidden="true">
          <i /><i /><i />
        </span>
        <div className="demoSteps" role="group" aria-label="Preview steps">
          {chapters.map(({ name, short, Icon }, index) => (
            <button
              type="button"
              key={name}
              aria-label={name}
              aria-pressed={chapter === index}
              onClick={() => jump(index * 2)}
            >
              <Icon aria-hidden="true" />
              {short ? (
                <>
                  <span className="demoLong">{name}</span>
                  <span className="demoShort">{short}</span>
                </>
              ) : name}
              {chapter === index && (
                <span className="demoLine" aria-hidden="true">
                  <i key={frame + ":" + manual} onAnimationEnd={advance} />
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="demoPause"
          aria-label={paused ? "Resume automatic preview" : "Pause automatic preview"}
          title={paused ? "Resume automatic preview" : "Pause automatic preview"}
          onClick={() => {
            setKeyboard(false);
            setPaused(!paused);
          }}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </div>
      <div className="demoStage" ref={stage} aria-live={running ? "off" : "polite"}>
        <div className="demoPage" key={chapter}>
          {chapter === 0 && (
            <>
              <div className="demoHeading">
                <span className="demoFile"><FileText /></span>
                <div>
                  <strong>{course.name}</strong>
                  <small>Sample syllabus · Fall 2027</small>
                </div>
                <button
                  type="button"
                  className="pill dark demoScan"
                  aria-label="Scan sample syllabus"
                  onClick={(event) => {
                    jump(2);
                    if (event.detail === 0)
                      requestAnimationFrame(() => stage.current?.querySelector("button")?.focus());
                  }}
                >
                  {frame === 0 ? <><ScanLine /> Scan</> : <><Check /> {dates.length} dates</>}
                  {frame === 0 && <Pointer />}
                </button>
              </div>
              <div className="demoPaper" data-scanned={frame === 1}>
                {schedule.map((line) => {
                  const [date, task] = line.split(" — ");
                  return (
                    <div key={line}>
                      <mark>{date}</mark>
                      <span>{task}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {chapter === 1 && (
            <>
              <div className="demoHeading">
                <span className="demoFile"><Aperture /></span>
                <div>
                  <strong>{course.name}</strong>
                  <small>Sample deadlines</small>
                </div>
                <span className="demoCount">{done.length} of {dates.length} complete</span>
              </div>
              <div className="demoTrack" aria-hidden="true">
                <div style={{ width: (100 * done.length) / dates.length + "%" }} />
              </div>
              {dates.map(({ title, date }, i) => {
                const checked = done.includes(title);
                return (
                  <button
                    type="button"
                    key={title}
                    className="demoTask"
                    aria-pressed={checked}
                    onClick={() => {
                      jump(3);
                      setDone(checked ? done.filter((t) => t !== title) : [...done, title]);
                    }}
                  >
                    <span className="demoTick">{checked && <Check aria-hidden="true" />}</span>
                    <strong>{title}</strong>
                    <time dateTime={date}>{showDate(date, false)}</time>
                    {i === 0 && frame === 2 && !done.length && <Pointer />}
                  </button>
                );
              })}
            </>
          )}
          {chapter === 2 && (
            <button
              type="button"
              className="demoCard"
              onClick={() => jump(frame === 5 ? 4 : 5)}
            >
              <small><Layers /> {card.from} · {frame === 5 ? "Answer" : "Question"}</small>
              <strong key={frame}>{frame === 5 ? card.a : card.q}</strong>
              <span className="demoFlip">
                <RotateCw /> {frame === 5 ? "Show question" : "Reveal answer"}
                {frame === 4 && <Pointer />}
              </span>
            </button>
          )}
          {chapter === 3 && (
            <DemoStudy
              revealed={frame === 7}
              interact={(reveal) => {
                setPaused(true);
                jump(reveal ? 7 : 6);
              }}
            />
          )}
          {chapter === 4 && (
            <DemoCalendar highlight={frame === 9 || manual} pause={() => setPaused(true)} />
          )}
        </div>
      </div>
    </section>
  );
}
