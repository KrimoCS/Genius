"use client";
import { useState, type ReactNode } from "react";
import { sessionRestriction } from "../lib/freethink/consent";
import { SkyFlow } from "./sky-flow";
import { Policies } from "./policies";
import { Appearance } from "./appearance";

const noop = () => {};
export function Access({
  children,
}: {
  children: (limited: boolean) => ReactNode;
}) {
  const [restriction] = useState(sessionRestriction);
  const [message, show] = useState("");
  if (restriction !== "blocked") return children(restriction === "restricted");

  return (
    <div className="shell welcomeScreen">
      <SkyFlow />
      <header>
        <span className="brand">
          <img src="/epiphany.svg" alt="" />
          Genius
        </span>
        <Appearance />
        <a className="nav" href="#help">
          Privacy &amp; help
        </a>
      </header>
      <main className="welcome">
        <div className="gate">
          <h1>Planner unavailable</h1>
          <p>
            This tab can’t open the planner. You can still read our policies
            or ask a parent to help you <a href="#help">remove saved data</a>.
          </p>
          {message && <p role="status">{message}</p>}
        </div>
      </main>
      <Policies mode="Syllabus" restore={noop} notify={show} restricted />
    </div>
  );
}
