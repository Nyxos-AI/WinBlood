import "./explorer.css";
import { menu } from "../../desktop/menu";
import { open } from "../../desktop/windows";
import { disk, project, type Item } from "../../files/disk";
import { appIcon, button, numberOf, tabBar, toggle } from "../../lib/controls";
import { $, $$, hit, own } from "../../lib/dom";
import { symbol, type SymbolName } from "../../lib/symbols";
import { repo } from "../../repo";
import type { App } from "../app";

const FOLDER =
  '<svg class="fo" viewBox="0 0 16 16"><path fill="#e8a317" d="M1 3.5C1 2.7 1.7 2 2.5 2h3.2l1.6 1.6h6.2c.8 0 1.5.7 1.5 1.5V12H1z"/><path fill="#ffd257" d="M1 6h14v6.5c0 .8-.7 1.5-1.5 1.5h-11C1.7 14 1 13.3 1 12.5z"/></svg>';
const PAGE =
  '<svg class="fo" viewBox="0 0 16 16"><path fill="#fff" stroke="#9aa5b4" d="M3 1.5h6.5L13 5v9.5H3z"/><path stroke="#7fa6dc" fill="none" d="M5 7.5h6M5 9.5h6M5 11.5h4"/></svg>';
const COLORS: { [name in SymbolName]?: string } = {
  desk: "#2aa5c9",
  dl: "#1fa36b",
  doc: "#5b83b8",
  img: "#3a8ee6",
  note: "#e0664c",
  video: "#8a63d2",
  pc: "#3a8ee6",
};
/** These places are pinned in the sidebar. */
const PINNED = 6;
const SORTS: { text: string; by(item: Item): string | number }[] = [
  { text: "Name", by: ({ name }) => name.toLowerCase() },
  { text: "Type", by: ({ type }) => type },
  { text: "Size", by: ({ size }) => size ?? 0 },
];

function picture({ app, symbol: name, kids }: Item) {
  if (app) return appIcon(app);
  if (name) return `<span style="color:${COLORS[name]}">${symbol(name)}</span>`;
  return kids ? FOLDER : PAGE;
}
const kilobytes = (size?: number) =>
  size ? `${size.toLocaleString()} KB` : "";
const released = new Date(repo.release.date);

