import { Buf, hex, ramp, sprite } from "./engine";

export const INK = hex("#232a63");
export const CORAL = hex("#ee7b57");
export const GREEN = hex("#16a34a");
export const PAPER = hex("#fffdf4");
export const NIGHT = hex("#1d2355");

export const CLOUD_DAY = ramp("#8fb0ea", "#b9ccf6", "#e3dcf6", "#fdeef0", "#ffffff", "#ffffff");

const AGENT = [
  "....a.....",
  "....o.....",
  ".oooooooo.",
  "oLccccccco",
  "ocwwccwwco",
  "ocwkccwkco",
  "occcccccso",
  ".oooooooo.",
  "..occcco..",
  "..ocddso..",
  "..oooooo..",
];

function agent(body: string, light: string, dark: string, legs: string[], blink = false): Buf {
  const rows = AGENT.map((r) => (blink ? r.replace(/[wk]/g, "s") : r));
  return sprite([...rows, ...legs], {
    a: hex("#ffd86b"),
    o: INK,
    c: hex(body),
    L: hex(light),
    s: hex(dark),
    d: hex(light),
    w: hex("#ffffff"),
    k: INK,
  });
}

const STAND = ["...o..o...", "...o..o..."];
const STEP_A = ["...o...o..", "..oo......"];
const STEP_B = ["..o...o...", "......oo.."];

export type AgentSprites = { stand: Buf; blink: Buf; walk: [Buf, Buf, Buf, Buf] };

function agentSet(body: string, light: string, dark: string): AgentSprites {
  const stand = agent(body, light, dark, STAND);
  return {
    stand,
    blink: agent(body, light, dark, STAND, true),
    walk: [agent(body, light, dark, STEP_A), stand, agent(body, light, dark, STEP_B), stand],
  };
}

export const makeAgents = () => ({
  coral: agentSet("#ee7b57", "#ffc3a3", "#b94d3f"),
  green: agentSet("#35b765", "#b5efb9", "#147a45"),
});

/** Draws a standing or walking agent whose feet rest on y. */
export function drawAgent(
  fb: Buf,
  set: AgentSprites,
  x: number,
  y: number,
  t: number,
  walking: boolean,
  left = false,
): void {
  const s = walking ? set.walk[Math.floor(t * 8) % 4] : t % 3.7 < 0.15 ? set.blink : set.stand;
  const bob = walking && Math.floor(t * 8) % 2 === 1 ? 1 : 0;
  fb.blit(s, Math.round(x) - 5, Math.round(y) - 13 - bob, left);
}

export const makePaper = (stripe = "#7f8fd8") =>
  sprite(["ooooo..", "opppoo.", "opppppo", "opsssPo", "opppppo", "opsssPo", "opppppo", "ooooooo"], {
    o: INK,
    p: PAPER,
    P: PAPER,
    s: hex(stripe),
  });

function siding(
  b: Buf,
  x: number,
  y: number,
  w: number,
  h: number,
  base: number,
  line: number,
  light: number,
) {
  b.rect(x, y, w, h, base);
  for (let j = y + 3; j < y + h; j += 4) {
    b.rect(x, j, w, 1, line);
    b.rect(x, j + 1, w, 1, light);
  }
}

function windowPane(b: Buf, x: number, y: number, w: number, h: number) {
  const lit = hex("#ffe08a");
  b.rect(x - 1, y - 1, w + 2, h + 2, INK);
  b.rect(x, y, w, h, PAPER);
  b.rect(x + 1, y + 1, w - 2, h - 2, lit);
  b.rect(x + 1, y + h - 4, w - 2, 3, hex("#ffbf6b"));
  b.rect(x + 1, y + 1, 3, 2, hex("#fff6d0"));
  b.rect(x + (w >> 1), y, 1, h, PAPER);
  b.rect(x, y + (h >> 1), w, 1, PAPER);
}

