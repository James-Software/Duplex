"use client";

import { useEffect, useRef } from "react";
import {
  bayer,
  Buf,
  clamp,
  hex,
  lerp,
  makeCloud,
  mountScene,
  noise,
  ramp,
  rand,
  shade,
  smooth,
  type Scene,
} from "./engine";
import {
  CLOUD_DAY,
  drawAgent,
  makeAgents,
  makeFlowers,
  makeHouse,
  makePaper,
  NIGHT,
  PAPER,
} from "./sprites";

const SKY = ramp("#5c9fea", "#74b1f1", "#8fc4f7", "#aed7fb", "#cde8fd", "#e9f3f8", "#fdf0dc");
const GRASS = ramp("#cfe8c6", "#a6d9a0", "#7cc981", "#57b56b", "#3c9f5b", "#2b8850", "#1f7046");
const PATH = ramp("#fff3d8", "#f7e0bb", "#eccb9f", "#d9b088");
const STONE = hex("#ffffff");
const STONE_EDGE = hex("#c99f7d");
const LOOP = 22;
const HOUSE_W = 128;
const HOUSE_H = 88;
const DOOR = 19; // door offset from the center line
const MERGE = 0.3;

type Flower = { x: number; y: number; size: number; kind: number; phase: number };

function setup(w: number, h: number, horizon: number): Scene {
  const mid = Math.round(w / 2);
  const depth = h - horizon;
  const house = makeHouse();
  const agents = makeAgents();
  const paper = makePaper();
  const kinds = makeFlowers();
  const sky = new Buf(w, h);
  for (let y = 0; y < horizon + 8; y++)
    for (let x = 0; x < w; x++) sky.d[y * w + x] = shade(SKY, Math.pow(y / horizon, 1.25), x, y);

  const hill = new Int16Array(w);
  for (let x = 0; x < w; x++) {
    const d = Math.abs(x - mid) / 110;
    hill[x] = Math.round(horizon + 5 * smooth(d) + (noise(x / 46, 3) - 0.5) * 5 * smooth(d - 0.4));
  }

  // Two paths, one from each door, joining into one.
  const pathAt = (y: number) => {
    const t = clamp((y - horizon) / depth);
    const join = 1 - smooth(t / MERGE);
    const bend = Math.sin((t - MERGE) * 5.2) * 20 * smooth((t - MERGE) / 0.4);
    return { t, split: DOOR * join, center: mid + bend, half: 2.5 + Math.pow(t, 1.35) * 24 };
  };
  const pathDistance = (x: number, y: number) => {
    const p = pathAt(y);
    return Math.min(Math.abs(x - p.center - p.split), Math.abs(x - p.center + p.split)) - p.half;
  };

  const ground = new Float32Array(w * h).fill(-1);
  const pathMask = new Uint8Array(w * h);
  for (let y = horizon; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < hill[x]) continue;
      const i = y * w + x;
      const t = (y - hill[x]) / depth;
      ground[i] = Math.pow(t, 0.55) + (noise(x / (6 + t * 30), y / (2 + t * 9)) - 0.5) * 0.22;
      const d = pathDistance(x, y) + (noise(x / 3, y / 2) - 0.5) * (1 + t * 5);
      if (d < 0) pathMask[i] = d > -1.2 - t * 2 ? 2 : 1;
    }
  }

  const flowers: Flower[] = [];
  for (let y = horizon + 2, row = 0; y < h + 14; row++) {
    const t = clamp((y - horizon) / depth);
    const gap = 3.5 + t * 17;
    for (let i = -1; i < w / gap + 1; i++) {
      const x = Math.round((i + rand(row, i) * 0.95) * gap);
      const fy = Math.round(y + (rand(row, i + 500) - 0.5) * (1 + t * 7));
      if (fy < (hill[clamp(x, 0, w - 1)] ?? horizon) + 1) continue;
      if (pathDistance(x, fy) < 1 + t * 5) continue;
      const patch = noise(x / (26 + t * 60) + 9, y / (8 + t * 40) + 4);
      if (rand(row, i + 900) > 0.66 + patch * 0.4) continue;
      const pick = rand(row, i + 1300);
      const kind = pick < 0.16 ? 4 : pick < 0.3 ? 3 : patch < 0.42 ? 0 : patch < 0.6 ? 1 : 2;
      const size = t < 0.1 ? 0 : t < 0.27 ? 1 : t < 0.5 ? 2 : t < 0.78 ? 3 : 4;
      flowers.push({ x, y: fy, size, kind, phase: rand(row, i + 1700) * 6.3 });
    }
    y += 1 + t * 7;
  }
  flowers.sort((a, b) => a.y - b.y);

  const banks = [
    // Far bank on the horizon, then nearer, larger clouds.
    ...Array.from({ length: Math.ceil(w / 62) + 2 }, (_, i) => {
      const ch = 20 + Math.round(rand(i, 5) * 20);
      return {
        buf: makeCloud(i + 20, 74 + Math.round(rand(i, 6) * 46), ch, CLOUD_DAY.slice(1)),
        x: i * 62,
        y: horizon - ch + 7,
        v: 0.35,
      };
    }),
    ...Array.from({ length: Math.ceil(w / 170) + 1 }, (_, i) => {
      const cw = 96 + Math.round(rand(i, 7) * 70);
      return {
        buf: makeCloud(i + 61, cw, Math.round(cw * 0.42), CLOUD_DAY),
        x: i * 170 + rand(i, 8) * 40,
        y: Math.round(horizon * (0.12 + rand(i, 9) * 0.38)),
        v: 1.3,
      };
    }),
  ];
  const farSpan = (Math.ceil(w / 62) + 2) * 62;
  const nearSpan = (Math.ceil(w / 170) + 1) * 170 + 40;

  const houseX = mid - HOUSE_W / 2;
  const houseY = horizon - HOUSE_H + 5;
  const feet = horizon + 5;
  const meet = Math.round(horizon + depth * MERGE * 0.62);

  const drawFlower = (fb: Buf, f: Flower, t: number, px: number, py: number, on: boolean) => {
    const k = kinds[f.kind];
    const head = k.heads[f.size];
    const stem = [0, 2, 4, 8, 13][f.size];
    let lean = Math.round(
      Math.sin(t * 1.5 - f.x * 0.045 + f.phase * 0.25) * [0, 0.6, 1, 1.5, 2.2][f.size],
    );
    if (on && f.size > 0) {
      const dx = f.x - px;
      const near = 1 - Math.hypot(dx, f.y - stem - py) / 34;
      if (near > 0) lean += Math.round((dx < 0 ? -1 : 1) * near * (2 + f.size * 2));
    }
    for (let j = 0; j < stem; j++) fb.set(f.x + Math.round((lean * j) / stem), f.y - j, k.stem);
    if (f.size > 2) {
      const s = f.size - 1;
      for (let j = 0; j < s; j++) {
        fb.set(f.x - 1 - j, f.y - 2 - j, k.leaf);
        fb.set(f.x + 1 + j, f.y - 4 - j, k.leaf);
      }
    }
    fb.blit(head, f.x + lean - (head.w >> 1), f.y - stem - (head.h >> 1));
  };

  return {
    draw(fb, t, pointer) {
      fb.d.set(sky.d);
      banks.forEach((c) => {
        const span = c.v < 1 ? farSpan : nearSpan;
        const x = ((((c.x + t * c.v) % span) + span) % span) - c.buf.w;
        fb.blit(c.buf, Math.round(x), c.y);
        if (x + span < w) fb.blit(c.buf, Math.round(x + span), c.y);
      });

      // Ground with cloud shadows sliding over it.
      for (let y = horizon; y < h; y++) {
        const d = (y - horizon) / depth;
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const g = ground[i];
          if (g < 0) continue;
          const shadow =
            noise(x / (70 + d * 60) - t * 0.05, y / (13 + d * 40)) > 0.58 + bayer(x, y) * 0.07
              ? 0.16
              : 0;
          const m = pathMask[i];
          fb.d[i] = m
            ? shade(PATH, d * 0.35 + shadow * 2.2 + (m === 2 ? 0.4 : 0), x, y)
            : shade(GRASS, g + shadow, x, y);
        }
      }

      // Stepping stones spaced like commits on a branch graph.
      for (let k = 0; k < 9; k++) {
        const y = Math.round(horizon + 9 + Math.pow(k / 8, 1.7) * depth * 0.94);
        const p = pathAt(y);
        const rx = Math.max(1, Math.round(p.half * 0.42));
        const ry = Math.max(1, Math.round(rx * 0.5));
        for (const side of p.split > 2 ? [-1, 1] : [0]) {
          const cx = Math.round(p.center + side * p.split);
          for (let j = -ry; j <= ry + 1; j++)
            for (let i = -rx; i <= rx; i++) {
              if ((i * i) / (rx * rx + 0.5) + (j * j) / (ry * ry + 0.5) <= 1)
                fb.set(cx + i, y + j, STONE);
              else if ((i * i) / (rx * rx + 0.5) + ((j - 1) * (j - 1)) / (ry * ry + 0.5) <= 1)
                fb.set(cx + i, y + j, STONE_EDGE);
            }
        }
      }

      // Chimney smoke.
      for (let i = 0; i < 6; i++) {
        const a = (t * 0.22 + i / 6) % 1;
        const r = Math.round(1 + a * 4);
        const sx = Math.round(mid + a * 20 + Math.sin(a * 7 + i) * 2);
        const sy = Math.round(houseY - 2 - a * 26);
        for (let y = -r; y <= r; y++)
          for (let x = -r; x <= r; x++)
            if (x * x + y * y <= r * r && bayer(sx + x, sy + y) > a)
              fb.set(sx + x, sy + y, y < 0 ? PAPER : hex("#dcdff5"));
      }
      fb.blit(house, houseX, houseY);

      // The two residents come out, trade a file where the paths meet, and go home.
      const c = t % LOOP;
      const out =
        c < 2
          ? 0
          : c < 6
            ? smooth((c - 2) / 4)
            : c < 12
              ? 1
              : c < 16
                ? 1 - smooth((c - 12) / 4)
                : 0;
      const agentsY = Math.round(lerp(feet, meet, out));
      const walking = (c > 2 && c < 6) || (c > 12 && c < 16);
      const p = pathAt(agentsY);
      const gap = Math.max(p.split, 9);
      const drawAgents = () => {
        if (out <= 0.01) return;
        drawAgent(fb, agents.coral, p.center - gap, agentsY, t, walking);
        drawAgent(fb, agents.green, p.center + gap, agentsY, t + 1.3, walking, true);
        const pass = smooth((c - 7.2) / 1.2);
        const px = lerp(p.center - gap + 5, p.center + gap - 5, pass);
        fb.blit(paper, Math.round(px) - 3, agentsY - 9 - Math.round(Math.sin(pass * Math.PI) * 9));
      };

      let placed = false;
      for (const f of flowers) {
        if (!placed && f.y > agentsY) {
          drawAgents();
          placed = true;
        }
        drawFlower(fb, f, t, pointer.x, pointer.y, pointer.on);
      }

      // Loose petals on the wind.
      for (let i = 0; i < w / 22; i++) {
        const v = 9 + rand(i, 31) * 12;
        const x = Math.round((rand(i, 32) * w + t * v) % (w + 10));
        const y = Math.round(
          horizon * 0.72 + rand(i, 33) * depth * 0.9 + Math.sin(t * 1.4 + i) * 6,
        );
        const col = i % 3 === 0 ? PAPER : hex(i % 3 === 1 ? "#ffb3d0" : "#ffe08a");
        fb.set(x, y, col);
        if (Math.sin(t * 5 + i) > 0) fb.set(x + 1, y, col);
      }

      // Dissolve into the night section below.
      const fade = Math.min(46, Math.round(depth * 0.3));
      for (let y = h - fade; y < h; y++)
        for (let x = 0; x < w; x++)
          if ((y - (h - fade)) / fade > bayer(x, y)) fb.d[y * w + x] = NIGHT;
    },
  };
}

/** Endless flower field with a two-door house on the horizon. */
export default function FieldScene({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    return mountScene(canvas, {
      scale: (w, h) => clamp(Math.floor(Math.min(w / 400, (h * 0.74) / 262)), 2, 6),
      setup: (w, h) => setup(w, h, Math.round(h * 0.6)),
      still: 9.4,
    });
  }, []);
  return (
    <canvas
      ref={ref}
      className={className}
      role="img"
      aria-label="Pixel art of a house with two front doors in an endless flower field. The path from each door joins into one."
    />
  );
}
