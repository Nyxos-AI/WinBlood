import { repo } from "../repo";
import { toast } from "./toast";

/** What to do with the file that is being downloaded. */
export const explainInstaller = () =>
  toast(
    "setup",
    "WinBloodSetup.exe",
    "Run it, choose your apps and select Install. You can switch back any time.",
  );

export function downloadInstaller() {
  location.href = repo.installer;
  explainInstaller();
}
