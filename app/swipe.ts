import { useRef, type TouchEvent } from "react";
import type { Page } from "./ui";

export const plannerTabs: Page[] = ["Classes", "Deadlines", "Drafts", "Study guides"];

type Point = { clientX: number; clientY: number };
type Start = Point & {
  id: number;
  page: Page;
  row: Element | null;
  index: number;
  time: number;
  scroll: number;
};

// Leave both screen edges to system navigation and require a deliberate horizontal stroke.
export function swipeOffset(from: Point, to: Point, width: number, ms: number) {
  const dx = to.clientX - from.clientX;
  const dy = to.clientY - from.clientY;
  if (from.clientX < 24 || from.clientX > width - 24 || ms > 700 ||
      Math.abs(dx) < Math.max(48, Math.min(96, width * 0.16)) ||
      Math.abs(dy) * 2 > Math.abs(dx)) return 0;
  return dx < 0 ? 1 : -1;
}

const controls = "input, textarea, select, a, button, label, summary, [contenteditable], [role=slider], [draggable=true]";
function occupied() {
  return document.activeElement?.matches("input, textarea, select, [contenteditable]") ||
    document.querySelector("dialog[open], [aria-modal=true], header [aria-expanded=true]") ||
    window.getSelection()?.type === "Range" || (window.visualViewport?.scale ?? 1) > 1;
}

export function usePlannerSwipe(
  page: Page, enabled: boolean, go: (next: Page) => void,
  transition: (update: () => void, direction: number) => void,
) {
  const start = useRef<Start | null>(null);
  const cancel = () => { start.current = null; };
  function onTouchStart(e: TouchEvent) {
    cancel();
    if (!enabled || e.touches.length !== 1 || !(e.target instanceof Element) || occupied()) return;
    const target = e.target;
    const row = target.closest("#planner .tabs, #planner .demoSteps");
    if (!row && (!target.closest("#planner.workspace, .plannerTabs") ||
        (target.closest(controls) && !target.closest(".plannerTabs")))) return;
    // Leave nested scrollers, editable surfaces and in-progress replies alone.
    if (target.closest(".deck, .tutorHistory, .skillList, .practiceTopics, [data-no-swipe]")) return;
    if (!row && Array.from(e.currentTarget.querySelectorAll("textarea")).some((t) => t.value)) return;
    const index = row
      ? Array.from(row.querySelectorAll("button")).findIndex((b) => b.getAttribute("aria-pressed") === "true")
      : plannerTabs.indexOf(page);
    const { identifier, clientX, clientY } = e.touches[0];
    start.current = {
      id: identifier, clientX, clientY, page, row, index, time: e.timeStamp, scroll: window.scrollY,
    };
  }
  function onTouchMove(e: TouchEvent) {
    const from = start.current;
    if (!from) return;
    const point = e.touches[0];
    if (e.touches.length !== 1 || point.identifier !== from.id ||
        Math.abs(point.clientY - from.clientY) > Math.max(12, Math.abs(point.clientX - from.clientX)))
      cancel();
  }
  function onTouchEnd(e: TouchEvent) {
    const from = start.current;
    cancel();
    if (!enabled || !from || from.page !== page || e.touches.length || e.changedTouches.length !== 1 ||
        from.id !== e.changedTouches[0].identifier || window.scrollY !== from.scroll || occupied()) return;
    const offset = swipeOffset(from, e.changedTouches[0], window.innerWidth, e.timeStamp - from.time);
    if (!offset) return;
    const next = from.index + offset;
    if (!from.row) {
      if (plannerTabs[next]) go(plannerTabs[next]);
      return;
    }
    const button = from.row.querySelectorAll("button")[next];
    if (from.index < 0 || !from.row.isConnected || !button || button.disabled) return;
    // The homepage demo already animates its own chapters and playback clock.
    if (page === "Home") button.click();
    else transition(() => button.click(), offset);
  }
  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: cancel };
}
