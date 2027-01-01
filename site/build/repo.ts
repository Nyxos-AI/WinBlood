// What the site says about WinBlood, read from the repository and its latest
// release whenever the site is built. What can't be found fails the build.
import { readdirSync, readFileSync, statSync } from "node:fs";

const URL_OF_REPO = "https://github.com/Nyxos-AI/WinBlood";
const INSTALLER = `${URL_OF_REPO}/releases/latest/download/WinBloodSetup.exe`;
const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

/** First Windows 11, then WinBlood. */
type Pair = [number, number];
/** A file with its size in KB, or a folder with what is in it. */
export type Entry = [name: string, content: number | Entry[]];
export type Repo = Awaited<ReturnType<typeof readRepo>>;
export type AppId = keyof Repo["apps"];

function readApps(report: string) {
  const find = (pattern: string) => {
    const match = new RegExp(pattern, "m").exec(report);
    if (!match)
      throw new Error(`benchmarks/README.md: no match for ${pattern}`);
    return [Number(match[1]), Number(match[2])] as Pair;
  };
  const time = (row: string) =>
    find(`^\\| ${row} \\| ([\\d.]+) \\| ([\\d.]+) \\|`);
  const memory = (row: string) =>
    find(`^\\| ${row} \\|(?:[^|]+\\|){3} ([\\d.]+) / ([\\d.]+) \\|`);
  const app = (name: string) => ({
    name,
    ms: time(name),
    memory: memory(name) as Pair | undefined,
  });
  const [blood, windows] = find(
    "Task Manager used ([\\d.]+) MiB versus ([\\d.]+) MiB of private memory",
  );
  // In the order of the taskbar.
  return {
    explorer: app("File Explorer"),
    search: {
      name: "Search",
      ms: time("Find a content match"),
      memory: undefined,
    },
    notepad: app("Notepad"),
    calculator: app("Calculator"),
    photos: app("Photos"),
    mediaplayer: app("Media Player"),
    clock: app("Clock"),
    camera: app("Camera"),
    snippingtool: app("Snipping Tool"),
    soundrecorder: app("Sound Recorder"),
    taskmgr: {
      name: "Task Manager",
      ms: time("Task Manager in foreground"),
      memory: [windows, blood] as Pair,
    },
  };
}

/** What git keeps, without dotfiles: build output and empty folders are left out. */
function readFolder(folder: URL): Entry[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((e) => !/^\.|^(node_modules|dist)$|\.exe$/.test(e.name))
    .map((e): Entry => {
      const url = new URL(e.name + (e.isDirectory() ? "/" : ""), folder);
      return e.isDirectory()
        ? [e.name, readFolder(url)]
        : [e.name, Math.ceil(statSync(url).size / 1024)];
    })
    .filter(([, content]) => typeof content === "number" || content.length);
}

/** Asks the download itself, because the API only answers a few times an hour. */
async function readRelease() {
  const latest = await fetch(INSTALLER, { method: "HEAD", redirect: "manual" });
  const url = latest.headers.get("location") ?? "";
  const version = /\/download\/v([^/]+)\//.exec(url)?.[1];
  const file = version && (await fetch(url, { method: "HEAD" }));
  if (!file || !file.ok) throw new Error(`No installer at ${INSTALLER}`);
  return {
    version,
    size: Number(file.headers.get("content-length")),
    date: Date.parse(file.headers.get("last-modified")!),
  };
}

export async function readRepo() {
  const report = read("benchmarks/README.md");
  const pairs = /all (\d+) pairs/.exec(report)?.[1];
  if (!pairs) throw new Error("benchmarks/README.md: no number of pairs");
  const apps = readApps(report);
  // Search is always running, so it has no start to compare.
  const { search: _, ...started } = apps;
  return {
    url: URL_OF_REPO,
    installer: INSTALLER,
    release: await readRelease(),
    apps,
    pairs,
    faster: Math.floor(
      Math.max(...Object.values(started).map(({ ms }) => ms[0] / ms[1])),
    ),
    files: readFolder(root),
    // Notepad shows plain text, so the HTML at the top is left out.
    readme: "# WinBlood\n\n" + read("README.md").replace(/<p[^]*<\/p>\s*/, ""),
  };
}
