// Symbols: the icon font that comes with Windows where there is one, drawn paths
// everywhere else.

/** Code in the font, path on a 16 px grid, and the width of its line (0: filled). */
type Glyph = [code: string, path: string, width?: number];

const GLYPHS = {
  min: ["E921", "M3 8h10"],
  max: ["E922", "M3.5 3.5h9v9h-9z"],
  close: ["E8BB", "m3.5 3.5 9 9m0-9-9 9"],
  x: ["E711", "m3.5 3.5 9 9m0-9-9 9"],
  back: ["E72B", "M13 8H3m4-4L3 8l4 4"],
  fwd: ["E72A", "M3 8h10M9 4l4 4-4 4"],
  up: ["E74A", "M8 13V3M4 7l4-4 4 4"],
  sync: ["E72C", "M13 8a5 5 0 1 1-1.5-3.5L13 6m0-3v3h-3"],
  down: ["E70D", "m4 6 4 4 4-4"],
  right: ["E76C", "m6 4 4 4-4 4"],
  bars: ["E700", "M2.5 4h11m-11 4h11m-11 4h11"],
  find: ["E721", "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm3.3-1.2L14 14"],
  plus: ["E710", "M8 3v10M3 8h10"],
  dots: ["E712", "M3.5 8h.01M8 8h.01M12.5 8h.01", 2],
  check: ["E73E", "m3 8.5 3.2 3.2L13 5"],
  cut: [
    "E8C6",
    "M5 2.5 10.2 11M11 2.5 5.8 11M4.5 14a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Zm7 0a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z",
  ],
  copy: ["E8C8", "M6 2.5h6.5V12H5V2.5zM3.5 5v8.5H10"],
  paste: ["E77F", "M4 3.5h8v10H4zM6 2.5h4v2H6z"],
  name: ["E8AC", "M8 3v10M3 5h3M3 11h3m4-6h3v6h-3"],
  share: ["E72D", "M9 3.5h3.5V7M12.3 3.7 7 9M7 3.5H3.5v9h9V9"],
  bin: ["E74D", "M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"],
  sort: ["E8CB", "M5 3v10m-2-2 2 2 2-2m4 2V3M9 5l2-2 2 2"],
  view: ["F0E2", "M3 3h4v4H3zm6 0h4v4H9zM3 9h4v4H3zm6 0h4v4H9z"],
  list: ["E8FD", "M3 4h.01M6 4h7M3 8h.01M6 8h7M3 12h.01M6 12h7"],
  gear: [
    "E713",
    "M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-7.5v1.7m0 7.6v1.7M13.5 8h-1.7M4.2 8H2.5m9.4-3.9-1.2 1.2M5.3 10.7l-1.2 1.2m7.8 0-1.2-1.2M5.3 5.3 4.1 4.1",
  ],
  img: ["E8B9", "M2.5 3.5h11v9h-11zM2.5 11l3.5-3.5 5.5 5M10.5 6.5h.01"],
  dl: ["E896", "M8 3v7m-3-3 3 3 3-3M3.5 13h9"],
  doc: ["E8A5", "M4.5 2.5H9l3 3v8H4.5zM9 2.5v3h3"],
  note: [
    "EC4F",
    "M6 12V4l6-1.5v8M6 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm6-1.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z",
  ],
  desk: ["E7F4", "M2.5 3.5h11v7h-11zM6 13h4m-2-2.5V13"],
  folder: ["E8B7", "M2.5 4h4L8 5.5h5.5v7h-11z"],
  pc: ["E977", "M2.5 3.5h8v7h-8zM12 3.5h1.5v9H12zM5 12.5h4"],
  pin: ["E718", "m9.5 2.5 4 4-3 1-1.5 4L4.5 7l4-1.5zM6.5 9.5 3 13"],
  cam: [
    "E722",
    "M2.5 5h2.7l1-1.5h3.6l1 1.5h2.7v7.5h-11zM8 11a2.3 2.3 0 1 0 0-4.6A2.3 2.3 0 0 0 8 11Z",
  ],
  video: ["E714", "M2.5 4.5H10v7H2.5zM10 7l3.5-2v6L10 9"],
  flash: ["E945", "M9 2 4 9h3.5L7 14l5-7H8.5z"],
  undo: ["E7A7", "M4 3v4h4M4.2 6.8A5 5 0 1 1 4 11"],
  clock: ["E823", "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8 5v3l2 1.5"],
  past: ["E81C", "M3 8a5 5 0 1 1 1.5 3.5M3 8 1.7 6.5M3 8l1.5-1.3M8 5v3l2 1.5"],
  timer: [
    "E916",
    "M8 13.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM8 6v2.5M6.5 1.8h3M12 4l1-1",
  ],
  bell: [
    "EA8F",
    "M4 11.5h8l-1-2v-3a3 3 0 0 0-6 0v3l-1 2Zm2.8 1.5a1.3 1.3 0 0 0 2.4 0",
  ],
  globe: [
    "E774",
    "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM2.5 8h11M8 2.5c3 3.2 3 7.8 0 11-3-3.2-3-7.8 0-11",
  ],
  flag: ["E7C1", "M4 13.5v-11h7.5l-2 3 2 3H4"],
  sun: [
    "E706",
    "M8 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 2v1m0 10v1M2 8h1m10 0h1M3.8 3.8l.7.7m7 7 .7.7m0-8.4-.7.7m-7 7-.7.7",
  ],
  moon: ["E708", "M12.5 9.5A5 5 0 0 1 6.5 3.5a5 5 0 1 0 6 6Z"],
  focus: [
    "F272",
    "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  ],
  vol: ["E767", "M3 6.5v3h2L8 12V4L5 6.5Zm7.5-.5a3 3 0 0 1 0 4"],
  mute: ["E74F", "M3 6.5v3h2L8 12V4L5 6.5Zm7.5 0 3 3m0-3-3 3"],
  full: ["E740", "M3 6V3h3m4 0h3v3m0 4v3h-3m-4 0H3v-3"],
  mic: [
    "E720",
    "M8 9.5a2 2 0 0 0 2-2v-3a2 2 0 0 0-4 0v3a2 2 0 0 0 2 2Zm-4-2a4 4 0 0 0 8 0m-4 4v2",
  ],
  power: ["E7E8", "M8 2.5v5M5 4.3a5 5 0 1 0 6 0"],
  pen: ["E70F", "m3 13 .7-3L11 2.7 13.3 5 6 12.3 3 13Z"],
  turn: ["E7AD", "M4 8a4.5 4.5 0 1 0 1.5-3.3M4 3v3h3"],
  show: ["E786", "M2.5 3.5h11v8h-11zM7 5.8v3.4L9.8 7.5zM5 13.5h6"],
  info: [
    "E946",
    "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8 7.5V11M8 5.3v.01",
  ],
  scan: ["E8D2", "M3 13 7.5 3h1L13 13M4.5 9.5h7"],
  fit: ["E9A6", "M2.5 3.5h11v9h-11zM5 6h6v4H5z"],
  out: [
    "E71F",
    "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm3.3-1.2L14 14M5 7h4",
  ],
  in: [
    "E8A3",
    "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm3.3-1.2L14 14M5 7h4M7 5v4",
  ],
  play: ["E768", "M5 3.2v9.6L12.8 8Z", 0],
  pause: ["E769", "M5.5 3.5v9m5-9v9", 1.8],
  prev: ["E892", "M12 3.5v9L5.5 8ZM4 3.5v9"],
  next: ["E893", "M4 3.5v9L10.5 8ZM12 3.5v9"],
  mix: [
    "E8B1",
    "M2.5 4.5h2.5l5 7h3m-2-2 2 2-2 2M2.5 11.5h2.5l1.5-2m2.5-3.5 1-1.5h3m-2-2 2 2-2 2",
  ],
  loop: ["E8EE", "M3 8V5h9m-2-2 2 2-2 2m3 1v3H4m2-2-2 2 2 2"],
  top: ["EE49", "M2.5 3.5h11v9h-11zM8 7h4v4H8z"],
  end: [
    "E733",
    "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM4.2 4.2l7.6 7.6",
  ],
  perf: ["E9D9", "M2.5 8.5h2.7L7 4l2.5 8.5L11 8.5h2.5"],
  wand: [
    "E790",
    "M8 13.5a5.5 5.5 0 1 1 5.5-5.5c0 2-2.5 1.5-3.5 2s0 3.5-2 3.5ZM5.5 7h.01M8 5.3h.01M10.7 7h.01",
  ],
  link: ["E8A7", "M9 3h4v4m0-4L7.5 8.5M7 4H3v9h9V9"],
} satisfies Record<string, Glyph>;
export type SymbolName = keyof typeof GLYPHS;

const hasFont =
  /Windows/.test(navigator.userAgent) &&
  (() => {
    const c = document.createElement("canvas").getContext("2d")!;
    c.font = '40px "Segoe Fluent Icons","Segoe MDL2 Assets",monospace';
    return c.measureText("\uE710\uE8BB").width === 80;
  })();

export function symbol(name: SymbolName) {
  const [code, path, width]: Glyph = GLYPHS[name];
  if (hasFont) return `<i class="g" aria-hidden="true">&#x${code};</i>`;
  const line =
    width === undefined
      ? ""
      : width
        ? ` stroke-width="${width}"`
        : ' fill="currentColor" stroke="none"';
  return `<svg class="g" viewBox="0 0 16 16" aria-hidden="true"${line}><path d="${path}"/></svg>`;
}
