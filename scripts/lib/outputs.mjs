// Shared by the generators in scripts/: write each output, or with --check
// report the ones that are stale. Outputs in sibling repositories (../frontend,
// ../app, ../device) are handled only when that repository is checked out next
// to docs, so docs works on its own.
import { existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export const check = process.argv.includes("--check");

export const readJson = async (path) => JSON.parse(await readFile(resolve(path), "utf8"));

// A build that can't run on this machine returns SKIP; check mode leaves that
// output alone instead of calling it stale.
export const SKIP = Symbol("skip");

const skipped = new Set();

// True when `repo` is unset (a docs output) or checked out next to docs.
export function available(repo) {
  if (!repo || existsSync(resolve(repo))) return true;
  if (!skipped.has(repo)) console.log(`Skipped ${repo} outputs (it isn't checked out)`);
  skipped.add(repo);
  return false;
}

// Writes or checks text outputs ({ path, build, repo? }) and returns how many
// are stale. `build` returns the contents, or SKIP.
export async function syncText(outputs) {
  let stale = 0;
  for (const { path, build, repo } of outputs) {
    if (!available(repo)) continue;
    const contents = build();
    if (contents === SKIP) {
      console.log(`Skipped ${path} (a tool it needs isn't installed)`);
      continue;
    }
    const target = resolve(path);
    if (check) {
      const current = existsSync(target) ? await readFile(target, "utf8") : "";
      if (current !== contents) {
        console.error(`Stale: ${path}`);
        stale += 1;
      }
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    await writeFile(target, contents);
    console.log(`Wrote ${path}`);
  }
  return stale;
}
