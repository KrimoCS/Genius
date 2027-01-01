import type { CSSProperties } from "react";
import type { Page } from "./ui";
import { plannerTabs } from "./swipe";
import "./swipe.css";

// Keep every destination available as a button when the main menu collapses.
export function PlannerTabs({ page, go }: { page: Page; go: (page: Page) => void }) {
  return (
    <nav className="plannerTabs" aria-label="Planner sections"
      style={{ "--tab-index": plannerTabs.indexOf(page) } as CSSProperties}>
      {plannerTabs.map((tab) => (
        <button key={tab} type="button" aria-current={page === tab ? "page" : undefined}
          aria-controls="planner" onClick={() => { if (tab !== page) go(tab); }}>
          {tab === "Study guides" ? "Study" : tab}
        </button>
      ))}
    </nav>
  );
}
