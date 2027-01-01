import "./search.css";
import { showAbout } from "../../desktop/about";
import { close, open } from "../../desktop/windows";
import { disk, type Item } from "../../files/disk";
import { appIcon, numberOf } from "../../lib/controls";
import { $, $$, hit } from "../../lib/dom";
import { symbol } from "../../lib/symbols";
import { appIds, repo } from "../../repo";
import type { App } from "../app";

const MOST = 6;
/** New folders have no end, so Search has to stop somewhere. */
const DEPTH = 3;

interface Hit {
  icon: string;
  name: string;
  text: string;
  open?: () => void;
}

const apps = appIds.map((id) => ({
  icon: appIcon(id),
  name: repo.apps[id].name,
  text: "App",
  open: () => open(id),
}));

type Found = Item & { path: string };
function walk(folder: Item, path: string, depth = DEPTH): Found[] {
  if (!depth) return [];
  return folder.kids!().flatMap((item) => [
    { ...item, path },
    ...(item.kids ? walk(item, `${path} > ${item.name}`, depth - 1) : []),
  ]);
}

/** The line with the match, or where the file is. */
function describe({ text, path }: Found, query: string) {
  const at = text?.toLowerCase().indexOf(query) ?? -1;
  if (!text || at < 0) return path;
  const line = text.slice(text.lastIndexOf("\n", at) + 1).split("\n")[0];
  return line || path;
}

/** The text with its first match marked. */
function mark(text: string, query: string) {
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) return [text];
  const match = document.createElement("mark");
  match.textContent = text.slice(at, at + query.length);
  return [text.slice(0, at), match, text.slice(at + query.length)];
}

export const search: App = {
  size: "find",
  live: true,
  html: `<div class="hits" role="listbox"></div>
<label class="ask">${symbol("find")}<input aria-label="Search" placeholder="Search" value="picnic" spellcheck="false" autocomplete="off"><button data-x aria-label="Close">${symbol("x")}</button></label>`,

  run(window) {
    const input = $("input", window);
    const list = $(".hits", window);
    const files = [
      ...new Map(
        walk(disk, "This PC")
          .filter((item) => item.open && !item.app)
          .reverse()
          .map((item) => [item.name, item]),
      ).values(),
    ].reverse();
    let hits: Hit[] = [];
    let picked = 0;

    const winver: Hit = {
      icon: appIcon("setup"),
      name: "winver",
      text: "Run command",
      open() {
        close();
        showAbout();
      },
    };
    const clippy: Hit = {
      icon: "📎",
      name: "It looks like you're trying to search.",
      text: "Would you like help?",
      open() {
        input.value = "";
        draw();
        input.focus();
      },
    };

    function find(query: string): Hit[] {
      const has = (text = "") => text.toLowerCase().includes(query);
      return [
        ...apps.filter(({ name }) => has(name)),
        ...(query.length > 2 && "winver".startsWith(query) ? [winver] : []),
        ...(query === "clippy" ? [clippy] : []),
        ...files
          .filter(({ name, text }) => has(name) || has(text))
          .map((file) => ({
            icon: symbol(file.symbol ?? "doc"),
            name: file.name,
            text: describe(file, query),
            open: file.open,
          })),
      ].slice(0, MOST);
    }

    function draw() {
      const query = input.value.trim().toLowerCase();
      hits = query ? find(query) : apps.slice(0, 5);
      list.innerHTML =
        hits
          .map(
            ({ icon }, i) =>
              `<button role="option" data-n="${i}"><span class="pc">${icon}</span><span><b></b><small></small></span></button>`,
          )
          .join("") || "<p>No results</p>";
      $$("button", list).forEach((row, i) => {
        $("b", row).append(...mark(hits[i].name, query));
        $("small", row).append(...mark(hits[i].text, query));
      });
      pick(0);
    }
    function pick(row: number) {
      picked = row;
      $$("button", list).forEach((b, i) => b.classList.toggle("on", i === row));
    }

    input.oninput = draw;
    input.onkeydown = ({ key }) => {
      if (key === "ArrowDown") pick(Math.min(picked + 1, hits.length - 1));
      else if (key === "ArrowUp") pick(Math.max(picked - 1, 0));
      else if (key === "Enter") hits[picked]?.open?.();
      else return true;
      return false;
    };
    list.onclick = (e) => {
      const row = hit(e, "button");
      if (row) hits[numberOf(row)].open?.();
    };
    draw();
  },
};
