import type { AppId } from "../../build/repo.ts";
import type { App } from "./app";
import { calculator } from "./calculator/calculator";
import { camera } from "./camera/camera";
import { clock } from "./clock/clock";
import { explorer } from "./explorer/explorer";
import { mediaplayer } from "./mediaplayer/mediaplayer";
import { notepad } from "./notepad/notepad";
import { photos } from "./photos/photos";
import { search } from "./search/search";
import { snippingtool } from "./snippingtool/snippingtool";
import { soundrecorder } from "./soundrecorder/soundrecorder";
import { taskmgr } from "./taskmgr/taskmgr";

export const apps: Record<AppId, App> = {
  calculator,
  camera,
  clock,
  explorer,
  mediaplayer,
  notepad,
  photos,
  search,
  snippingtool,
  soundrecorder,
  taskmgr,
};