/** Two homes, two doors, one roof. Doors are centered at x = 45 and x = 83. */
export function makeHouse(): Buf {
  const b = new Buf(128, 88);
  const roof = ramp("#38418c", "#4a56a8", "#5f6dc2", "#8391dd");
  // Shared chimney.
  b.rect(58, 0, 12, 4, INK);
  b.rect(59, 1, 10, 2, hex("#f3b49b"));
  b.rect(59, 4, 10, 14, INK);
  for (let y = 4; y < 18; y++)
    for (let x = 60; x < 68; x++)
      b.set(
        x,
        y,
        y % 3 === 0 || (x + ((y / 3) | 0) * 2) % 5 === 0 ? hex("#b9574c") : hex("#de7a62"),
      );

  // Walls, one color per home.
  b.rect(9, 42, 110, 42, INK);
  siding(b, 10, 43, 54, 40, hex("#fbd8c8"), hex("#e9b2a5"), hex("#ffeadf"));
  siding(b, 64, 43, 54, 40, hex("#cdeed6"), hex("#9ed3b4"), hex("#e6faea"));
  b.rect(10, 43, 108, 3, hex("#a99bc9"));
  for (const x of [10, 62, 64, 116]) b.rect(x, 43, 2, 40, PAPER);
  b.rect(63, 46, 2, 37, hex("#c5c8e8"));
  b.rect(10, 80, 108, 4, hex("#9aa0cc"));
  for (let x = 10; x < 118; x += 7) b.rect(x, 80, 1, 4, hex("#7c83b6"));

  // One roof over both.
  for (let y = 11; y < 44; y++) {
    const inset = Math.round((43 - y) * 0.56);
    const x0 = 3 + inset;
    const x1 = 125 - inset;
    b.rect(x0 - 1, y, x1 - x0 + 2, 1, INK);
    const course = (y - 11) % 5;
    for (let x = x0; x < x1; x++) {
      const joint = (x + (((y - 11) / 5) | 0) * 4) % 8 === 0;
      b.set(
        x,
        y,
        course === 4
          ? roof[0]
          : joint
            ? roof[0]
            : course === 0
              ? roof[3]
              : x < 64
                ? roof[2]
                : roof[1],
      );
    }
  }
  b.rect(20, 10, 88, 1, INK);
  b.rect(2, 43, 124, 2, INK);
  b.rect(3, 42, 122, 1, hex("#a9b4ee"));

  // Dormers.
  for (const cx of [38, 90]) {
    for (let i = 0; i < 9; i++) {
      b.rect(cx - i - 1, 13 + i, 2 * i + 3, 1, INK);
      if (i > 0)
        b.rect(
          cx - i,
          13 + i,
          2 * i + 1,
          1,
          i < 3 ? roof[3] : cx < 64 ? hex("#fbd8c8") : hex("#cdeed6"),
        );
    }
    b.rect(cx - 7, 22, 15, 15, INK);
    b.rect(cx - 6, 22, 13, 14, cx < 64 ? hex("#fbd8c8") : hex("#cdeed6"));
    windowPane(b, cx - 4, 23, 9, 10);
  }

  // Windows with flower boxes.
  for (const x of [17, 97]) {
    windowPane(b, x, 53, 14, 15);
    b.rect(x - 2, 69, 18, 4, INK);
    b.rect(x - 1, 70, 16, 2, hex("#c98a63"));
    for (let i = 0; i < 8; i++) {
      b.set(x - 1 + i * 2, 68, hex("#3fa862"));
      b.set(x + i * 2, 67 + (i % 2), i % 3 ? hex("#ff9fbd") : hex("#ffffff"));
    }
  }

  // Doors.
  const doors: Array<[number, number, number, number]> = [
    [45, hex("#e8694a"), hex("#ff9f7d"), hex("#b74a3b")],
    [83, hex("#1d9e50"), hex("#66d487"), hex("#11703a")],
  ];
  for (const [cx, base, light, dark] of doors) {
    b.rect(cx - 10, 50, 21, 2, INK);
    b.rect(cx - 9, 48, 19, 2, base);
    for (let i = 0; i < 19; i += 4) b.rect(cx - 9 + i, 48, 2, 3, PAPER);
    b.rect(cx - 8, 53, 17, 31, INK);
    b.rect(cx - 7, 54, 15, 30, PAPER);
    b.rect(cx - 6, 55, 13, 29, INK);
    b.rect(cx - 5, 56, 11, 28, base);
    b.rect(cx - 5, 56, 1, 28, light);
    b.rect(cx + 5, 56, 1, 28, dark);
    b.rect(cx - 3, 58, 7, 7, INK);
    b.rect(cx - 2, 59, 5, 5, hex("#ffe08a"));
    b.rect(cx, 59, 1, 5, base);
    b.box(cx - 3, 69, 7, 11, base, dark);
    b.set(cx + 4, 70, hex("#ffe08a"));
    b.rect(cx - 10, 83, 21, 3, INK);
    b.rect(cx - 9, 83, 19, 2, hex("#e8e4f4"));
  }

  // The mailbox they share.
  b.rect(63, 74, 2, 12, hex("#8a6a5e"));
  b.rect(58, 67, 12, 8, INK);
  b.rect(59, 68, 10, 6, hex("#ffd86b"));
  b.rect(59, 68, 10, 1, hex("#fff0b3"));
  b.rect(61, 71, 4, 1, INK);
  b.rect(69, 63, 1, 6, hex("#e8694a"));
  b.rect(70, 63, 3, 2, hex("#e8694a"));
  return b;
}

const FLOWER_SHAPES: string[][] = [
  ["p"],
  [".p.", "pcp", ".p."],
  [".pp.p", "ppcp.", ".cccp", "pppp.", ".p.p."],
  ["..pp...", ".pPp.pp", "ppPcPPp", ".pcccp.", "pPPcPpp", "pp.pPp.", "...pp.."],
  [
    "...ppp...",
    ".pppPpp..",
    "ppPpPpPpp",
    "ppPcccPpp",
    ".PpcCcpP.",
    "ppPcccPpp",
    "ppPpPpPpp",
    "..ppPppp.",
    "...ppp...",
  ],
];

export type FlowerKind = { heads: Buf[]; stem: number; leaf: number };

export function makeFlowers(): FlowerKind[] {
  const petals: Array<[string, string, string, string]> = [
    ["#ffffff", "#dfe5ff", "#ffc93d", "#f39a2d"],
    ["#ff9fc3", "#ee76a8", "#fff0a8", "#ffd05c"],
    ["#ffe27a", "#ffc23d", "#f08a3c", "#c96030"],
    ["#a9b8ff", "#7f90ee", "#fff0a8", "#ffd05c"],
    ["#ff8a72", "#e5614f", "#5d2f55", "#3b2147"],
  ];
  return petals.map(([p, P, c, C]) => ({
    heads: FLOWER_SHAPES.map((rows) =>
      sprite(rows, { p: hex(p), P: hex(P), c: hex(c), C: hex(C) }),
    ),
    stem: hex("#1f7a48"),
    leaf: hex("#3da35a"),
  }));
}
