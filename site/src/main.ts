// Styles apply in the order of these imports: first what windows have in
// common, then the apps.
import "./style.css";
import "./desktop/headline";
import "./desktop/taskbar";
import "./desktop/start";
import { install } from "./desktop/windows";
import { startWallpaper } from "./desktop/wallpaper";
import "./desktop/context-menu";
import "./desktop/input";
import { apps } from "./apps";

install(apps);
// Headline and taskbar come first, the bloom right after them.
requestAnimationFrame(() => setTimeout(startWallpaper));
