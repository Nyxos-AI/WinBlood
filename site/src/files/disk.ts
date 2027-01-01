// The files on this PC, for File Explorer and Search.
import type { AppId, Entry } from "../../build/repo.ts";
import { downloadInstaller } from "../desktop/installer";
import { open } from "../desktop/windows";
import { visit } from "../lib/dom";
import type { SymbolName } from "../lib/symbols";
import { appIds, repo } from "../repo";
import { photos } from "./album";

export interface Item {
  name: string;
  type: string;
  /** In KB, if it is known. */
  size?: number;
  date?: Date;
  text?: string;
  /** What it looks like, if not like a page or a folder. */
  app?: AppId | "setup";
  symbol?: SymbolName;
  /** Folders have `kids`, files `open`. */
  kids?: () => Item[];
  open?: () => void;
}
/** A text, as Notepad opens it. */
export interface Doc {
  name: string;
  text: string;
}

export const NOTES: Doc = {
  name: "Notes.txt",
  text: `WinBlood replaces apps one at a time. The originals stay on the disk.

Want one back?
Settings > Apps > Installed apps > WinBlood > Modify

Still works in Notepad
- F5 types the time and date
- A file that starts with .LOG keeps a diary

Never type "Bush hid the facts" on an empty page.
`,
};
const WEEKEND: Doc = {
  name: "Weekend.txt",
  text: `Bring a blanket for the picnic.
Charge the camera.
Do not defragment the SSD.
`,
};

const folder = (
  name: string,
  kids: () => Item[],
  symbol?: SymbolName,
): Item & { kids: () => Item[] } => ({
  name,
  type: "File folder",
  kids,
  symbol,
});

const textFile = (doc: Doc): Item => ({
  name: doc.name,
  type: "Text Document",
  size: 1,
  text: doc.text,
  open: () => open("notepad", doc),
});

const program = (id: AppId): Item => ({
  name: `${id}.exe`,
  type: "Application",
  app: id,
  open: () => open(id),
});

const installer: Item = {
  name: "WinBloodSetup.exe",
  type: "Application",
  size: Math.round(repo.release.size / 1024),
  app: "setup",
  open: downloadInstaller,
};

const pictures = () =>
  photos.map(({ name, width, height }, i): Item => ({
    name,
    type: "JPG File",
    size: Math.round((width * height) / 9000),
    symbol: "img",
    open: () => open("photos", i),
  }));

/** The repository. Its files open on GitHub, only the first one is a text here. */
function source(entries: Entry[], path = ""): Item[] {
  return entries.map(([name, content]) => {
    const at = path + name;
    if (typeof content !== "number")
      return folder(name, () => source(content, `${at}/`));
    const ending = /\.(\w+)$/.exec(name)?.[1].toUpperCase();
    const file = {
      name,
      type: ending ? `${ending} File` : "File",
      size: content,
    };
    if (at === "README.md")
      return { ...textFile({ name, text: repo.readme }), ...file };
    return { ...file, open: () => visit(`${repo.url}/blob/main/${at}`) };
  });
}

const winBlood = folder("WinBlood", () => [
  ...source(repo.files),
  folder("build", () => [...appIds.map(program), installer]),
]);
/** From the second one on, there is always another one inside. */
const newFolder = (n: number): Item =>
  folder(n > 1 ? `New folder (${n})` : "New folder", () =>
    n > 1 ? [newFolder(n + 1)] : [],
  );

const heartbeat: Item = {
  name: "Heartbeat.wav",
  type: "WAV File",
  size: 1034,
  symbol: "note",
  open: () => open("soundrecorder"),
};
const transfusion: Item = {
  name: "Transfusion.mp4",
  type: "MP4 File",
  symbol: "video",
  open: () => open("mediaplayer"),
};

const places = [
  folder("Desktop", () => [installer, textFile(NOTES)], "desk"),
  folder("Downloads", () => [installer], "dl"),
  folder("Documents", () => [textFile(NOTES), textFile(WEEKEND)], "doc"),
  folder("Pictures", pictures, "img"),
  folder("Music", () => [heartbeat], "note"),
  folder("Videos", () => [transfusion], "video"),
  folder("Code", () => [winBlood, newFolder(1), newFolder(2)]),
];
/** Where File Explorer starts. */
export const disk = folder("This PC", () => places, "pc");
export const project = [disk, places[places.length - 1], winBlood];
