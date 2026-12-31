// Checks every code reference the site makes: runs each extractor in
// src/lib/extract/ and resolves each <CodeRef> on the pages, against each
// component's latest shipped release, or a ref you pick. It's the same parsing
// the build runs, without the build, so it's quick enough for every code push.
//
//   node scripts/check-refs.mjs [--ref main] [--component firmware]
//
// Without --ref it reads CODE_REF, as the build does, then each latest
// shipped release.
//
// Exits 1 and names each broken reference. GITHUB_TOKEN, GH_TOKEN or a
// signed-in `gh` lifts the anonymous rate limit.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { erdParts } from '../src/lib/extract/ent.ts'
import { bleProtocol, deviceTimings, nvsLayout, SCHEDULE_FILE } from '../src/lib/extract/device.ts'
import { makeHelp } from '../src/lib/extract/make.ts'
import { boardPins } from '../src/lib/extract/pins.ts'
import { lineOf, RefError } from '../src/lib/extract/source.ts'
import { githubToken } from './lib/github-token.mjs'

const { values } = parseArgs({ options: { ref: { type: 'string' }, component: { type: 'string' } } })
const registry = JSON.parse(await readFile('src/data/versions.json', 'utf8'))
const erdLayout = JSON.parse(await readFile('src/data/erd-layout.json', 'utf8'))
const token = githubToken()
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'open-aiq-docs', ...(token && { Authorization: `Bearer ${token}` }) }

// What each component is checked for, beyond its <CodeRef>s.
const extractors = {
  firmware: { 'BLE lines': async (r) => (await bleProtocol(r)).lines, 'NVS rows': nvsLayout, timings: deviceTimings, 'pin lines': async (r) => (await boardPins(r)).lines, 'make targets': makeHelp },
  // The diagram's layout is checked against a ref you name, such as main, so a
  // new table shows up here before it ships. At the shipped release the build
  // puts an unplaced table in a "New" area instead of failing.
  backend: { 'make targets': makeHelp, ...(values.ref && { 'database parts': (r) => erdParts(r, erdLayout) }) },
  frontend: { 'make targets': makeHelp },
  app: { 'make targets': makeHelp },
  hardware: { 'make targets': makeHelp },
  docs: { 'make targets': makeHelp },
}
const aliases = { device: 'firmware' }

async function github(path) {
  const response = await fetch(`https://api.github.com${path}`, { headers })
  if (response.status === 404) return null
  if (!response.ok) throw new RefError(`GitHub ${path}: HTTP ${response.status}`)
  return response.json()
}

// The newest published, non-prerelease release that deploy contains, as
// latestShipped(repo, true) in src/lib/github-data.ts decides it. A
// repository without a deploy branch ships every release. Anything unknown
// throws: a missing release list, or a tag deploy can't be compared with.
async function latestShipped(repo) {
  const list = await github(`/repos/${repo}/releases?per_page=100`)
  if (!list) throw new RefError(`${repo}: GitHub has no release list for it`)
  const releases = list
    .filter((r) => !r.draft && !r.prerelease)
    .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
  const hasDeploy = (await github(`/repos/${repo}/branches/deploy`)) !== null
  for (const release of releases) {
    if (!hasDeploy) return release.tag_name
    const compare = await github(`/repos/${repo}/compare/${encodeURIComponent(release.tag_name)}...deploy`)
    if (!compare) throw new RefError(`${repo}: can't compare ${release.tag_name} with deploy (is the tag missing?)`)
    if (compare.status === 'ahead' || compare.status === 'identical') return release.tag_name
  }
  throw new RefError(`${repo} has no shipped release`)
}

function reader(component, repo, ref) {
  return async (path) => {
    if (component === 'docs') return { repo, ref, path, text: await readFile(path, 'utf8').catch(() => { throw new RefError(`${repo} ${path} at ${ref}: no such file`) }) }
    const file = await github(`/repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`)
    if (!file || Array.isArray(file) || file.content === undefined) throw new RefError(`${repo} ${path} at ${ref}: no such file`)
    return { repo, ref, path, text: Buffer.from(file.content, 'base64').toString('utf8') }
  }
}

