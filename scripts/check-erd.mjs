// Checks that the database diagram has a place for every table in the synced
// schema (src/assets/openapi/erd.json) and comes out tidy: nothing overlaps,
// no line runs over a table, no lines cross.
//
// Like check:api, it stays out of `validate`: a backend release that adds a
// table must still sync and deploy. The site shows such a table in a "New"
// area until someone gives it a place.
import { readFile } from "node:fs/promises";
import { problemsWith } from "../src/lib/erd/layout.ts";

const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const erd = await json("src/assets/openapi/erd.json");
const problems = problemsWith(erd, await json("src/data/erd-layout.json"));
if (problems.length) {
  console.error("The database diagram needs a change in src/data/erd-layout.json:");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error("The rules are in the oaiq-erd-layout skill.");
  process.exit(1);
}
console.log(`The database diagram places all ${erd.tables.length} tables tidily.`);
