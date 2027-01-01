import "./clock.css";
import { toast } from "../../desktop/toast";
import { button, setSymbol, titleBar } from "../../lib/controls";
import { $, $$, setText } from "../../lib/dom";
import { POINT, hundredths, shortTime, two } from "../../lib/format";
import { symbol } from "../../lib/symbols";
import type { App } from "../app";

const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ZONES = [
  ["Redmond", "America/Los_Angeles"],
  ["New York", "America/New_York"],
  ["London", "Europe/London"],
  ["Tokyo", "Asia/Tokyo"],
];
/** The length of the line around a timer. */
const RING = 2 * Math.PI * 46;

const timer = (seconds: number, name: string) =>
  `<div class="tc" data-s="${seconds}"><b>${name}</b><div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="46" stroke-dasharray="${RING}"/></svg><span></span></div><div>${button("play", "Start", "go")}${button("undo", "Reset", "zero")}</div></div>`;
const alarm = (hour: number, minute: number, name: string, on: boolean) =>
  `<label class="tc al"><big>${shortTime(new Date(2000, 0, 1, hour, minute))}</big><input type="checkbox" class="sw" ${on ? "checked" : ""}><span>${name}</span></label>`;

/** Hours between a place and here. */
function offset(timeZone: string, now: Date) {
  const there = new Date(now.toLocaleString("en-US", { timeZone }));
  const here = new Date(now.toLocaleString("en-US"));
  return (there.getTime() - here.getTime()) / 36e5;
}
const withHours = (t: number) =>
  `${two(t / 3600)}:${two((t / 60) % 60)}:${two(t % 60)}`;
const withHundredths = (t: number) =>
  `${two(t / 3600)}:${two((t / 60) % 60)}:${hundredths(t)}`;

function setPlaying(button: HTMLElement, on: boolean) {
  setSymbol(button, on ? "pause" : "play", on ? "Pause" : "Start");
}

export const clock: App = {
  html: `${titleBar("clock", "Clock")}
<div class="ck"><nav class="rail">${button("focus", "Focus sessions")}${button("timer", "Timer")}${button("bell", "Alarm")}${button("past", "Stopwatch", "on")}${button("globe", "World clock")}${button("gear", "Settings", "push")}</nav>
<div class="pages">
<section hidden><h3>Get ready to focus</h3><div class="cards one">${timer(1500, "25 minutes")}</div></section>
<section hidden><h3>Timer</h3><div class="cards">${timer(60, "1 min")}${timer(180, "3 min, tea")}${timer(600, "10 min")}</div></section>
<section hidden><h3>Alarm</h3><div class="cards">${alarm(7, 0, "Good morning", true)}${alarm(8, 30, "Update and restart", false)}</div></section>
<section class="watch">
<div class="big"><div>00<small>Hr</small></div>:<div>00<small>Min</small></div>:<div>00<small>Sec</small></div><div class="hs">${POINT}00</div></div>
<div class="ctl">${button("play", "Start", "big go")}${button("flag", "Lap", "lap")}${button("undo", "Reset", "zero")}</div>
<div class="laps"></div>
</section>
<section hidden><h3>World clock</h3><div class="world"></div></section>
</div></div>`,

  run(window, { every }) {
    const pages = $$("section", window);
    const rail = $$(".rail button", window).slice(0, pages.length);
    rail.forEach((tab, i) => {
      tab.onclick = () => {
        rail.forEach((other) => other.classList.toggle("on", other === tab));
        pages.forEach((page, n) => (page.hidden = n !== i));
      };
    });

    // Stopwatch
    const watch = $(".watch", window);
    const go = $(".go", watch);
    const list = $(".laps", watch);
    const digits = $$(".big > div", watch).map((e) => e.firstChild!);
    let time = 0;
    let on = false;
    let laps: { time: number; total: number }[] = [];
    const run = (to: boolean) => setPlaying(go, (on = to));
    go.onclick = () => run(!on);
    $(".zero", watch).onclick = () => {
      run(false);
      time = 0;
      laps = [];
      list.innerHTML = "";
    };
    $(".lap", watch).onclick = () => {
      if (!time) return;
      laps.unshift({ time: time - (laps[0]?.total ?? 0), total: time });
      const times = laps.map((lap) => lap.time);
      const note = (t: number) => {
        if (laps.length < 2) return "";
        if (t === Math.min(...times)) return "Fastest";
        return t === Math.max(...times) ? "Slowest" : "";
      };
      const rows = laps.map(({ time, total }, i) => [
        laps.length - i,
        note(time),
        withHundredths(time),
        withHundredths(total),
      ]);
      list.innerHTML = [["Laps", "", "Time", "Total"], ...rows]
        .map(
          (row) => `<div>${row.map((x) => `<span>${x}</span>`).join("")}</div>`,
        )
        .join("");
    };

    // Timers
    const timers = $$("[data-s]", window).map((card) => {
      const all = Number(card.dataset.s);
      const go = $(".go", card);
      const label = $(".ring span", card);
      const line = $("circle + circle", card);
      let left = all;
      let on = false;
      const run = (to: boolean) => setPlaying(go, (on = to));
      go.onclick = () => run(!on);
      $(".zero", card).onclick = () => {
        run(false);
        left = all;
      };
      return (dt: number) => {
        if (on && (left -= dt) <= 0) {
          run(false);
          left = all;
          toast("clock", "Time is up", $("b", card).textContent);
        }
        setText(label, withHours(Math.ceil(left)));
        line.style.strokeDashoffset = String(RING * (1 - left / all));
      };
    });

    // World clock
    let minute = -1;
    function drawWorld(now: Date) {
      const home = HERE.split("/").pop()!.replaceAll("_", " ");
      const places = [[home, HERE], ...ZONES.filter(([, z]) => z !== HERE)];
      $(".world", window).innerHTML = places
        .map(([city, timeZone], i) => {
          const hour = Number(
            now.toLocaleString("en-US", {
              timeZone,
              hour: "numeric",
              hourCycle: "h23",
            }),
          );
          const day = now.toLocaleDateString([], {
            timeZone,
            weekday: "short",
            day: "numeric",
            month: "short",
          });
          const hours = offset(timeZone, now);
          const ahead = Math.abs(hours);
          const away = `${hours < 0 ? "−" : "+"}${ahead} hour${ahead === 1 ? "" : "s"}`;
          return `<div>${symbol(hour > 6 && hour < 19 ? "sun" : "moon")}<b>${shortTime(now, timeZone)}</b><span>${city}<small>${day}, ${i ? away : "local time"}</small></span></div>`;
        })
        .join("");
    }

    every((_, dt) => {
      if (on) time += dt;
      const parts = [
        two(time / 3600),
        two((time / 60) % 60),
        two(time % 60),
        POINT + two((time * 100) % 100),
      ];
      parts.forEach((part, i) => setText(digits[i], part));
      timers.forEach((tick) => tick(dt));
      const now = new Date();
      if (now.getMinutes() === minute) return;
      minute = now.getMinutes();
      drawWorld(now);
    });

    return {
      press(e) {
        if (e.key !== " " || watch.hidden) return false;
        run(!on);
        return true;
      },
    };
  },
};