// Every <CodeRef ...> in the pages and components under src/, by its literal
// props (single or double quoted), and every timing('NAME') the prose reads
// from src/data/device-timing.ts, and every <DbRef> to the database.
async function pageRefs() {
  const refs = []
  const timings = []
  const parts = []
  const problems = []
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) await walk(path)
      else if (/\.(mdx|astro)$/.test(entry.name)) {
        const text = await readFile(path, 'utf8')
        for (const [tag] of text.matchAll(/<CodeRef\b[^>]*>/g)) {
          const prop = (name) => {
            const match = new RegExp(String.raw`\b${name}=(?:"([^"]*)"|'([^']*)')`).exec(tag)
            return match ? (match[1] ?? match[2]) : undefined
          }
          const [component, file] = [prop('component'), prop('path')]
          if (!component || !file || /\{/.test(tag)) problems.push(`${path}: ${tag} needs literal component and path props`)
          else refs.push({ page: path, component, path: file, symbol: prop('symbol') })
        }
        for (const [, table, column] of text.matchAll(/<DbRef\s+table="([^"]+)"(?:\s+column="([^"]+)")?\s*\/>/g)) parts.push({ page: path, id: column ? `${table}.${column}` : table })
        for (const [, name] of text.matchAll(/\btiming\(\s*['"](\w+)['"]\s*\)/g)) timings.push({ page: path, name })
      }
    }
  }
  await walk('src')
  return { refs, timings, parts, problems }
}

const only = values.component ? (aliases[values.component] ?? values.component) : null
// A branch, tag or commit: letters, digits and . _ / -, not starting with -.
if (values.ref !== undefined && !/^[A-Za-z0-9._][A-Za-z0-9._/-]*$/.test(values.ref)) {
  console.error(`--ref \`${values.ref}\` isn't a branch, tag or commit SHA.`)
  process.exit(1)
}
if (only && !Object.hasOwn(extractors, only)) {
  console.error(`Unknown component \`${values.component}\`. Use one of: ${Object.keys(extractors).join(', ')}, device.`)
  process.exit(1)
}

const { refs, timings: timingRefs, parts: partRefs, problems: failures } = await pageRefs()
for (const component of Object.keys(extractors)) {
  if (only && component !== only) continue
  const repo = component === 'docs' ? 'open-aiq/docs' : registry.components[component].repo
  let ref
  try {
    ref = component === 'docs' ? 'main' : (values.ref || process.env.CODE_REF || (await latestShipped(repo)))
  } catch (error) {
    failures.push(`${component}: ${error.message}`)
    continue
  }
  const read = reader(component, repo, ref)
  const found = []
  for (const [what, run] of Object.entries(extractors[component])) {
    try {
      const result = await run(read)
      found.push(`${result.length} ${what}`)
      // The prose's timing('NAME') calls must name a const that exists.
      if (run === deviceTimings)
        for (const t of timingRefs)
          if (!result.some((timing) => timing.name === t.name)) failures.push(`${t.page}: timing('${t.name}') names no const in ${SCHEDULE_FILE}`)
      if (what === 'database parts')
        for (const part of partRefs) if (!result.includes(part.id)) failures.push(`${part.page}: <DbRef> names \`${part.id}\`, which isn't in the database`)
    } catch (error) {
      failures.push(`${component}: ${error.message}`)
    }
  }
  const mine = refs.filter((r) => r.component === component)
  for (const r of mine) {
    try {
      const source = await read(r.path)
      if (r.symbol) lineOf(source, r.symbol)
    } catch (error) {
      failures.push(`${r.page}: <CodeRef> ${error.message}`)
    }
  }
  console.log(`${component} at ${ref}: ${[...found, `${mine.length} page refs`].join(', ')}`)
}
for (const r of refs) if (!extractors[r.component]) failures.push(`${r.page}: <CodeRef> names unknown component \`${r.component}\``)

if (failures.length) {
  console.error(`\n${failures.length} broken reference(s):`)
  for (const failure of failures) console.error(`  - ${failure}`)
  console.error('\nFix the docs to match the code (the code wins), or the code if it broke a contract.')
  process.exit(1)
}
console.log('\nEvery code reference resolves.')
