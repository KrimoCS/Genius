import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  Aperture,
  BookOpen,
  CalendarDays,
  Check,
  CircleCheckBig,
  Download,
  FileText,
  Layers,
  MousePointer2,
  RotateCw,
  ScanLine,
} from "lucide-react";
import { saveFile } from "../lib/freethink/model";
import { exactMatch, focusQuestions } from "../lib/freethink/practice";
import { cards, course, dates, questions, sampleCalendar, schedule } from "./demo-data";
import "./demo.css";

const [card] = cards;
const firstQuestion = questions.find((q) => q.prompt !== card.q) ?? questions[0];
const chapters = [
  { name: "Syllabus", Icon: FileText, lead: "Drop in your", accent: "syllabus", beats: [2600, 2100] },
  { name: "Deadlines", Icon: CircleCheckBig, lead: "See what’s", accent: "due next", beats: [2500, 2200] },
  { name: "Flashcards", short: "Cards", Icon: Layers, lead: "Turn notes into", accent: "flashcards", beats: [2700, 3600] },
  { name: "Study", Icon: BookOpen, lead: "Quiz yourself", accent: "by topic", beats: [3500, 3700] },
  { name: "Apple Calendar", short: "Calendar", Icon: CalendarDays, lead: "Add dates to", accent: "Apple Calendar", beats: [1700, 3900] },
];

function Pointer() {
  return (
    <span className="demoPointer" aria-hidden="true">
      <MousePointer2 />
    </span>
  );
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
        <button type="button" className="pill dark demoScan" aria-label="Scan sample syllabus"
          onClick={(event) => scan(event.detail === 0)}>
          {scanned ? <><Check /> {dates.length} dates</> : <><ScanLine /> Scan<Pointer /></>}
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

function Flashcard({ back, flip }: { back: boolean; flip: () => void }) {
  return (
    <div className="demoDeck">
      <button type="button" className="demoCard" onClick={flip} data-back={back}>
        {[false, true].map((answer) => (
          <span key={String(answer)} className="demoFace demoSheet" aria-hidden={back !== answer}>
            <small><Aperture /> {card.from} · {answer ? "Answer" : "Question"}</small>
            <strong>{answer ? card.a : card.q}</strong>
            <span className="demoFlip">
              <RotateCw /> {answer ? "Show question" : "Reveal answer"}
              {!answer && !back && <Pointer />}
            </span>
          </span>
        ))}
      </button>
    </div>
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
        <label key={question.topic} htmlFor={answerId}>
          {question.prompt.split(" ").map((word, i) => (
            <span key={i} style={{ "--word": i } as CSSProperties}>{word} </span>
          ))}
        </label>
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
      <div className="demoReview" aria-hidden={!revealed}>
        <div>
          <p className="demoFeedback" id={answerId + "-notes"}>
            <strong>
              {matched ? "That matches your notes." : answer.trim()
                ? "Compare with your notes." : "Your notes say"}
            </strong>{" "}
            <q>{question.answer}</q>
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

function DemoCalendar({ highlight, onDownload }: { highlight: boolean; onDownload: () => void }) {
  const [message, setMessage] = useState("");
  function download() {
    onDownload();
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
  const [second, setSecond] = useState(false);
  const [manual, setManual] = useState(false);
  const running = visible && !focused;
  const duration = manual ? 7000 : chapter < 0 ? 2400 : chapters[chapter].beats[Number(second)];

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

  function select(next: number, reveal = false) {
    setChapter(next);
    setSecond(reveal);
    setManual(true);
  }

  // A single animation clock drives both the simulated clicks and the progress
  // line. No catch-up timers when the tab is in the background or someone types.
  function advance() {
    if (chapter === 1 && !second && !done.length) setDone([dates[0].title]);
    if (chapter < 0 || second) {
      const last = chapter === chapters.length - 1;
      if (last) setDone([]);
      setChapter(last ? -1 : chapter + 1);
      setSecond(false);
    } else {
      setSecond(true);
    }
    setManual(false);
  }

  const clock = (
    <span className="demoLine" aria-hidden="true">
      <i key={chapter + ":" + second + ":" + manual} onAnimationEnd={advance} />
    </span>
  );

  return (
    <section
      aria-label="How Genius works"
      className="demo"
      data-running={running}
      data-manual={manual}
      data-chapter={chapter}
      data-offscreen={!visible}
      style={{
        "--beat": duration + "ms",
        "--start": second ? 0.52 : 0,
        "--finish": second ? 1 : 0.52,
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
            aria-pressed={chapter === index}
            onClick={() => select(index)}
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
          const revealed = chapter > index || (chapter === index && second);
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
                    select(1);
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
                            select(1, true);
                            setDone(checked ? done.filter((t) => t !== title) : [...done, title]);
                          }}>
                          <span className="demoTick">{checked && <Check aria-hidden="true" />}</span>
                          <strong>{title}</strong>
                          <time dateTime={date}>{dayLabel.format(new Date(date))}</time>
                          {i === 0 && !revealed && !done.length && <Pointer />}
                        </button>
                      );
                    })}
                  </div>
                )}
                {index === 2 && (
                  <Flashcard back={revealed} flip={() => select(2, !second)} />
                )}
                {index === 3 && (
                  <DemoStudy key={String(chapter === index)} revealed={revealed}
                    interact={(show) => select(3, show)} />
                )}
                {index === 4 && (
                  <DemoCalendar key={String(chapter === index)}
                    highlight={revealed || (chapter === index && manual)}
                    onDownload={() => select(4, true)} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
