import { useEffect, useState, type ComponentProps } from "react";

type Panel = typeof import("./study-panel").default;
let cached: Panel | null = null;

// A failed download must leave the rest of the local planner usable.
export function Study(props: ComponentProps<Panel>) {
  const [View, show] = useState(() => cached);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (View || failed) return;
    let active = true;
    import("./study-panel").then(({ default: panel }) => {
      cached = panel;
      if (active) show(() => panel);
    }).catch(() => { if (active) fail(true); });
    return () => { active = false; };
  }, [View, failed]);
  if (View) return <View {...props} />;
  if (failed) return (
    <div role="alert">
      Study couldn’t load. Check your connection.{" "}
      <button className="text-button" onClick={() => fail(false)}>Try again</button>
    </div>
  );
  return <p role="status">Loading study tools…</p>;
}
