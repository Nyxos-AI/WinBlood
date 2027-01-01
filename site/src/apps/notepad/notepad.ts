import "./notepad.css";
import { menu } from "../../desktop/menu";
import { NOTES, type Doc } from "../../files/disk";
import { appIcon, button, tabBar } from "../../lib/controls";
import { $, $$, own, save } from "../../lib/dom";
import { clamp, shortTime } from "../../lib/format";
import type { App } from "../app";

export const notepad: App = {
  html: `${tabBar(appIcon("notepad"))}
<div class="menus">
<button class="file">File</button><button class="edit">Edit</button><button class="see">View</button>
<span class="fmt">${button("scan", "Headings")}${button("list", "Lists")}<button class="ib" title="Bold"><b>B</b></button><button class="ib" title="Italic"><em>I</em></button></span>
${button("gear", "Settings", "push")}
</div>
<textarea spellcheck="false" aria-label="Text editor"></textarea>
<footer class="st"><span class="at"></span><span class="n"></span><span class="w">Plain text</span><span class="z"></span><span class="w">Windows (CRLF)</span><span class="enc">UTF-8</span></footer>`,

  run(window, { arg, close }) {
    const text = $("textarea", window);
    const name = $(".nm", window);
    const encoding = $(".enc", window);
    const bar = $(".st", window);
    let size = 100;

    function status() {
      const lines = text.value.slice(0, text.selectionStart).split("\n");
      const column = lines[lines.length - 1].length + 1;
      $(".at", window).textContent = `Ln ${lines.length}, Col ${column}`;
      $(".n", window).textContent = `${text.value.length} characters`;
      $(".z", window).textContent = `${size}%`;
    }
    function load(doc: Doc) {
      text.value = doc.text;
      name.textContent = doc.name;
      encoding.textContent = "UTF-8";
      text.setSelectionRange(0, 0);
      status();
    }
    function clear() {
      load({ name: "Untitled", text: "" });
      text.focus();
    }
    function keep() {
      const file = name.textContent.replace(/^Untitled$/, "Untitled.txt");
      save(new Blob([text.value], { type: "text/plain" }), file);
    }
    function zoom(to: number) {
      size = clamp(to, 10, 500);
      text.style.fontSize = `${(size / 100) * 14}px`;
      status();
    }

    // Typing like this is the only way to keep what Undo knows.
    function command(name: string, value?: string) {
      text.focus();
      document.execCommand(name, false, value);
    }
    const type = (what: string) => command("insertText", what);
    const stamp = () => {
      const now = new Date();
      type(`${shortTime(now)} ${now.toLocaleDateString()}`);
    };
    const wrap = (mark: string) => () => {
      const { selectionStart: from, selectionEnd: to } = text;
      type(mark + text.value.slice(from, to) + mark);
      const middle = text.selectionStart - mark.length;
      if (from === to) text.setSelectionRange(middle, middle);
    };
    const prefix = (mark: string) => () => {
      const at = text.value.lastIndexOf("\n", text.selectionStart - 1) + 1;
      text.setSelectionRange(at, at);
      type(mark);
    };

    text.oninput = () => {
      status();
      if (text.value.trim() !== "Bush hid the facts") return;
      setTimeout(() => {
        text.value = "畂桳栠摩琠敨映捡獴";
        encoding.textContent = "UTF-16 LE";
        status();
      }, 700);
    };
    text.onkeyup = text.onclick = status;
    text.onkeydown = (e) => {
      if (e.key === "F5") stamp();
      else if (e.ctrlKey && e.key === "s") keep();
      else return;
      e.preventDefault();
    };
    text.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        zoom(size - Math.sign(e.deltaY) * 10);
      },
      { passive: false },
    );

    $(".file", window).onclick = (e) =>
      menu(own(e), [
        { text: "New tab", action: clear, hint: "Ctrl+N" },
        { text: "Save", action: keep, hint: "Ctrl+S" },
        null,
        { text: "Exit", action: close },
      ]);
    $(".edit", window).onclick = (e) =>
      menu(own(e), [
        { text: "Undo", action: () => command("undo"), hint: "Ctrl+Z" },
        null,
        {
          text: "Select all",
          action: () => {
            text.focus();
            text.select();
          },
          hint: "Ctrl+A",
        },
        { text: "Time/Date", action: stamp, hint: "F5" },
      ]);
    $(".see", window).onclick = (e) =>
      menu(own(e), [
        { text: "Zoom in", action: () => zoom(size + 10) },
        { text: "Zoom out", action: () => zoom(size - 10) },
        { text: "Restore default zoom", action: () => zoom(100) },
        null,
        {
          text: "Status bar",
          action: () => (bar.hidden = !bar.hidden),
          symbol: !bar.hidden && "check",
        },
        {
          text: "Word wrap",
          action: () => text.classList.toggle("nowrap"),
          symbol: !text.classList.contains("nowrap") && "check",
        },
      ]);
    $(".tabs > .g", window).onclick = clear;
    const [heading, list, bold, italic] = $$(".fmt button", window);
    heading.onclick = prefix("# ");
    list.onclick = prefix("- ");
    bold.onclick = wrap("**");
    italic.onclick = wrap("*");

    load((arg as Doc | undefined) ?? NOTES);
  },
};
