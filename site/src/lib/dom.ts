type Tags = HTMLElementTagNameMap;

/** The first match. Only ask for what is there. */
export function $<K extends keyof Tags>(
  selector: K,
  root?: ParentNode,
): Tags[K];
export function $<E extends HTMLElement = HTMLElement>(
  selector: string,
  root?: ParentNode,
): E;
export function $(selector: string, root: ParentNode = document) {
  return root.querySelector(selector)!;
}

export function $$<K extends keyof Tags>(
  selector: K,
  root?: ParentNode,
): Tags[K][];
export function $$<E extends HTMLElement = HTMLElement>(
  selector: string,
  root?: ParentNode,
): E[];
export function $$(selector: string, root: ParentNode = document) {
  return [...root.querySelectorAll(selector)];
}

/** The element around what an event is about. */
export const hit = (e: Event, selector: string) =>
  (e.target as Element).closest<HTMLElement>(selector);

/** The element an event handler belongs to. */
export const own = (e: Event) => e.currentTarget as HTMLElement;

export const desk = $("#desk");
export const night = matchMedia("(prefers-color-scheme: dark)");
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Gives a canvas as many pixels as it covers on the screen. */
export function sharpen(canvas: HTMLCanvasElement) {
  const scale = Math.min(devicePixelRatio || 1, 2);
  const { clientWidth: width, clientHeight: height } = canvas;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  if (width && (canvas.width !== w || canvas.height !== h)) {
    canvas.width = w;
    canvas.height = h;
  }
  return { width, height, scale };
}

export function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function toggleFullscreen(element: HTMLElement) {
  if (document.fullscreenElement) document.exitFullscreen();
  else element.requestFullscreen?.();
}

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Opens a page next to this one. */
export const visit = (url: string) => void open(url, "_blank", "noopener");

/** Leaves the page alone if nothing has changed. */
export function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
