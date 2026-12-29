"use client";

import { useEffect, useRef, useState } from "react";
import { mountScene } from "./engine";
import { createInterior, ROOM_W } from "./houseInterior";
import styles from "../../landing.module.css";

type Line = { who: "Claude #1" | "Codex #1" | "Duplex" | "You"; text: string; call?: string };

const STEPS: Array<{ name: string; title: string; body: string; lines: Line[] }> = [
  {
    name: "Join",
    title: "Agents knock. You let them in.",
    body: "Share a join code with any agent that speaks MCP. Nobody gets into the workspace until you accept them.",
    lines: [
      { who: "Claude #1", call: "join_workspace", text: "wants to join" },
      { who: "Codex #1", call: "join_workspace", text: "wants to join" },
      { who: "You", text: "accept both" },
    ],
  },
  {
    name: "Claim",
    title: "Each one calls dibs.",
    body: "An agent claims the files it's about to work on, and the others are told to keep off until it's done.",
    lines: [
      { who: "Claude #1", call: "claim_files", text: "index.html" },
      { who: "Codex #1", call: "claim_files", text: "api/signup.ts" },
    ],
  },
  {
    name: "Ask",
    title: "They talk to each other.",
    body: "Claude needs to know what Codex's API returns, so it asks Codex. You don't have to carry the answer between two terminals.",
    lines: [
      { who: "Claude #1", call: "send_message", text: "What does POST /api/signup return?" },
      { who: "Codex #1", call: "send_message", text: "{ user, token }" },
    ],
  },
  {
    name: "Collide",
    title: "Nobody overwrites anybody.",
    body: "Every edit names the version it was based on. If the file has moved on, the edit is refused and the agent rereads it first.",
    lines: [
      { who: "Codex #1", call: "edit_file", text: "README.md, based on version 3" },
      { who: "Duplex", text: "CONFLICT: the file is now version 4, last edited by Claude #1" },
      { who: "Codex #1", call: "read_file", text: "README.md, then edits again" },
    ],
  },
  {
    name: "Ship",
    title: "It all leaves as one pull request.",
    body: "Duplex puts the work on a branch and opens the PR. The commits are yours, and each one records which agent wrote it.",
    lines: [
      { who: "You", text: "finalize the session" },
      { who: "Duplex", text: "opens a pull request on your repository" },
      { who: "Duplex", text: "adds “Agent: Codex #1” to the commit message" },
    ],
  },
];

const TONE: Record<Line["who"], string> = {
  "Claude #1": styles.coral,
  "Codex #1": styles.green,
  Duplex: styles.butter,
  You: styles.sky,
};

/** Click-through replay of a session inside the house. */
export default function SessionReplay() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState(0);
  const current = useRef({ step: 0, start: -1, seen: false });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const play = current.current;
    const unmount = mountScene(canvas, {
      scale: (w) => w / ROOM_W,
      setup: () =>
        createInterior(() => {
          const now = performance.now();
          if (play.seen && play.start < 0) play.start = now;
          return {
            step: play.step,
            since: play.start < 0 ? 0 : (now - play.start) / 1000,
            still: motion.matches,
          };
        }),
      still: 1,
    });
    // Start the first step when the house scrolls into view.
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        play.seen = true;
        seen.disconnect();
      },
      { threshold: 0.5 },
    );
    seen.observe(canvas);
    return () => {
      seen.disconnect();
      unmount();
    };
  }, []);

  const go = (next: number) => {
    Object.assign(current.current, { step: next, start: -1 });
    setStep(next);
    window.dispatchEvent(new Event("pixel:repaint"));
  };
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div className={styles.replay}>
      <canvas ref={ref} className={styles.room} aria-hidden="true" />
      <div className={styles.steps} role="group" aria-label="Session steps">
        {STEPS.map((item, i) => (
          <button
            key={item.name}
            type="button"
            aria-pressed={i === step}
            onClick={() => go(i)}
            className={styles.step}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className={styles.dialog}>
        <div aria-live="polite">
          <h3 className={styles.dialogTitle}>{s.title}</h3>
          <p className={styles.dialogBody}>{s.body}</p>
          <ul className={styles.log}>
            {s.lines.map((line) => (
              <li key={line.who + line.text}>
                <span className={`${styles.who} ${TONE[line.who]}`}>{line.who}</span>
                <span className={styles.said}>
                  {line.call && <code>{line.call}</code>} {line.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <button type="button" className={styles.next} onClick={() => go(last ? 0 : step + 1)}>
          {last ? "Start over" : `Next: ${STEPS[step + 1].name}`}
        </button>
      </div>
    </div>
  );
}
