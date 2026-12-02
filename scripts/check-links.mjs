import { readdir, readFile, stat } from 'node:fs/promises'
import { dirname, extname, join, normalize, resolve } from 'node:path'

async function files(directory) {
  return (await Promise.all((await readdir(directory)).map(async (name) => {
    const path = join(directory, name)
    return (await stat(path)).isDirectory() ? files(path) : path
  }))).flat()
}

const root = resolve('dist')
// The prototype comes from other repositories' release assets
// (make prototype:sync), so its pages aren't checked here.
const htmlFiles = (await files(root)).filter(
  (file) => extname(file) === '.html' && !file.startsWith(join(root, 'prototype')),
)

// Every id on a page, read once per file, so `page/#anchor` links can be
// checked as well as the page itself.
const idCache = new Map()
async function idsIn(file) {
  if (!idCache.has(file)) {
    const html = await readFile(file, 'utf8')
    idCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])))
  }
  return idCache.get(file)
}

const failures = []
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8')
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const value = match[1]
    if (/^(?:https?:|mailto:|tel:|data:)/.test(value)) continue
    const [path, fragment] = value.split('#')
    const clean = path.split('?')[0]
    let target = file
    if (clean) {
      target = clean.startsWith('/')
        ? join(root, clean.slice(1))
        : resolve(dirname(file), clean)
      if (clean.endsWith('/')) target = join(target, 'index.html')
      else if (!extname(target)) target = join(target, 'index.html')
      target = normalize(target)
      try { await stat(target) } catch { failures.push(`${file.slice(root.length + 1)} -> ${value}`); continue }
    }
    // `#` alone and Starlight's `#_top` are page tops, not anchors.
    if (!fragment || fragment === '_top' || extname(target) !== '.html') continue
    const id = decodeURIComponent(fragment)
    if (!(await idsIn(target)).has(id)) failures.push(`${file.slice(root.length + 1)} -> ${value} (no id="${id}")`)
  }
}
if (failures.length) {
  console.error(`Broken internal links:\n${[...new Set(failures)].join('\n')}`)
  process.exit(1)
}
console.log(`Checked internal links and anchors in ${htmlFiles.length} HTML files.`)
