"use client";

import { useEffect, useRef } from "react";
import {
  bayer,
  Buf,
  clamp,
  hex,
  makeCloud,
  mountScene,
  ramp,
  rand,
  shade,
  type Scene,
} from "./engine";
import { CLOUD_DAY, drawAgent, INK, makeAgents, NIGHT, PAPER } from "./sprites";

const DAWN = ramp("#1d2355", "#2f3a86", "#4f63b8", "#7d9ce0", "#a9cbf4", "#d6e9fb", "#fdf0dc");

/** Distance between the scene's bottom edge and the door's threshold, in art pixels. */
const DOOR_LIFT = 58;

function setup(w: number, h: number): Scene {
  const mid = Math.round(w / 2);
  const base = h - DOOR_LIFT;
  const horizon = base - 34;
  const agents = makeAgents();
  const sky = new Buf(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) sky.d[y * w + x] = shade(DAWN, Math.pow(y / horizon, 1.7), x, y);
  const stars = Array.from({ length: Math.round(w / 7) }, (_, i) => [
    Math.floor(rand(i, 3) * w),
    Math.floor(Math.pow(rand(i, 4), 1.4) * h * 0.36),
  ]).filter(([x, y]) => Math.abs(x - mid) > 125 || y < 14);

  // Rows of cloud from the horizon to the viewer form an endless floor.
  const rows = Array.from({ length: 7 }, (_, r) => {
    const t = r / 6;
    const cw = Math.round(44 + t * 118);
    const gap = Math.round(cw * 0.52);
    const count = Math.ceil(w / gap) + 3;
    const bufs = Array.from({ length: 4 }, (_, k) =>
      makeCloud(r * 9 + k + 2, cw, Math.round(cw * 0.4), CLOUD_DAY),
    );
    return {
      y: Math.round(horizon + Math.pow(t, 1.35) * (h - horizon - 4)),
      gap,
      count,
      bufs,
      v: 0.4 + t * 2.2,
      r,
    };
  });

  const door = (fb: Buf, t: number) => {
    const x = mid - 13;
    const y = base - 46;
    fb.rect(x - 2, y - 2, 30, 48, INK);
    fb.rect(x - 1, y - 1, 28, 47, PAPER);
    fb.rect(x + 2, y + 2, 22, 44, INK);
    // Daylight and the flower field on the other side.
    for (let j = 0; j < 43; j++)
      for (let i = 0; i < 20; i++)
        fb.set(
          x + 3 + i,
          y + 3 + j,
          j < 27
            ? shade(ramp("#74b1f1", "#cde8fd", "#fdf0dc"), j / 27, i, j)
            : shade(ramp("#a6d9a0", "#3c9f5b"), (j - 27) / 16, i, j),
        );
    for (let i = 0; i < 15; i++)
      fb.set(
        x + 3 + Math.floor(rand(i, 5) * 20),
        y + 31 + Math.floor(rand(i, 6) * 14),
        i % 2 ? PAPER : hex("#ff9fc3"),
      );
    // The door itself, swung open.
    for (let i = 0; i < 9; i++) {
      const skew = Math.round(i * 0.55);
      fb.rect(
        x + 25 + i,
        y + 2 - skew,
        1,
        44 + skew * 2,
        i === 0 || i === 8 ? INK : hex("#1d9e50"),
      );
      if (i > 0 && i < 8) {
        fb.set(x + 25 + i, y + 1 - skew + 1, INK);
        fb.set(x + 25 + i, y + 45 + skew, INK);
      }
      if (i > 1 && i < 7) fb.rect(x + 25 + i, y + 8, 1, 12, hex("#ffe08a"));
    }
    fb.rect(x + 31, y + 26, 2, 2, hex("#ffe08a"));
    fb.glow(mid, base - 18, 46, 40, hex("#fff6d0"), 0.4 + Math.sin(t) * 0.04);
  };

  return {
    draw(fb, t) {
      fb.d.set(sky.d);
      stars.forEach(
        ([x, y], i) =>
          Math.sin(t * 1.3 + i * 2.1) > -0.5 && fb.set(x, y, i % 3 ? hex("#b9ccf6") : PAPER),
      );
      for (const row of rows) {
        const span = row.gap * row.count;
        for (let i = 0; i < row.count; i++) {
          const buf = row.bufs[(i * 7 + row.r) % 4];
          const x = ((i * row.gap + t * row.v + rand(i, row.r) * row.gap * 0.4) % span) - buf.w;
          fb.blit(
            buf,
            Math.round(x),
            row.y - Math.round(buf.h * 0.55) + Math.round(rand(i, row.r + 40) * 5),
          );
        }
        if (row.r === 3) {
          door(fb, t);
          const bob = Math.round(Math.sin(t * 1.2));
          drawAgent(fb, agents.coral, mid - 34, base + 1 + bob, t, false);
          drawAgent(fb, agents.green, mid - 22, base + 1 - bob, t + 1.7, false);
        }
      }
      const fade = 26;
      for (let y = 0; y < fade; y++)
        for (let x = 0; x < w; x++) if (1 - y / fade > bayer(x, y)) fb.d[y * w + x] = NIGHT;
    },
  };
}

/** A lone open door on an endless floor of clouds. */
export default function CloudScene({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    return mountScene(canvas, {
      scale: (w, h) => clamp(Math.floor(Math.min(w / 350, h / 198)), 2, 6),
      setup,
      still: 4,
    });
  }, []);
  return (
    <canvas
      ref={ref}
      className={className}
      role="img"
      aria-label="Pixel art of an open green door standing on clouds, with two small robots about to walk through it."
    />
  );
}
