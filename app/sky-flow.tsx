import { useEffect, useRef } from "react";
import "./sky-flow.css";

// Each row describes a curved color stop. The first six numbers are its
// heights (%) across the page, followed by the sampled colors at those points.
const stops = [
  [[-55, -48, -24, -13, -8, -4], [0x688e38, 0xaa92b2, 0xcdafad, 0xa89ea6, 0xaf9cb8, 0x83898b]],
  [[-33, -19, -5, 1, 5, 11], [0x688e38, 0xac6e8b, 0xd1a9c3, 0xb9a3c2, 0xc7a8bb, 0x9d8bb2]],
  [[-19, -10, 1, 6, 10, 18], [0x5b903a, 0x8d8461, 0xc58fc2, 0xd6b1c5, 0xd3abc7, 0xbe8fc2]],
  [[-13, -6, 3, 7, 12, 21], [0x748738, 0x6e7c41, 0xba808d, 0xd0baa9, 0xcdbbd5, 0xcca7c8]],
  [[-6, -1, 5, 8, 14, 25], [0x688e38, 0x5a7e34, 0x717c39, 0x86906a, 0xaaab60, 0xc6ae8f]],
  [[-2, 4, 8, 10, 16, 27], [0x688e38, 0x8e873b, 0x8e7b37, 0xc1b37c, 0xc7c25f, 0xbeb690]],
  [[5, 9, 12, 13, 18, 30], [0x366024, 0x406c29, 0x847637, 0x667b33, 0x4e7c35, 0x97ab54]],
  [[11, 12, 14, 15, 20, 31], [0x3c6a2a, 0x386325, 0x497331, 0x4e7c34, 0x7c9644, 0xb6bd89]],
  [[17, 17, 16, 18, 22, 34], [0x519053, 0x52914e, 0x558a4c, 0x94b1aa, 0xb4b272, 0xb2ba9b]],
  [[21, 21, 20, 20, 24, 36], [0x4b8a43, 0x53924c, 0x609c76, 0x7aa499, 0xc2b3ba, 0xc4c5b8]],
  [[26, 28, 25, 24, 28, 39], [0x51a0cc, 0x519cb6, 0x71adb4, 0x8aa5ba, 0xaaabbe, 0xd3cdcd]],
  [[35, 35, 33, 32, 35, 44], [0x59aae2, 0x62ace0, 0xa5c4e3, 0xdad2e5, 0xe0d4e8, 0xe8d6e3]],
  [[44, 44, 48, 46, 48, 53], [0x5fa9e0, 0x84afdf, 0xa3b6dc, 0xcfd5e4, 0xe6d8e7, 0xdbd8d7]],
  [[54, 53, 52, 55, 56, 52], [0x6db3d5, 0x6cabd8, 0xb9b2d9, 0xd4d7dd, 0xd9d2bc, 0xd9d0d5]],
  [[61, 59, 60, 62, 63, 58], [0x75a7d8, 0x9eb5e1, 0xc1b8d9, 0xdddbd5, 0xc6c78d, 0xd4ca9a]],
  [[68, 69, 66, 68, 71, 68], [0xba93cf, 0xd3c5e6, 0xd9c7dd, 0xdbd9c2, 0x9fba71, 0xd0c47a]],
  [[79, 77, 76, 81, 83, 80], [0xe796cb, 0xdd8fc7, 0xe8c0de, 0xb7cd9c, 0x71ad58, 0xbfac97]],
  [[110, 110, 110, 110, 110, 110], [0xed9ccd, 0xeb9fcb, 0xeeb8d8, 0x9fc6aa, 0x659e55, 0x7c8743]],
].map(([y, colors]) => ({
  y,
  red: colors.map(c => c >> 16),
  green: colors.map(c => (c >> 8) & 255),
  blue: colors.map(c => c & 255),
}));

// Cubic interpolation gives the bands a continuous slope at each control point.
function curve(values: number[], u: number) {
  const x = Math.max(0, Math.min(5, u * 5));
  const i = Math.min(4, Math.floor(x));
  const t = x - i;
  const a = values[Math.max(0, i - 1)], b = values[i];
  const c = values[i + 1], d = values[Math.min(5, i + 2)];
  return b + 0.5 * t * (
    c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))
  );
}

// A small, soft field scales to the screen independently of device pixel ratio.
// Reuse one buffer, and evaluate the curves just once per stop in each column.
function paint(frame: ImageData, time: number, motion: number) {
  const { width, height, data } = frame;
  for (let x = 0; x < width; x++) {
    const u = x / width;
    const swell = Math.sin(time - u * 5.3) * 5 + Math.sin(1.57 * time + u * 7) * 2.5;
    const sweep = Math.sin(time * 0.82 + u * 3.4);
    let row = 0, last = -height, r = 0, g = 0, b = 0;
    for (let j = 0; j < stops.length; j++) {
      const band = stops[j];
      const depth = j / (stops.length - 1);
      const drift = Math.sin(time * 1.24 - depth * 6 + u * 2);
      const sample = u + motion * (0.072 * drift + 0.058 * sweep);
      const shift = swell * (1 - depth) + 4 * Math.sin(time * 0.91 + depth * 8 + 3 * u);
      const next = Math.max(last + 0.25, (curve(band.y, sample) + motion * shift) * height / 100);
      const red = curve(band.red, sample);
      const green = curve(band.green, sample);
      const blue = curve(band.blue, sample);
      for (; row < next && row < height; row++) {
        const t = (row - last) / (next - last);
        const mix = t * t * (3 - 2 * t);
        const p = (row * width + x) * 4;
        data[p] = r + mix * (red - r);
        data[p + 1] = g + mix * (green - g);
        data[p + 2] = b + mix * (blue - b);
        data[p + 3] = 255;
      }
      last = next;
      r = red;
      g = green;
      b = blue;
    }
  }
}

export function SkyFlow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !window.CanvasRenderingContext2D) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const frame = ctx.createImageData(canvas.width, canvas.height);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let request = 0, elapsed = 0, last = 0;
    const tick = (now: number) => {
      const gentle = reduced.matches;
      if (!last || now - last >= (gentle ? 31 : 15)) {
        elapsed += last ? Math.min(now - last, 80) : 0;
        last = now;
        paint(frame, elapsed / 2900, gentle ? 0.36 : 1);
        ctx.putImageData(frame, 0, 0);
      }
      request = requestAnimationFrame(tick);
    };
    tick(performance.now());
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      if (entry.isIntersecting) request = requestAnimationFrame(tick);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(request);
    };
  }, []);

  return (
    <div className="geniusFlow" aria-hidden="true">
      <canvas ref={ref} width="320" height="256" />
    </div>
  );
}
