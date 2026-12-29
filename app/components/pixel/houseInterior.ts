import {
  bayer,
  Buf,
  clamp,
  hex,
  lerp,
  makeCloud,
  mix,
  noise,
  ramp,
  rand,
  shade,
  smooth,
  sprite,
  type Scene,
} from "./engine";
import {
  CORAL,
  drawAgent,
  GREEN,
  INK,
  makeAgents,
  makeFlowers,
  makePaper,
  NIGHT,
  PAPER,
} from "./sprites";

export const ROOM_W = 256;
export const ROOM_H = 136;
export const STEP_COUNT = 5;

const FLOOR = 112;
const HOME = [66, 190] as const;
const SHELF = [115, 141] as const;
const OUTSIDE = [16, 240] as const;

type Key = [time: number, x: number];

/** Position along timed keyframes, and whether the agent is moving. */
function walk(keys: Key[], t: number): { x: number; moving: boolean; left: boolean } {
  for (let i = 1; i < keys.length; i++) {
    const [t0, x0] = keys[i - 1];
    const [t1, x1] = keys[i];
    if (t < t1)
      return {
        x: lerp(x0, x1, clamp((t - t0) / (t1 - t0))),
        moving: x0 !== x1 && t > t0,
        left: x1 < x0,
      };
  }
  return { x: keys[keys.length - 1][1], moving: false, left: false };
}

const ROUTES: Array<{ a: Key[]; b: Key[] }> = [
  {
    a: [
      [0, OUTSIDE[0]],
      [1.4, OUTSIDE[0]],
      [3.4, HOME[0]],
    ],
    b: [
      [0, OUTSIDE[1]],
      [2.2, OUTSIDE[1]],
      [4.2, HOME[1]],
    ],
  },
  {
    a: [
      [0, HOME[0]],
      [0.3, HOME[0]],
      [2, SHELF[0]],
      [2.9, SHELF[0]],
      [4.5, HOME[0]],
    ],
    b: [
      [0, HOME[1]],
      [0.9, HOME[1]],
      [2.6, SHELF[1]],
      [3.5, SHELF[1]],
      [5.1, HOME[1]],
    ],
  },
  { a: [[0, HOME[0]]], b: [[0, HOME[1]]] },
  {
    a: [[0, HOME[0]]],
    b: [
      [0, HOME[1]],
      [0.3, HOME[1]],
      [2, SHELF[1]],
      [4.4, SHELF[1]],
      [6, HOME[1]],
    ],
  },
  {
    a: [
      [0, HOME[0]],
      [0.2, HOME[0]],
      [1.6, 104],
    ],
    b: [
      [0, HOME[1]],
      [0.2, HOME[1]],
      [1.6, 152],
    ],
  },
];

function drawRoom(b: Buf, x: number, w: number, wall: number, stripe: number, trim: number) {
  b.rect(x, 50, w, FLOOR - 50, wall);
  for (let i = x + 3; i < x + w; i += 8) b.rect(i, 50, 3, FLOOR - 50, stripe);
  b.rect(x, 50, w, 2, trim);
  b.rect(x, 97, w, 1, trim);
  b.rect(x, 98, w, 14, mix(wall, INK, 0.28));
  for (let i = x + 5; i < x + w; i += 9) b.rect(i, 98, 1, 14, mix(wall, INK, 0.45));
}

function drawDesk(b: Buf, x: number, screen: number) {
  b.rect(x, 97, 26, 3, INK);
  b.rect(x + 1, 97, 24, 1, hex("#e0a878"));
  b.rect(x + 2, 100, 2, 12, INK);
  b.rect(x + 22, 100, 2, 12, INK);
  b.box(x + 5, 84, 16, 11, screen, INK);
  b.rect(x + 11, 95, 4, 2, INK);
}

function drawPicture(b: Buf, x: number, y: number) {
  b.box(x, y, 16, 13, hex("#8fc4f7"), INK);
  b.rect(x + 1, y + 1, 14, 1, hex("#ffe08a"));
  b.rect(x + 1, y + 8, 14, 4, hex("#57b56b"));
  b.rect(x + 4, y + 4, 5, 2, PAPER);
  b.set(x + 11, y + 9, hex("#ff9fc3"));
  b.set(x + 5, y + 10, PAPER);
}

function drawPlant(b: Buf, x: number) {
  b.rect(x, 105, 8, 7, INK);
  b.rect(x + 1, 106, 6, 5, hex("#d97b5e"));
  for (let i = 0; i < 9; i++) {
    b.set(x + 4 + Math.round(Math.sin(i / 3) * 2), 104 - i, hex("#57b56b"));
    b.set(x + 3 - (i >> 1), 104 - i, hex("#3c9f5b"));
    b.set(x + 5 + (i >> 1), 104 - i, hex("#2b8850"));
  }
}

