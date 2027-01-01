import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight, ArrowUp, ChevronDown, Lightbulb, ListTree, RotateCcw, Sparkles,
} from "lucide-react";
import type { Material, Skill } from "../lib/freethink/model";
import {
  begin, binarySearch, due, intervals, lessonsFor, levels, recommend, respond,
  review, withSkill, type Lesson, type Turn,
} from "../lib/freethink/tutor";
import {
  askOnDevice, contextFor, enableModel, modelStatus,
} from "../lib/freethink/tutor-ai";
import { Blank } from "./ui";
import "./tutor.css";

const photography: Material = {
  id: "photography-example",
  title: "Intro to Photography",
  syllabus: false,
  text: [
    "Aperture is the opening in a lens that controls how much light enters the camera.",
    "Shutter speed is the length of time the camera exposes the sensor to light.",
    "Depth of field is the range of distances that appear sharp in a photograph.",
    "White balance is an adjustment that makes neutral colors appear neutral under different lighting.",
    "Contrast is the difference between the light and dark areas of a photograph.",
  ].join("\n"),
};

export function SampleStudy({ add, practice }: {
  add: () => void;
  practice?: (material: Material) => ReactNode;
}) {
  const [examples, setExamples] = useState([binarySearch, photography]);
  const [sample, choose] = useState(binarySearch.id);
  const [tutoring, tutor] = useState(true);
  const active = examples.find((m) => m.id === sample)!;
  return (
    <div className="sheet">
      <div className="between wrap sampleTools">
        {practice && (
          <div className="tabs" role="group" aria-label="Study tools">
            {["Tutor", "Practice"].map((name) => (
              <button key={name} aria-pressed={tutoring === (name === "Tutor")}
                className={tutoring === (name === "Tutor") ? "active" : ""} onClick={() => tutor(name === "Tutor")}>
                {name}
              </button>
            ))}
          </div>
        )}
        <label>Sample lesson
          <select className="compact" value={sample} onChange={(e) => choose(e.target.value)}>
            {examples.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
        </label>
      </div>
      <div hidden={!tutoring}>
        <Tutor key={sample} materials={examples} source={active.id} add={add} sample
          save={async (source, skill) => {
            setExamples((prev) => prev.map((m) => m.id === source ? withSkill(m, skill) : m));
            return true;
          }} />
      </div>
      {practice && <div hidden={tutoring}>{practice(active)}</div>}
    </div>
  );
}

type TutorProps = {
  materials: Material[];
  source?: string;
  add: () => void;
  save: (source: string, skill: Skill) => Promise<boolean>;
  sample?: boolean;
};

function Bars({ level }: { level: number }) {
  return (
    <span className="skillBars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= level ? "filled" : ""} />)}
    </span>
  );
}

function SkillMap({ list, active, select, sample }: {
  list: Lesson[]; active: Lesson; select: (l: Lesson) => void; sample?: boolean;
}) {
  const [search, filter] = useState("");
  const percent = Math.round(list.reduce((n, l) => n + l.level, 0) * 20 / list.length);
  const matches = list.filter((l) => l.topic.toLowerCase().includes(search.toLowerCase().trim()));
  const multiple = list.some((l) => l.source !== active.source);
  return (
    <aside className="skillMap" aria-label="Skill map">
      <div className="between">
        <h3><ListTree aria-hidden="true" /> Skill map</h3>
        <strong aria-label={percent + "% overall"}>{percent}%</strong>
      </div>
      {list.length > 8 && (
        <input type="search" aria-label="Find a topic" placeholder="Find a topic"
          value={search} onChange={(event) => filter(event.target.value)} />
      )}
      <div className="skillList">
        {matches.map((l) => (
          <button key={l.key} aria-pressed={l.key === active.key}
            aria-label={[l.topic, l.level + " out of 5", due(l) ? "Review due" : levels[l.level],
              multiple ? l.question.from : ""].filter(Boolean).join(", ")}
            onClick={() => { filter(""); select(l); }}>
            <span>{l.topic}</span>
            <span className="skillScore"><Bars level={l.level} />{l.level}/5</span>
            {(due(l) || multiple || l.reviewed !== undefined) && (
              <small>{[due(l) ? "Review due" : l.reviewed !== undefined ? levels[l.level] : "",
                multiple ? l.question.from : ""].filter(Boolean).join(" · ")}</small>
            )}
          </button>
        ))}
        {!matches.length && <small role="status">No matching topics.</small>}
      </div>
      <details>
        <summary>How levels work</summary>
        {levels.map((label, i) => <small key={label}>{i} · {label}</small>)}
        <small>The percentage is your average level out of five. Lower levels come back sooner.</small>
      </details>
      {sample && <small>Sample progress lasts until you leave Study.</small>}
    </aside>
  );
}

export function Tutor({ materials, source, save, add, sample }: TutorProps) {
  const list = useMemo(() => lessonsFor(source
    ? materials.filter((m) => m.id === source) : materials), [materials, source]);
  const [key, choose] = useState("");
  const [run, restart] = useState(0);
  const [mapOpen, toggle] = useState(false);
  const [status, announce] = useState("");
  const [complete, wrapUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const active = list.find((l) => l.key === key) ?? recommend(list);
  const [model, setModel] = useState<Awaited<ReturnType<typeof modelStatus>>>("unavailable");
  useEffect(() => {
    let live = true;
    modelStatus().then((value) => { if (live) setModel(value); });
    return () => { live = false; };
  }, []);
  if (!active) return (
    <Blank title="Give your tutor a starting point"
      desc="Add notes with a definition, a formula, or a question and answer to start a conversation."
      label="Add material" action={add} />
  );

  function focusQuestion() {
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(".tutorQuestion")?.focus());
  }
  function select(next: Lesson, reset = false) {
    wrapUp(false);
    choose(next.key);
    if (reset) restart((n) => n + 1);
    toggle(false);
    focusQuestion();
  }
  async function finish(level: number) {
    if (saving) return;
    setSaving(true);
    const skill = { topic: active.topic, level, reviewed: Date.now() };
    const ok = await save(active.source, skill);
    setSaving(false);
    if (!ok) {
      announce("Couldn’t save this level. Your answers are still here. Try again.");
      return;
    }
    announce(active.topic + " · " + level + "/5" + (sample ? " this session" : " saved"));
    const next = recommend(list, active.key);
    if (next === active || next.reviewed !== undefined && !due(next)) {
      wrapUp(true);
      toggle(true);
      focusQuestion();
    } else select(next, true);
  }
  return (
    <div className="tutor" ref={panel} data-map={mapOpen}>
      <div className="tutorMain">
        <div className="tutorBar">
          <div className="tutorIdentity"><span><Sparkles aria-hidden="true" /></span>Socratic tutor</div>
          <button className="tutorMapToggle pill" aria-expanded={mapOpen}
            onClick={() => toggle(!mapOpen)}>Skill map <ChevronDown /></button>
        </div>
        <div className="tutorStatus" role="status">{status}</div>
        {complete && list.every((l) => l.reviewed !== undefined) ? (
          <div className="tutorCurrent tutorSummary">
            <h3 className="tutorQuestion" tabIndex={-1}>You’ve covered every topic.</h3>
            <p>Pick a topic on your map or keep practicing the one that needs the most attention.</p>
            <button className="pill dark" onClick={() => select(recommend(list), true)}>
              Keep practicing <ArrowRight />
            </button>
          </div>
        ) : <Conversation key={JSON.stringify([active.key, active.question, run])}
          lesson={active} list={list} finish={finish} saving={saving} focus={focusQuestion}
          model={model} updateModel={setModel} restart={() => { announce(""); select(active, true); }} />}
      </div>
      <SkillMap list={list} active={active} sample={sample}
        select={(lesson) => { if (!saving) { announce(""); select(lesson); } }} />
    </div>
  );
}

type ModelStatus = Awaited<ReturnType<typeof modelStatus>>;

function Conversation({ lesson, list, focus, restart, finish, saving, model, updateModel }: {
  lesson: Lesson; list: Lesson[]; focus: () => void; restart: () => void;
  finish: (level: number) => void; saving: boolean;
  model: ModelStatus; updateModel: (status: ModelStatus) => void;
}) {
  const [step, setStep] = useState(() => begin(lesson));
  const [draft, write] = useState("");
  const [rating, rate] = useState<number>();
  const [pending, wait] = useState<"setup" | "reply" | null>(null);
  const [fallback, notify] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); }, []);
  const level = rating ?? step.estimate;
  const checking = step.stage === "review";
  const last = step.turns.at(-1);
  const earlier = step.turns.slice(0, -1);

  async function enable() {
    const task = new AbortController();
    controller.current = task;
    wait("setup");
    try {
      await enableModel(task.signal);
      if (!task.signal.aborted) updateModel(await modelStatus());
    } catch {
      if (!task.signal.aborted) notify(true);
    } finally {
      wait(null);
    }
  }
  async function send(hint = false) {
    if (pending || !hint && !draft.trim()) return;
    const turn: Turn = { question: step.question, reply: hint ? "I need a hint" : draft.trim(), hint };
    let suggestion;
    if (!hint && model === "available") {
      const task = new AbortController();
      controller.current = task;
      wait("reply");
      const timer = setTimeout(() => task.abort("timeout"), 8000);
      try {
        suggestion = await askOnDevice(contextFor(lesson.question, [...step.turns, turn]), task.signal);
      } catch { /* A busy model must not block the lesson. */ }
      finally { clearTimeout(timer); }
      if (task.signal.aborted && task.signal.reason !== "timeout") return;
      notify(!suggestion);
      wait(null);
    }
    const next = respond(lesson, list, step, turn, suggestion);
    setStep(next);
    if (!hint) write("");
    focus();
  }

  return (
    <>
      <div className="tutorTopic">
        <strong>{lesson.topic}</strong>
        <span>{lesson.level}/5</span>
        {due(lesson) && <span>Review due</span>}
      </div>
      {!!earlier.length && (
        <details className="tutorHistory">
          <summary>Earlier replies ({earlier.length})</summary>
          {earlier.map((t, i) => <div key={i}><p>{t.question}</p><b>{t.reply}</b></div>)}
        </details>
      )}
      {last && (
        <div className="tutorExchange" key={step.turns.length}>
          <p>{last.question}</p>
          <span>{last.reply}</span>
        </div>
      )}
      <div className="tutorCurrent" key={step.turns.length + step.stage}>
        <h3 className="tutorQuestion" tabIndex={-1}>{step.question}</h3>
        {checking ? (
          <>
            <div className="tutorNote">
              <small>{lesson.question.from}</small>
              <strong>{lesson.question.evidence}</strong>
            </div>
            <label className="tutorRating">Your level
              <select value={level} onChange={(e) => rate(Number(e.target.value))} disabled={saving}>
                {levels.map((title, i) => <option value={i} key={title}>{i}/5 · {title}</option>)}
              </select>
            </label>
            <small>Adjust the estimate after checking your notes. {level === 0
              ? "Review in 10 minutes."
              : "Review in " + intervals[level] + (intervals[level] === 1 ? " day." : " days.")}</small>
            <div className="tutorActions">
              <button className="text-button" disabled={saving} onClick={restart}><RotateCcw /> Try again</button>
              <button className="dark pill" disabled={saving} onClick={() => finish(level)}>
                {saving ? "Saving…" : list.length > 1 ? "Save & next" : "Save level"} <ArrowRight />
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <div className="tutorComposer">
              <textarea rows={3} value={draft} aria-label="Your reply" maxLength={900}
                placeholder="Share your thinking…" disabled={!!pending}
                onChange={(e) => write(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }} />
              <div className="tutorActions">
                <button type="button" className="text-button" onClick={() => void send(true)} disabled={!!pending}>
                  <Lightbulb /> {step.stage === "apply" ? "I’m not sure" : "Hint"}
                </button>
                <button className="pill dark" disabled={!draft.trim() || !!pending}>Send <ArrowUp /></button>
              </div>
            </div>
            {last && <button type="button" className="text-button tutorCompare" disabled={!!pending}
              onClick={() => { setStep(review(step)); focus(); }}>Compare with notes</button>}
          </form>
        )}
      </div>
      <small className="tutorMode" role="status">
        {pending ? pending === "setup" ? "Setting up on-device AI…" : "Thinking through your reply…"
          : fallback ? "Using guided questions. On-device AI couldn’t respond."
          : model === "available" ? "On-device AI · Check suggestions against your notes."
          : "Guided questions · Replies stay on this device."}
      </small>
      {model === "downloadable" && !checking && !pending && (
        <details className="tutorSetup">
          <summary>Use on-device AI</summary>
          <p>Your browser can download a model for more flexible questions. This may use several GB of data and disk space.</p>
          <button className="pill" onClick={() => void enable()}>Download model</button>
        </details>
      )}
      {pending && <button className="text-button" onClick={() => {
        controller.current?.abort();
        wait(null);
      }}>Cancel</button>}
    </>
  );
}
