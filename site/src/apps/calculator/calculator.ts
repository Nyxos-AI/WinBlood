import "./calculator.css";
import { menu } from "../../desktop/menu";
import { button, numberOf, titleBar } from "../../lib/controls";
import { $, $$, hit, own } from "../../lib/dom";
import { POINT } from "../../lib/format";
import type { App } from "../app";

const KEYS = "% CE C ⌫ ⅟x x² √x ÷ 7 8 9 × 4 5 6 − 1 2 3 + ± 0 . =".split(" ");
/** What the keyboard calls them. */
const TYPED: Record<string, string> = {
  "/": "÷",
  "*": "×",
  "-": "−",
  Enter: "=",
  Backspace: "⌫",
  Delete: "CE",
  ",": ".",
};
const classOf = (key: string) =>
  /^[\d.±]$/.test(key) ? "n" : key === "=" ? "q" : "";

/** A result is a number, what is being typed a text. */
type Value = string | number;

function show(value: Value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "Cannot divide by zero";
  // What was typed keeps its last zeros.
  const tail =
    typeof value === "string" && /^-?\d*(\.0*|\.\d*?0+)$/.exec(value)?.[1];
  if (tail) return Math.trunc(n).toLocaleString() + tail.replace(".", POINT);
  return n.toLocaleString(undefined, { maximumSignificantDigits: 16 });
}

function solve(a: number, operator: string, b: number) {
  if (operator === "+") return a + b;
  if (operator === "−") return a - b;
  if (operator === "×") return a * b;
  return b ? a / b : NaN;
}

const FUNCTIONS: Record<string, (x: number) => number> = {
  "x²": (x) => x * x,
  "√x": Math.sqrt,
  "⅟x": (x) => (x ? 1 / x : NaN),
  "%": (x) => x / 100,
};

export const calculator: App = {
  size: "calc",
  html: `${titleBar("calculator", "Calculator")}
<div class="ct">${button("bars", "Open navigation", "mode")}<b>Standard</b>${button("top", "Keep on top")}${button("past", "History", "past push")}</div>
<div class="ans"><span></span><output>0</output></div>
<div class="bases" hidden></div>
<div class="mem"><button disabled>MC</button><button disabled>MR</button><button>M+</button><button>M−</button><button>MS</button></div>
<div class="keys">${KEYS.map((key) => `<button class="${classOf(key)}">${key === "." ? POINT : key}</button>`).join("")}</div>
<div class="hist" hidden></div>`,

  run(window) {
    const line = $(".ans span", window);
    const output = $("output", window);
    const bases = $(".bases", window);
    const history = $(".hist", window);
    const memory = $(".mem", window);
    const past: [line: string, result: number][] = [];
    let now: Value = "0";
    let left: Value | null = null;
    let operator = "";
    /** Repeated by "=" on its own. */
    let again: [operator: string, right: Value] | null = null;
    /** The next digit starts a new number. */
    let fresh = true;
    let kept = 0;

    function drawBases() {
      const whole = Math.trunc(Number(now)) || 0;
      const n = BigInt.asUintN(64, BigInt(whole));
      const group = (base: number, size: number) =>
        n
          .toString(base)
          .toUpperCase()
          .replace(new RegExp(`(?!^)(?=(.{${size}})+$)`, "g"), " ");
      const rows = {
        HEX: group(16, 4),
        DEC: show(whole),
        OCT: group(8, 3),
        BIN: group(2, 4),
      };
      bases.innerHTML = Object.entries(rows)
        .map(([name, value]) => `<b>${name}</b><span>${value}</span>`)
        .join("");
    }
    function draw() {
      output.textContent = show(now);
      if (!bases.hidden) drawBases();
    }

    function type(digit: string) {
      const text = String(now);
      if (fresh || text === "0") now = digit;
      else if (text.replace(/\D/g, "").length < 16) now = text + digit;
      fresh = false;
    }
    function clear() {
      now = "0";
      left = again = null;
      operator = line.textContent = "";
      fresh = true;
    }
    function negate() {
      if (typeof now === "number") now = -now;
      else if (now.startsWith("-")) now = now.slice(1);
      else if (now !== "0") now = `-${now}`;
    }
    function equals() {
      if (left !== null) again = [operator, now];
      else if (again) {
        left = now;
        [operator, now] = again;
      } else return;
      const text = `${show(left)} ${operator} ${show(now)} =`;
      now = solve(Number(left), operator, Number(now));
      left = null;
      fresh = true;
      line.textContent = text;
      past.unshift([text, now]);
      history.innerHTML = past
        .map(
          ([text, result], i) =>
            `<button data-n="${i}"><span>${text}</span>${show(result)}</button>`,
        )
        .join("");
    }

    /** Says whether there is such a key. */
    function press(key: string) {
      if (key === POINT) key = ".";
      if (/^\d$/.test(key)) type(key);
      else if (key === ".") {
        if (fresh) now = "0";
        fresh = false;
        if (!String(now).includes(".")) now += ".";
      } else if (key === "C") clear();
      else if (key === "CE") {
        now = "0";
        fresh = true;
      } else if (key === "⌫") {
        if (!fresh) now = String(now).slice(0, -1).replace(/^-?$/, "0");
      } else if (/^[+−×÷]$/.test(key)) {
        if (left !== null && !fresh)
          now = solve(Number(left), operator, Number(now));
        left = now;
        operator = key;
        line.textContent = `${show(left)} ${key}`;
        fresh = true;
      } else if (key === "=") equals();
      else if (key === "±") negate();
      else if (key in FUNCTIONS) {
        line.textContent =
          key === "%" ? "" : key.replace("x", `(${show(now)})`);
        now = FUNCTIONS[key](Number(now));
        fresh = true;
      } else return false;
      draw();
      return true;
    }

    $(".keys", window).onclick = (e) => {
      const key = hit(e, "button");
      if (key) press(key.textContent);
    };
    memory.onclick = (e) => {
      const key = hit(e, "button")?.textContent;
      if (!key) return;
      const n = Number(now);
      if (key === "MC") kept = 0;
      else if (key === "MR") now = kept;
      else if (key === "MS") kept = n;
      else kept += key === "M+" ? n : -n;
      for (const recall of $$("button", memory).slice(0, 2))
        recall.disabled = key === "MC";
      fresh = true;
      draw();
    };

    $(".past", window).onclick = () => {
      history.hidden = !history.hidden;
      if (!past.length) history.innerHTML = "<p>There's no history yet.</p>";
    };
    history.onclick = (e) => {
      const entry = hit(e, "button");
      if (!entry) return;
      [line.textContent, now] = past[numberOf(entry)];
      fresh = true;
      history.hidden = true;
      draw();
    };

    const setMode = (programmer: boolean) => {
      $(".ct b", window).textContent = programmer ? "Programmer" : "Standard";
      bases.hidden = !programmer;
      memory.hidden = programmer;
      if (programmer && Number(now) === 0) {
        now = "725005";
        fresh = true;
      }
      draw();
    };
    $(".mode", window).onclick = (e) =>
      menu(own(e), [
        {
          text: "Standard",
          action: () => setMode(false),
          symbol: bases.hidden && "check",
        },
        {
          text: "Programmer",
          action: () => setMode(true),
          symbol: !bases.hidden && "check",
        },
      ]);

    return {
      press: (e) => !e.ctrlKey && press(TYPED[e.key] ?? e.key.toUpperCase()),
    };
  },
};
