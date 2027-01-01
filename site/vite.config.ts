import { defineConfig } from "vite";
import { readRepo } from "./build/repo.ts";

export default defineConfig(async () => {
  const repo = await readRepo();
  return {
    // For src/repo.ts, and for %FASTER% in index.html.
    define: { __REPO__: repo, "import.meta.env.FASTER": repo.faster },
    // The icons belong to the apps next door.
    server: { fs: { allow: [".."] } },
  };
});
