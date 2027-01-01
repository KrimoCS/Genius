import { useEffect, useRef } from "react";
import { animateSky, type SkyState } from "./sky-paint";
import "./sky-flow.css";

export function SkyFlow() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const surface = host.current;
    if (!surface || !window.CanvasRenderingContext2D) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const state = () => ({ running: visible && !document.hidden, gentle: reduced.matches });
    let worker: Worker | undefined;
    let draw: ((state: SkyState) => void) | undefined;
    const sync = () => draw?.(state());
    function newCanvas() {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 256;
      // A canvas can only be transferred once, including across React remounts.
      surface!.replaceChildren(canvas);
      return canvas;
    }
    function fallback() {
      worker?.terminate();
      worker = undefined;
      const ctx = newCanvas().getContext("2d", { alpha: false });
      if (ctx) {
        draw = animateSky(ctx);
        sync();
      }
    }
    if ("Worker" in window && "OffscreenCanvas" in window &&
        "transferControlToOffscreen" in HTMLCanvasElement.prototype) {
      try {
        worker = new Worker(new URL("./sky.worker.ts", import.meta.url), { type: "module" });
        worker.onerror = fallback;
        worker.onmessage = ({ data }) => { if (data === "unsupported") fallback(); };
        const canvas = newCanvas().transferControlToOffscreen();
        worker.postMessage({ canvas, ...state() }, [canvas]);
        draw = (next) => worker?.postMessage(next);
      } catch {
        fallback();
      }
    } else fallback();

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(surface);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      if (worker) worker.terminate();
      else draw?.({ running: false, gentle: false });
      surface.replaceChildren();
    };
  }, []);
  return <div className="geniusFlow" ref={host} aria-hidden="true" />;
}
