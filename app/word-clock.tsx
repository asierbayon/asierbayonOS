"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const numbers = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const tens = ["", "", "twenty", "thirty", "forty", "fifty"];

function numberWords(value: number) {
  if (value < 20) return numbers[value];
  const units = value % 10;
  return tens[Math.floor(value / 10)] + (units ? ` ${numbers[units]}` : "");
}

function timeWords(hour: number, minute: number) {
  if (hour === 0 && minute === 0) return "midnight";
  const hours = hour < 10 ? `zero ${numbers[hour]}` : numberWords(hour);
  if (minute === 0) return `${hours} hundred`;
  const minutes = minute < 10 ? `oh ${numbers[minute]}` : numberWords(minute);
  return `${hours} ${minutes}`;
}

const COLUMNS = [224, 224, 84, 224, 224];
const WIDTH = COLUMNS.reduce((sum, width) => sum + width);
const ROWS = 29;
const LINE_HEIGHT = 10;
const FONT_SIZE = 8;

// Each digit has its own fixed cell and baseline, even with a proportional font.
function clockLayout(digits: string, words: string) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = ROWS;
  const context = canvas.getContext("2d")!;
  context.font = "bold 400px system-ui, sans-serif";
  context.textAlign = "center";
  const metrics = context.measureText("0123456789");
  const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  const colon = context.measureText(":");
  const colonBaseline = (height + colon.actualBoundingBoxAscent - colon.actualBoundingBoxDescent) / 2;
  context.scale(1, ROWS / height);
  let left = 0;
  for (const [column, width] of COLUMNS.entries()) {
    const baseline = digits[column] === ":" ? colonBaseline : metrics.actualBoundingBoxAscent;
    context.fillText(digits[column], left + width / 2, baseline, width);
    left += width;
  }
  const pixels = context.getImageData(0, 0, WIDTH, ROWS).data;
  context.resetTransform();
  context.font = `600 ${FONT_SIZE}px system-ui, sans-serif`;
  const phrase = `it is ${words} the time is ${words} `;
  const widths = Array.from(phrase, (letter) => context.measureText(letter).width);
  let index = 0;

  const lines: { x: number; y: number; text: string; textLength: number }[] = [];
  // Fill the gaps too, so the moving outline reveals stationary letters.
  // Only visible strokes advance the sentence.
  function fillLine(start: number, end: number, y: number, visible: boolean) {
    let cursor = index;
    let text = "";
    let used = 0;
    if (phrase[cursor] === " ") cursor = (cursor + 1) % phrase.length;
    while (used + widths[cursor] <= end - start) {
      text += phrase[cursor];
      used += widths[cursor];
      cursor = (cursor + 1) % phrase.length;
    }
    if (visible) index = cursor;
    text = text.trimEnd();
    if (!text) return;
    const textLength = Math.min(end - start, context.measureText(text).width * 1.08);
    lines.push({ x: (start + end) / 2, y: y + 8, text, textLength });
  }

  const paths = COLUMNS.map(() => "");
  for (let row = 0; row < ROWS; row++) {
    const y = row * LINE_HEIGHT;
    let start = 0;
    for (const [column, width] of COLUMNS.entries()) {
      const end = start + width;
      const edges: number[] = [];
      let inside = false;
      for (let x = start; x <= end; x++) {
        const filled = x < end && pixels[(row * WIDTH + x) * 4 + 3] >= 128;
        if (filled !== inside) {
          edges.push(x);
          inside = filled;
        }
      }

      // Use two spans per row for every numeral. A single stroke splits at
      // its midpoint when a counter opens, as in the change from 7 to 8.
      const a = edges[0] ?? start + width / 2;
      const d = edges.at(-1) ?? a;
      const b = edges.length >= 4 ? edges[1] : (a + d) / 2;
      const c = edges.length >= 4 ? edges[2] : b;
      paths[column] += `M${a} ${y}H${b}v${LINE_HEIGHT}H${a}ZM${c} ${y}H${d}v${LINE_HEIGHT}H${c}Z`;

      let from = start;
      for (const [i, edge] of edges.entries()) {
        fillLine(from, edge, y, i % 2 === 1);
        from = edge;
      }
      fillLine(from, end, y, false);
      start = end;
    }
  }
  return { lines, paths };
}

export default function WordClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setTimeout(tick, 60_000 - Date.now() % 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [now]);

  const hour = now.getHours();
  const minute = now.getMinutes();
  const digits = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const words = timeWords(hour, minute);
  const clip = useId();
  const reduceMotion = useReducedMotion();
  const { lines, paths } = useMemo(() => clockLayout(digits, words), [digits, words]);

  return (
    <button type="button" aria-label={`It is ${words}. Click or press any key to wake`}>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${WIDTH} ${ROWS * LINE_HEIGHT}`}
        fill="white"
        fontSize={FONT_SIZE}
        fontWeight="600"
        textAnchor="middle"
      >
        <clipPath id={clip}>
          {paths.map((d, column) => (
            <motion.path
              key={column}
              initial={false}
              animate={{ d }}
              transition={{ duration: reduceMotion ? 0 : 0.85, ease: [0.65, 0, 0.25, 1] }}
            />
          ))}
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          {lines.map(({ x, y, text, textLength }) => (
            <text
              key={`${x}-${y}`}
              x={x}
              y={y}
              textLength={textLength}
              lengthAdjust="spacingAndGlyphs"
            >
              {text}
            </text>
          ))}
        </g>
      </svg>
    </button>
  );
}
