/**
 * Small software renderer for the landing page's pixel art. Scenes draw into a
 * low-resolution 32-bit buffer that the browser scales up by a whole number.
 */

/** "#rrggbb" to the little-endian ABGR word that ImageData expects. */
export function hex(c: string): number {
  const n = parseInt(c.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}

export const ramp = (...colors: string[]): number[] => colors.map(hex);

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** Ordered-dither threshold in (0, 1) for a pixel. */
export const bayer = (x: number, y: number): number => BAYER[((y & 3) << 2) | (x & 3)];

/** Pick a ramp color for v in [0, 1], dithering between neighbours. */
export function shade(colors: number[], v: number, x: number, y: number): number {
  const i = Math.floor(clamp(v) * (colors.length - 1) + bayer(x, y));
  return colors[Math.min(colors.length - 1, i)];
}

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (v: number): number => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/** Deterministic hash of two integers to [0, 1). */
export function rand(a: number, b = 0): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1]. */
export function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  return lerp(
    lerp(rand(xi, yi), rand(xi + 1, yi), u),
    lerp(rand(xi, yi + 1), rand(xi + 1, yi + 1), u),
    v,
  );
}

/** Pixel buffer. A value of 0 is transparent. */
export class Buf {
  readonly d: Uint32Array;
  constructor(
    readonly w: number,
    readonly h: number,
    data?: Uint32Array,
  ) {
    this.d = data ?? new Uint32Array(w * h);
  }

  set(x: number, y: number, c: number): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }

  get(x: number, y: number): number {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0;
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    const x1 = Math.min(this.w, x + w);
    const y1 = Math.min(this.h, y + h);
    for (let j = Math.max(0, y); j < y1; j++)
      this.d.fill(
        c,
        j * this.w + Math.max(0, x),
        Math.max(j * this.w + Math.max(0, x), j * this.w + x1),
      );
  }

  /** Filled rectangle with a one-pixel outline. */
  box(x: number, y: number, w: number, h: number, fill: number, line: number): void {
    this.rect(x, y, w, h, line);
    this.rect(x + 1, y + 1, w - 2, h - 2, fill);
  }

  blit(src: Buf, x: number, y: number, flip = false): void {
    for (let j = 0; j < src.h; j++) {
      const ty = y + j;
      if (ty < 0 || ty >= this.h) continue;
      for (let i = 0; i < src.w; i++) {
        const c = src.d[j * src.w + (flip ? src.w - 1 - i : i)];
        const tx = x + i;
        if (c !== 0 && tx >= 0 && tx < this.w) this.d[ty * this.w + tx] = c;
      }
    }
  }

  /** Dithered light in four visible steps, kept inside a room: [x0, y0, x1, y1]. */
  glow(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    c: number,
    strength: number,
    room = [0, 0, this.w, this.h],
  ): void {
    for (let y = Math.max(room[1], cy - ry); y < Math.min(room[3], cy + ry); y++) {
      for (let x = Math.max(room[0], cx - rx); x < Math.min(room[2], cx + rx); x++) {
        const v = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (v <= 0) continue;
        const k = (Math.floor(v * 4 + bayer(x, y)) / 4) * strength;
        const i = y * this.w + x;
        if (k > 0 && this.d[i] !== 0) this.d[i] = mix(this.d[i], c, k);
      }
    }
  }
}

