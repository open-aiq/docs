// Checks the committed API snapshot (swagger.yaml, problems.json and erd.json) against
// the backend's latest release, because the API reference documents what's
// live, not the backend's main branch. OPENAIQ_API_SPEC_URL compares with any
// swagger.yaml instead.
//
// If they differ, it says which side is behind and what to do about it.
import { readFile } from "node:fs/promises";
import { githubToken } from "./lib/github-token.mjs";

const REPO = "open-aiq/backend";
const FILES = ["swagger.yaml", "problems.json", "erd.json"];

class CheckError extends Error {}

function fail(...lines) {
  throw new CheckError(lines.join("\n"));
}

async function latestRelease() {
  const token = githubToken();
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "open-aiq-docs",
      ...(token && { authorization: `Bearer ${token}` }),
    },
  });
  if (response.headers.get("x-ratelimit-remaining") === "0" && !response.ok)
    fail(
      "Couldn't check the API snapshot: GitHub's hourly request limit is used up.",
      "",
      "  Why: without a sign-in, GitHub allows 60 requests an hour.",
      "  Fix: run 'gh auth login' or set GITHUB_TOKEN, then try again.",
    );
  if (!response.ok)
    fail(`Couldn't find the latest backend release: HTTP ${response.status}`);
  return (await response.json()).tag_name;
}

const releaseFiles = (ref) =>
  `https://raw.githubusercontent.com/${REPO}/${ref}/docs/swagger.yaml`;

// Compares the JSON files as data, so formatting doesn't count as a change.
function normalize(file, text) {
  return file.endsWith(".json")
    ? JSON.stringify(JSON.parse(text))
    : text.replace(/\r\n/g, "\n").trimEnd();
}

// The snapshot files that differ from the ones beside this swagger.yaml.
async function changedFrom(url) {
  const changed = await Promise.all(
    FILES.map(async (file) => {
      const source = file === "swagger.yaml" ? url : new URL(file, url).href;
      const response = await fetch(source);
      if (!response.ok) fail(`Couldn't download ${source}: HTTP ${response.status}`);
      const local = await readFile(`src/assets/openapi/${file}`, "utf8");
      return normalize(file, local) !== normalize(file, await response.text());
    }),
  );
  return FILES.filter((_, index) => changed[index]);
}

async function check() {
  const override = process.env.OPENAIQ_API_SPEC_URL;
  if (override) {
    const changed = await changedFrom(override);
    if (changed.length)
      fail(
        `The API snapshot (${changed.join(", ")}) differs from ${override}.`,
        "",
        "  Fix: make api:sync SWAGGER=<path to that swagger.yaml>",
      );
    return override;
  }

  const tag = await latestRelease();
  const changed = await changedFrom(releaseFiles(tag));
  if (!changed.length) return `${REPO} ${tag}`;

  const heading = `The API snapshot (${changed.join(", ")}) doesn't match ${REPO} ${tag}, the latest release.`;
  const why = "  Why it matters: the API reference documents the live API, so it can't be ahead or behind.";
  // Matching main means the docs already describe work that hasn't shipped.
  const ahead = !(await changedFrom(releaseFiles("main"))).length;
  if (ahead)
    fail(
      heading,
      "",
      "  What happened: the docs match the backend's main branch, which has API changes that aren't released yet.",
      why,
      "  Fix: release the backend first, then run this check again. The docs don't need a change.",
    );
  fail(
    heading,
    "",
    "  What happened: either the backend shipped a change the docs don't have, or the docs describe a backend branch that isn't merged.",
    why,
    `  Fix, if the docs are behind: make api:sync TAG=${tag}`,
    "  Fix, if the docs are ahead: release the backend first, then run this check again.",
  );
}

try {
  console.log(`The API snapshot matches ${await check()}.`);
} catch (error) {
  if (!(error instanceof CheckError)) throw error;
  console.error(`error: ${error.message}`);
  process.exit(1);
}
