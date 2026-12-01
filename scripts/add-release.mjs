// Adds a released version to the version registry (src/data/versions.json),
// so the releases page lists it with its short label.
//
//   node scripts/add-release.mjs <component> <version> <info>
//   node scripts/add-release.mjs --check     # only re-format; fails on changes
//
// The registry workflow runs this when a component repository ships a
// release. The version's major.minor must already be registered in a line,
// which `make release` checked before the release was cut. Adding a version
// twice only updates its label.
import { readFile, writeFile } from "node:fs/promises";

const path = "src/data/versions.json";

// The registry's own layout: objects of plain values on one line (except the
// component descriptions under "components"), everything else one entry per
// line.
function format(value, indent = "", at = []) {
  const inner = indent + "  ";
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return `[\n${value.map((v, i) => inner + format(v, inner, [...at, i])).join(",\n")}\n${indent}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    const describesComponent = at.length === 2 && at[0] === "components";
    if (!describesComponent && entries.every(([, v]) => v === null || typeof v !== "object")) {
      return `{ ${entries.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ")} }`;
    }
    return `{\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${format(v, inner, [...at, k])}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}

const fail = (message) => {
  console.error(`error: ${message}`);
  process.exit(1);
};

const text = await readFile(path, "utf8");
const registry = JSON.parse(text);

if (process.argv[2] === "--check") {
  if (format(registry) + "\n" !== text) fail(`${path} isn't in the registry's layout`);
  console.log(`${path} layout is fine.`);
  process.exit(0);
}

const [component, rawVersion, info] = process.argv.slice(2);
if (!component || !rawVersion || !info)
  fail("usage: node scripts/add-release.mjs <component> <version> <info>");
if (!registry.components?.[component]) fail(`unknown component '${component}'`);

const version = rawVersion.replace(/^v/, "");
const match = /^(\d+)\.(\d+)\.\d+(?:-[0-9A-Za-z.-]+)?$/.exec(version);
if (!match) fail(`'${rawVersion}' is not a semantic version`);
const minor = `${match[1]}.${match[2]}`;

const line = registry.lines.find((l) => l.components?.[component] === minor);
if (!line) fail(`${component} ${minor} isn't registered in any line`);

line.releases ??= {};
const releases = (line.releases[component] ??= []);
const existing = releases.find((r) => r.version === version);
if (existing) {
  existing.info = info;
} else {
  releases.push({ version, info });
}

await writeFile(path, format(registry) + "\n");
console.log(`${existing ? "Relabelled" : "Added"} ${component} ${version} (${info}) in line ${line.line}.`);