function buildBackdrop(): Buf {
  const b = new Buf(ROOM_W, ROOM_H);
  b.d.fill(NIGHT);
  const sky = ramp("#1d2355", "#28317a", "#3b479c", "#5a68bd");
  for (let y = 0; y < 116; y++)
    for (let x = 0; x < ROOM_W; x++) b.set(x, y, shade(sky, Math.pow(y / 116, 1.6), x, y));
  for (let i = 0; i < 70; i++)
    b.set(
      Math.floor(rand(i, 1) * ROOM_W),
      Math.floor(rand(i, 2) * 86),
      i % 4 ? hex("#8f9be8") : PAPER,
    );
  const night = ramp("#3b479c", "#5361b8", "#7583d3", "#a3aeec", "#c8cff8");
  b.blit(makeCloud(3, 70, 26, night), -22, 82);
  b.blit(makeCloud(8, 84, 30, night), 196, 78);

  const grass = ramp("#2f7f63", "#23684f", "#1b5145", "#1d2355");
  for (let y = 109; y < ROOM_H; y++)
    for (let x = 0; x < ROOM_W; x++)
      if (y > 110 + noise(x / 9, 2) * 2) b.set(x, y, shade(grass, (y - 110) / 22, x, y));

  // Roof and attic.
  const roof = ramp("#38418c", "#5f6dc2", "#8391dd");
  for (let y = 6; y < 47; y++) {
    const inset = Math.round((46 - y) * 1.55);
    const x0 = 22 + inset;
    const x1 = 234 - inset;
    b.rect(x0 - 1, y, x1 - x0 + 2, 1, INK);
    b.rect(x0, y, 6, 1, y % 5 === 0 ? roof[0] : roof[2]);
    b.rect(x1 - 6, y, 6, 1, y % 5 === 0 ? roof[0] : roof[1]);
    if (y > 9)
      for (let x = x0 + 7; x < x1 - 7; x++)
        b.set(x, y, x % 11 === 0 ? hex("#4a3a63") : hex("#5e4a78"));
  }
  // Skylight.
  b.rect(116, 5, 24, 5, INK);
  b.rect(118, 5, 20, 4, hex("#8fc4f7"));
  b.rect(118, 5, 8, 2, PAPER);
  // Attic boxes.
  for (const [x, w, h] of [
    [78, 14, 10],
    [93, 10, 7],
    [160, 12, 9],
  ]) {
    b.box(x, 46 - h, w, h, hex("#c98a63"), INK);
    b.rect(x + (w >> 1) - 1, 47 - h, 2, h - 2, hex("#f1cf9d"));
  }

  b.rect(26, 46, 204, 70, INK);
  drawRoom(b, 30, 66, hex("#f2a58d"), hex("#f7b7a1"), hex("#ffe1d0"));
  drawRoom(b, 100, 56, hex("#8d97dc"), hex("#9aa4e6"), hex("#dfe3ff"));
  drawRoom(b, 160, 66, hex("#7fcf9c"), hex("#90dbab"), hex("#e0f9e6"));
  b.rect(30, FLOOR, 196, 3, hex("#e0a878"));
  for (let x = 34; x < 226; x += 13) b.rect(x, FLOOR, 1, 3, hex("#b97b57"));

  // Open doorways: two front doors, two into the shared room.
  for (const [x, w] of [
    [26, 4],
    [96, 4],
    [156, 4],
    [226, 4],
  ])
    b.rect(x, 92, w, 20, hex("#e6d2dc"));
  b.rect(20, 90, 6, 23, INK);
  b.rect(21, 91, 4, 21, CORAL);
  b.rect(230, 90, 6, 23, INK);
  b.rect(231, 91, 4, 21, GREEN);

  drawPicture(b, 37, 66);
  drawPicture(b, 203, 66);
  drawPlant(b, 33);
  drawPlant(b, 215);
  drawDesk(b, 71, hex("#38418c"));
  drawDesk(b, 159, hex("#38418c"));

  // Shared shelf.
  b.rect(106, 62, 44, 31, INK);
  b.rect(107, 63, 42, 29, hex("#c98a63"));
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) b.rect(109 + c * 13, 65 + r * 13, 12, 11, hex("#6f4a5a"));

  for (const x of [54, 202]) {
    b.rect(x, 50, 1, 7, INK);
    b.rect(x - 4, 57, 9, 1, INK);
    b.rect(x - 5, 58, 11, 3, INK);
    b.rect(x - 3, 58, 7, 2, hex("#ffd86b"));
    b.rect(x - 2, 61, 5, 1, hex("#fff6d0"));
    b.glow(
      x,
      66,
      46,
      48,
      hex("#fff0b3"),
      0.5,
      x < 128 ? [30, 50, 96, FLOOR] : [160, 50, 226, FLOOR],
    );
  }
  b.rect(128, 50, 1, 4, INK);
  b.rect(124, 54, 9, 3, INK);
  b.rect(125, 55, 7, 1, hex("#fff6d0"));
  b.glow(128, 62, 34, 46, hex("#fff0b3"), 0.42, [100, 50, 156, FLOOR]);

  // Dissolve the sides into the page.
  for (let y = 0; y < ROOM_H; y++)
    for (let x = 0; x < 18; x++)
      if (1 - x / 18 > bayer(x, y)) {
        b.set(x, y, NIGHT);
        b.set(ROOM_W - 1 - x, y, NIGHT);
      }
  return b;
}

