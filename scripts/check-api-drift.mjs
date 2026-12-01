import { readFile } from "node:fs/promises";

// The API reference documents what's deployed: the backend's latest release,
// not its main branch. OPENAIQ_API_SPEC_URL overrides it with any swagger.yaml.
async function upstreamSpec() {
  if (process.env.OPENAIQ_API_SPEC_URL)
    return {
      url: process.env.OPENAIQ_API_SPEC_URL,
      label: process.env.OPENAIQ_API_SPEC_URL,
      fix: "npm run sync:api -- <path to that swagger.yaml>",
    };
  const headers = { accept: "application/vnd.github+json", "user-agent": "open-aiq-docs" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(
    "https://api.github.com/repos/open-aiq/backend/releases/latest",
    { headers },
  );
  if (!response.ok)
    throw new Error(`Unable to find the latest backend release: HTTP ${response.status}`);
  const { tag_name: tag } = await response.json();
  return {
    url: `https://raw.githubusercontent.com/open-aiq/backend/${tag}/docs/swagger.yaml`,
    label: `open-aiq/backend ${tag}`,
    fix: `make api:sync TAG=${tag}`,
  };
}

const upstream = await upstreamSpec();
const local = (await readFile("src/assets/openapi/swagger.yaml", "utf8"))
  .replace(/\r\n/g, "\n")
  .trimEnd();
const response = await fetch(upstream.url);
if (!response.ok)
  throw new Error(`Unable to download ${upstream.url}: HTTP ${response.status}`);
const remote = (await response.text()).replace(/\r\n/g, "\n").trimEnd();

if (local !== remote) {
  console.error(`The committed API snapshot differs from ${upstream.label}.`);
  console.error(`Run: ${upstream.fix}`);
  process.exit(1);
}
console.log(`API snapshot matches ${upstream.label}.`);

// Compare the catalog as data, so formatting differences don't count as drift.
const localProblems = JSON.stringify(
  JSON.parse(await readFile("src/assets/openapi/problems.json", "utf8")),
);
const problemURL = new URL("problems.json", upstream.url).href;
const problemResponse = await fetch(problemURL);
if (!problemResponse.ok)
  throw new Error(
    `Unable to download ${problemURL}: HTTP ${problemResponse.status}`,
  );
const remoteProblems = JSON.stringify(await problemResponse.json());
if (localProblems !== remoteProblems) {
  console.error(`The committed problem catalog differs from ${upstream.label}.`);
  console.error(`Run: ${upstream.fix}`);
  process.exit(1);
}
console.log(`Problem catalog matches ${upstream.label}.`);