export function mix(a: number, b: number, k: number): number {
  const t = clamp(k);
  const ch = (s: number) => Math.round(((a >>> s) & 255) * (1 - t) + ((b >>> s) & 255) * t);
  return (0xff000000 | (ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0;
}

/** Build a sprite from rows of characters; "." is transparent. */
export function sprite(rows: string[], colors: Record<string, number>): Buf {
  const b = new Buf(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => colors[ch] && b.set(x, y, colors[ch])));
  return b;
}

/** Cumulus built from lit spheres resting on a flat base. */
export function makeCloud(seed: number, w: number, h: number, colors: number[]): Buf {
  const b = new Buf(w, h);
  const puffs: Array<[number, number, number]> = [];
  const n = Math.max(6, Math.round(w / 6));
  const peak = 0.3 + rand(seed, 1) * 0.4;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const side = u < peak ? u / peak : (1 - u) / (1 - peak);
    const top = Math.pow(side, 0.75) * (0.72 + rand(seed, i + 10) * 0.28);
    for (let k = 0; k < 3; k++) {
      const r = h * (0.13 + 0.15 * side + rand(seed + k, i + 40) * 0.07);
      const lift = top * (1 - k * 0.36) * h;
      puffs.push([
        clamp(u * w + (rand(seed + k, i + 70) - 0.5) * 8, r, w - r),
        Math.max(h - lift + r, h * 0.3 * k + r),
        r,
      ]);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let z = -1;
      let light = 0;
      for (const [px, py, r] of puffs) {
        const dx = (x + 0.5 - px) / r;
        const dy = (y + 0.5 - py) / r;
        const q = 1 - dx * dx - dy * dy;
        if (q <= 0) continue;
        const depth = Math.sqrt(q) * r - py * 0.12;
        if (z === -1 || depth > z) {
          z = depth;
          light = -dx * 0.42 - dy * 0.72 + Math.sqrt(q) * 0.42;
        }
      }
      if (z !== -1) b.set(x, y, shade(colors, 0.42 + light * 0.52 - (y / h) * 0.3, x, y));
    }
  }
  return b;
}

export type Pointer = { x: number; y: number; on: boolean };

export type Scene = {
  /** Draw one frame. t is seconds since the scene started. */
  draw: (fb: Buf, t: number, pointer: Pointer) => void;
};

type MountOptions = {
  /** CSS pixels per art pixel for a given element size. */
  scale: (w: number, h: number) => number;
  setup: (w: number, h: number, scale: number) => Scene;
  /** Time shown when the visitor prefers reduced motion. */
  still: number;
};

const FRAME_MS = 1000 / 15;

/** Runs a scene on a canvas. Pauses off screen and honours reduced motion. */
export function mountScene(canvas: HTMLCanvasElement, options: MountOptions): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointer: Pointer = { x: 0, y: 0, on: false };
  const start = performance.now();
  let image: ImageData | null = null;
  let fb: Buf | null = null;
  let scene: Scene | null = null;
  let scale = 1;
  let raf = 0;
  let last = 0;
  let visible = true;

  const paint = (now: number) => {
    if (!scene || !fb || !image) return;
    scene.draw(fb, motion.matches ? options.still : (now - start) / 1000, pointer);
    ctx.putImageData(image, 0, 0);
  };
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    last = now;
    paint(now);
  };
  const refresh = () => {
    cancelAnimationFrame(raf);
    if (motion.matches) paint(performance.now());
    else if (visible) raf = requestAnimationFrame(loop);
  };
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    scale = options.scale(width, height);
    const w = Math.ceil(width / scale - 0.01);
    const h = Math.ceil(height / scale - 0.01);
    if (fb && fb.w === w && fb.h === h) return;
    canvas.width = w;
    canvas.height = h;
    image = ctx.createImageData(w, h);
    fb = new Buf(w, h, new Uint32Array(image.data.buffer));
    scene = options.setup(w, h, scale);
    paint(performance.now());
  };
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / scale;
    pointer.y = (e.clientY - r.top) / scale;
    pointer.on = e.pointerType === "mouse";
  };

  const sizes = new ResizeObserver(resize);
  const views = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  resize();
  refresh();
  sizes.observe(canvas);
  views.observe(canvas);
  window.addEventListener("pointermove", move, { passive: true });
  motion.addEventListener("change", refresh);
  window.addEventListener("pixel:repaint", refresh);
  return () => {
    cancelAnimationFrame(raf);
    sizes.disconnect();
    views.disconnect();
    window.removeEventListener("pointermove", move);
    motion.removeEventListener("change", refresh);
    window.removeEventListener("pixel:repaint", refresh);
  };
}
