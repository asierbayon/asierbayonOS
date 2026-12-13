"use client";

import { useEffect, useMemo, useState } from "react";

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

const WIDTH = 980;
const ROWS = 29;
const LINE_HEIGHT = 10;
const FONT_SIZE = 8;

// Sample the digit shapes one text row at a time.
function clockLayout(digits: string, words: string) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = ROWS;
  const context = canvas.getContext("2d")!;
  context.font = "bold 400px system-ui, sans-serif";
  const metrics = context.measureText(digits);
  const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  context.scale(WIDTH / metrics.width, ROWS / height);
  context.fillText(digits, 0, metrics.actualBoundingBoxAscent);
  const pixels = context.getImageData(0, 0, WIDTH, ROWS).data;
  context.resetTransform();
  context.font = `600 ${FONT_SIZE}px system-ui, sans-serif`;
  const phrase = `it is ${words} the time is ${words} `;
  const widths = Array.from(phrase, (letter) => context.measureText(letter).width);
  let index = 0;

  // A stroke can end mid-word. Continue with the next letter after the gap.
  function fitLine(available: number) {
    let text = "";
    let used = 0;
    if (phrase[index] === " ") index = (index + 1) % phrase.length;
    while (used + widths[index] <= available) {
      text += phrase[index];
      used += widths[index];
      index = (index + 1) % phrase.length;
    }
    text = text.trimEnd();
    if (!text) return;
    // Keep very short fragments from stretching across the tips of the digits.
    const textLength = Math.min(available, context.measureText(text).width * 1.08);
    return { text, textLength };
  }

  const lines = [];
  for (let row = 0; row < ROWS; row++) {
    let start = -1;
    for (let x = 0; x <= WIDTH; x++) {
      const inside = x < WIDTH && pixels[(row * WIDTH + x) * 4 + 3] >= 128;
      if (inside && start < 0) start = x;
      if (!inside && start >= 0) {
        const line = fitLine(x - start);
        if (line) lines.push({ x: (start + x) / 2, y: row * LINE_HEIGHT + 8, ...line });
        start = -1;
      }
    }
  }
  return lines;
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
  const lines = useMemo(() => clockLayout(digits, words), [digits, words]);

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
      </svg>
    </button>
  );
}