/** Cutaway of the house. Each step of a session plays once, then idles. */
export function createInterior(
  getStep: () => { step: number; since: number; still: boolean },
): Scene {
  const back = buildBackdrop();
  const agents = makeAgents();
  const flowers = makeFlowers();
  const file = makePaper();
  const freshFile = makePaper("#35b765");
  const letter = sprite(["ooooooooo", "oWpppppWo", "opWpppWpo", "oppWWWppo", "ooooooooo"], {
    o: INK,
    p: PAPER,
    W: hex("#a9b8ff"),
  });
  const flag = (c: number) =>
    sprite(["occccc", "occcc.", "occccc", "o.....", "o....."], { o: INK, c });
  const flags = [flag(CORAL), flag(GREEN)];
  const slot = (i: number): [number, number] => [112 + (i % 3) * 13, 67 + Math.floor(i / 3) * 13];

  const bubble = (fb: Buf, x: number, y: number, mark: "?" | "!" | "ok" | "...", t: number) => {
    const bx = Math.round(x) - 7;
    const by = Math.round(y) - 33 + (Math.floor(t * 3) % 2);
    fb.rect(bx + 1, by, 13, 13, INK);
    fb.rect(bx, by + 1, 15, 11, INK);
    fb.rect(bx + 1, by + 1, 13, 11, mark === "!" ? hex("#e5484d") : PAPER);
    fb.rect(bx + 6, by + 13, 3, 1, INK);
    fb.set(bx + 7, by + 14, INK);
    const c = mark === "!" ? PAPER : mark === "ok" ? GREEN : INK;
    const glyphs = {
      "?": [".xxx.", "x...x", "...x.", "..x..", ".....", "..x.."],
      "!": ["..xx.", "..xx.", "..xx.", "..xx.", ".....", "..xx."],
      ok: ["......x", ".....xx", "x...xx.", "xx.xx..", ".xxx...", "..x...."],
      "...": [".......", ".......", "xx.x.xx", "xx.x.xx", ".......", "......."],
    } as const;
    const g = sprite([...glyphs[mark]], { x: c });
    fb.blit(g, bx + 7 - (g.w >> 1), by + 4);
  };

  return {
    draw(fb, now) {
      const { step, since, still } = getStep();
      const t = still ? 60 : since;
      fb.d.set(back.d);
      for (let i = 0; i < 12; i++)
        if (Math.sin(now * 1.7 + i * 2) > 0.55)
          fb.set(
            Math.floor(rand(i, 50) * ROOM_W),
            Math.floor(rand(i, 51) * 50) + (i % 2 ? 0 : 20),
            PAPER,
          );
      for (let i = 0; i < 30; i++) {
        const x = i < 15 ? 6 + Math.round(rand(i, 60) * 14) : 236 + Math.round(rand(i, 60) * 14);
        const y = 116 + Math.round(rand(i, 61) * 9);
        const size = 1 + (i % 2);
        const f = flowers[i % 4];
        const lean = Math.round(Math.sin(now * 1.4 + i));
        fb.rect(x, y - size * 2, 1, size * 2 + 1, f.stem);
        fb.blit(f.heads[size], x + lean - (f.heads[size].w >> 1), y - size * 2 - 2);
      }

      const a = walk(ROUTES[step].a, t);
      const b = walk(ROUTES[step].b, t);

      // Screens show typing whenever an agent is at its desk.
      [
        [71, hex("#ffb59b"), a.x === HOME[0]],
        [159, hex("#a6f0bd"), b.x === HOME[1]],
      ].forEach(([x, c, on], k) => {
        if (!on) return;
        for (let r = 0; r < 4; r++) {
          const len = 3 + Math.floor(rand(r + Math.floor(now * 1.2), k) * 9);
          fb.rect(
            (x as number) + 7,
            86 + r * 2,
            r === 3 ? Math.min(len, 1 + (Math.floor(now * 6) % 9)) : len,
            1,
            c as number,
          );
        }
      });

      // Files on the shared shelf, and who holds them.
      const packed = step === 4;
      for (let i = 0; i < 6; i++) {
        const [x, y] = slot(i);
        const go = packed ? clamp((t - 1.4 - i * 0.22) / 0.7) : 0;
        if (go >= 1) continue;
        const clash = step === 3 && i === 1 && t > 2 && t < 3.6;
        const dx = clash ? Math.round(Math.sin(t * 40)) : 0;
        fb.blit(
          i === 1 && step >= 3 ? freshFile : file,
          Math.round(lerp(x, 125, smooth(go))) + dx,
          Math.round(lerp(y, 98, smooth(go)) - Math.sin(go * Math.PI) * 10),
        );
        if (clash && Math.floor(t * 8) % 2) fb.rect(x - 3, y + 8, 12, 1, hex("#ff6b6b"));
      }
      const claimed =
        step === 1 ? [t > 2.2, t > 2.8] : [step === 2 || step === 3, step === 2 || step === 3];
      if (claimed[0]) fb.blit(flags[0], slot(3)[0] + 4, slot(3)[1] - 3);
      if (claimed[1]) fb.blit(flags[1], slot(5)[0] + 4, slot(5)[1] - 3);

      // Everything leaves as one parcel, lifted through the skylight.
      if (packed) {
        const lift = still ? 0 : smooth((t - 4) / 5);
        const y = Math.round(lerp(FLOOR - 13, -46, lift));
        if (t > 3.4) {
          for (let j = -10; j <= 10; j++)
            for (let i = -9; i <= 9; i++) {
              const q = (i * i) / 81 + (j * j) / 100;
              if (q <= 1)
                fb.set(
                  128 + i,
                  y - 22 + j,
                  q > 0.84
                    ? INK
                    : i < -3 && j < -2
                      ? hex("#8fe6a8")
                      : i + j > 6
                        ? hex("#147a45")
                        : GREEN,
                );
            }
          fb.rect(128, y - 11, 1, 11, INK);
        }
        fb.box(119, y, 19, 13, hex("#e0a878"), INK);
        fb.rect(127, y + 1, 3, 11, hex("#8fe6a8"));
        if (t < 3) fb.rect(120, y, 17, 2, hex("#6f4a5a"));
        if (t > 3.2 && !still)
          for (let i = 0; i < 34; i++) {
            const age = t - 3.2 - rand(i, 80) * 5;
            if (age < 0) continue;
            const px = Math.round(100 + rand(i, 81) * 56 + Math.sin(age * 3 + i) * 3);
            const py = Math.round(52 + age * 13);
            if (py < FLOOR) fb.set(px, py, i % 3 ? hex(i % 2 ? "#ff9fc3" : "#ffe08a") : PAPER);
          }
      }

      const cheer = packed && t > 3.4 && (still || t < 9);
      const hop = (o: number) =>
        cheer && !still ? Math.round(Math.abs(Math.sin(t * 6 + o)) * 4) : 0;
      drawAgent(fb, agents.coral, a.x, FLOOR - hop(0), now, a.moving, a.left);
      drawAgent(
        fb,
        agents.green,
        b.x,
        FLOOR - hop(1),
        now + 1.3,
        b.moving,
        b.left || (!b.moving && step !== 0),
      );

      if (step === 0) {
        if (t < 1.4) bubble(fb, a.x, FLOOR, t < 0.9 ? "?" : "ok", now);
        if (t < 2.2) bubble(fb, b.x, FLOOR, t < 1.7 ? "?" : "ok", now);
      }
      if (step === 2) {
        const fly = (t0: number, from: number, to: number) => {
          const k = clamp((t - t0) / 1.5);
          if (k > 0 && k < 1)
            fb.blit(
              letter,
              Math.round(lerp(from, to, k)) - 4,
              Math.round(90 - Math.sin(k * Math.PI) * 34),
            );
        };
        fly(0.7, HOME[0], HOME[1]);
        fly(3.2, HOME[1], HOME[0]);
        if (t < 0.7) bubble(fb, HOME[0], FLOOR, "?", now);
        if (t > 2.2 && t < 3.2) bubble(fb, HOME[1], FLOOR, "...", now);
        if (t > 4.7) bubble(fb, HOME[0], FLOOR, "ok", now);
      }
      if (step === 3) {
        if (t < 2) fb.blit(file, Math.round(b.x) - 10, FLOOR - 9);
        if (t >= 2 && t < 3.6) bubble(fb, b.x, FLOOR, "!", now);
        if (t >= 3.6 && t < 6) fb.blit(freshFile, Math.round(b.x) + (t < 4.4 ? -10 : 4), FLOOR - 9);
        if (t >= 6) bubble(fb, b.x, FLOOR, "ok", now);
      }

      for (let y = ROOM_H - 9; y < ROOM_H; y++)
        for (let x = 0; x < ROOM_W; x++)
          if ((y - ROOM_H + 9) / 9 > bayer(x, y)) fb.d[y * ROOM_W + x] = NIGHT;
    },
  };
}
