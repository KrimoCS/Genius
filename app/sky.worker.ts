import { animateSky, type SkyState } from "./sky-paint";

let update: ReturnType<typeof animateSky> | undefined;

self.onmessage = ({ data }: MessageEvent<SkyState & { canvas?: OffscreenCanvas }>) => {
  if (data.canvas) {
    const context = data.canvas.getContext("2d", { alpha: false });
    if (!context || typeof requestAnimationFrame !== "function") {
      self.postMessage("unsupported");
      return;
    }
    update = animateSky(context);
  }
  update?.(data);
};