export const explorer: App = {
  html: `${tabBar(FOLDER)}
<div class="xn">${button("back", "Back", "back")}${button("fwd", "Forward", "fwd")}${button("up", "Up", "up")}${button("sync", "Refresh", "sync")}<div class="box path"></div><label class="box w"><input placeholder="Search">${symbol("find")}</label></div>
<div class="xc">${button("plus", "New", "new", `<span>New</span>${symbol("down")}`)}<i></i>${button("cut", "Cut", "of")}${button("copy", "Copy", "of")}${button("paste", "Paste", "of")}${button("name", "Rename", "of")}${button("share", "Share", "of")}${button("bin", "Delete", "of bin")}<i class="w"></i>${button("sort", "Sort", "sort w", `<span>Sort</span>${symbol("down")}`)}${button("dots", "See more", "w")}${button("info", "Details", "push det w", "<span>Details</span>")}</div>
<div class="xb"><nav class="w"></nav><div class="files" role="listbox"></div><aside hidden></aside></div>
<footer class="st"><span></span><span class="s"></span></footer>`,

  run(window) {
    const sidebar = $("nav", window);
    const list = $(".files", window);
    const details = $("aside", window);
    const filter = $("input", window);
    const path = $(".path", window);
    const [total, selection] = $$(".st span", window);
    const [back, forward, up] = ["back", "fwd", "up"].map((name) =>
      $<HTMLButtonElement>(`.${name}`, window),
    );
    const places = disk.kids();
    let trail: Item[] = project;
    let before: Item[][] = [];
    let after: Item[][] = [];
    let rows: Item[] = [];
    let picked = -1;
    let sort = SORTS[0];
    /** What was made and deleted here, by the folder it is in. */
    const made = new Map<string, Item[]>();
    const gone = new Set<string>();

    const here = () => trail[trail.length - 1];
    const idOf = ({ name }: Item) => `${here().name}/${name}`;
    const contents = () => [
      ...(here().kids?.() ?? []),
      ...(made.get(here().name) ?? []),
    ];

    function go(to: Item[]) {
      before.push(trail);
      after = [];
      turnTo(to);
    }
    function turnTo(to: Item[]) {
      trail = to;
      filter.value = "";
      draw();
    }
    function enter(item: Item) {
      if (item.kids) go([...trail, item]);
      else item.open?.();
    }

    function draw() {
      const folder = here();
      const query = filter.value.toLowerCase();
      rows = contents()
        .filter((item) => !gone.has(idOf(item)))
        .filter(({ name }) => name.toLowerCase().includes(query));
      // The places of this PC have an order of their own.
      if (folder !== disk)
        rows.sort(
          (a, b) =>
            Number(!!b.kids) - Number(!!a.kids) ||
            (sort.by(a) < sort.by(b) ? -1 : 1),
        );
      picked = -1;

      $(".nm", window).textContent = folder.name;
      $(".tab > :first-child", window).outerHTML = picture(folder);
      filter.placeholder = `Search ${folder.name}`;
      path.innerHTML = trail
        .map(({ name }, i) =>
          i
            ? `${symbol("right")}<button data-n="${i}">${name}</button>`
            : `<button data-n="0">${symbol("pc")}</button>`,
        )
        .join("");
      back.disabled = !before.length;
      forward.disabled = !after.length;
      up.disabled = trail.length < 2;
      $$("button", sidebar).forEach((b, i) =>
        b.classList.toggle("on", places[i] === trail[1]),
      );

      const empty = query
        ? "No items match your search."
        : "This folder is empty.";
      list.innerHTML =
        '<div class="hd"><span>Name</span><span>Date modified</span><span>Type</span><span>Size</span></div>' +
        (rows
          .map((item, i) => {
            const date = (item.date ?? released).toLocaleDateString();
            return `<div role="option" data-n="${i}"><span>${picture(item)}${item.name}</span><span>${date}</span><span>${item.type}</span><span>${kilobytes(item.size)}</span></div>`;
          })
          .join("") || `<p>${empty}</p>`);
      pick(-1);
    }

    function pick(row: number) {
      picked = row;
      const item: Item | undefined = rows[row];
      $$("[role=option]", list).forEach((r, i) =>
        r.classList.toggle("on", i === row),
      );
      total.textContent = `${rows.length} item${rows.length === 1 ? "" : "s"}`;
      selection.textContent = `1 item selected  ${kilobytes(item?.size)}`;
      selection.hidden = !item;
      for (const button of $$<HTMLButtonElement>(".of", window))
        button.disabled = !item;

      const { name, type, size, text } = item ?? here();
      const kind = [type, kilobytes(size)].filter(Boolean).join(", ");
      details.innerHTML = `<div class="pv">${picture(item ?? here())}</div><b>${name}</b><p>${kind}</p>`;
      if (!text) return;
      const preview = document.createElement("pre");
      preview.textContent = text;
      details.append(preview);
    }

    function createFolder() {
      const taken = new Set(contents().map(({ name }) => name));
      let name = "New folder";
      for (let n = 2; taken.has(name); n++) name = `New folder (${n})`;
      const folder: Item = {
        name,
        type: "File folder",
        kids: () => [],
        date: new Date(),
      };
      made.set(here().name, [...(made.get(here().name) ?? []), folder]);
      draw();
    }
    const createText = () =>
      open("notepad", { name: "New Text Document.txt", text: "" });

    sidebar.innerHTML = places
      .map(
        (place, i) =>
          `<button data-n="${i}">${picture(place)}${place.name}${i < PINNED ? symbol("pin") : ""}</button>`,
      )
      .join("");
    sidebar.onclick = (e) => {
      const place = hit(e, "button");
      if (place) go([disk, places[numberOf(place)]]);
    };
    list.onclick = (e) => {
      const row = hit(e, "[data-n]");
      const twice = e.detail === 2 || e.pointerType === "touch";
      if (row && twice) enter(rows[numberOf(row)]);
      else pick(row ? numberOf(row) : -1);
    };
    path.onclick = (e) => {
      const part = hit(e, "button");
      if (!part || numberOf(part) === trail.length - 1) return;
      go(trail.slice(0, numberOf(part) + 1));
    };
    back.onclick = () => {
      after.push(trail);
      turnTo(before.pop()!);
    };
    forward.onclick = () => {
      before.push(trail);
      turnTo(after.pop()!);
    };
    up.onclick = () => go(trail.slice(0, -1));
    $(".sync", window).onclick = filter.oninput = draw;
    $(".new", window).onclick = (e) =>
      menu(own(e), [
        { text: "Folder", action: createFolder, symbol: "folder" },
        { text: "Text Document", action: createText, symbol: "doc" },
      ]);
    $(".sort", window).onclick = (e) =>
      menu(
        own(e),
        SORTS.map((choice) => ({
          text: choice.text,
          action: () => {
            sort = choice;
            draw();
          },
          symbol: choice === sort && "check",
        })),
      );
    $(".bin", window).onclick = () => {
      gone.add(idOf(rows[picked]));
      draw();
    };
    $(".det", window).onclick = (e) => (details.hidden = !toggle(own(e)));
    draw();

    return {
      press({ key }) {
        if (key === "ArrowDown") pick(Math.min(rows.length - 1, picked + 1));
        else if (key === "ArrowUp") pick(Math.max(0, picked - 1));
        else if (key === "Enter" && rows[picked]) enter(rows[picked]);
        else if (key === "Backspace" && trail.length > 1)
          go(trail.slice(0, -1));
        else return false;
        return true;
      },
    };
  },
};
