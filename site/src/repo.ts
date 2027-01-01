import type { AppId, Repo } from "../build/repo.ts";

declare const __REPO__: Repo;
export const repo = __REPO__;
export const appIds = Object.keys(repo.apps) as AppId[];
