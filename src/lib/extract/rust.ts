// Reads the shapes the firmware keeps its facts in: a `///` doc followed by a
// `pub const`, grouped under plain `// Section.` comments, and the
// `error_codes!` table.

import { linesOf, RefError, where, type Source } from './source.ts'

export type RustConst = {
  name: string
  type: string
  // The value as written: `"PING"`, `10 * 60_000`, `["a", "b"]`.
  raw: string
  // The `///` doc lines joined into one paragraph, or '' when there's none.
  doc: string
  // The nearest `// Section.` comment above it, or null.
  section: string | null
  line: number
}

export type RustTableRow = { variant: string; value: string; doc: string; line: number }

const joinDoc = (lines: string[]) => lines.join(' ').replace(/\s+/g, ' ').trim()

// The line without a trailing `// comment`. A `//` inside a string literal
// (a URL, say) stays, and a `"` inside a char literal (`'"'`) starts no
// string.
export function stripComment(line: string): string {
  let inString = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (inString) {
      if (char === '\\') i++
      else if (char === '"') inString = false
    } else if (char === "'") {
      // A char literal such as 'a', '\\'' or '\\u{1F600}'; a lifetime has
      // no closing quote, so it's left alone.
      const literal = /^'(?:\\u\{[0-9a-fA-F]+\}|\\.|[^\\'])'/.exec(line.slice(i))
      if (literal) i += literal[0].length - 1
    } else if (char === '"') inString = true
    else if (char === '/' && line[i + 1] === '/') return line.slice(0, i).trimEnd()
  }
  return line.trimEnd()
}

// The start of a public item at the top level: `pub const`, `pub static`,
// with any visibility such as `pub(crate)`.
// A `pub const fn` is a function, not a value, so it doesn't count.
const PUB_ITEM = /^pub(?:\([^)]*\))?\s+(?:const(?!\s+(?:unsafe\s+|async\s+|extern\s+\S+\s+)?fn\b)|static(?:\s+mut)?)\s+\w+/
const PUB_ITEM_PARTS = /^pub(?:\([^)]*\))?\s+(?:const|static(?:\s+mut)?)\s+(\w+)\s*:\s*([^=]+?)\s*=\s*(.+);$/s

// Every top-level `pub const` or `pub static`, with its doc and section.
// rustfmt may wrap one over several lines, and it may end in a `//` comment.
// One that starts like an item but can't be read throws, so nothing drops
// out of a docs table without a word.
export function rustConsts(source: Source): RustConst[] {
  const consts: RustConst[] = []
  let doc: string[] = []
  let section: string | null = null
  const lines = linesOf(source)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const docLine = /^\/\/\/ ?(.*)$/.exec(line)
    if (docLine) {
      doc.push(docLine[1])
      continue
    }
    const comment = /^\/\/ (.*)$/.exec(line)
    if (comment) {
      section = comment[1].trim()
      doc = []
      continue
    }
    // Attributes keep the doc above them; a multi-line one ends with `]`.
    if (/^#\[/.test(line)) {
      while (!stripComment(lines[i]).endsWith(']') && i + 1 < lines.length) i++
      continue
    }
    if (PUB_ITEM.test(line)) {
      const start = i
      const parts = [stripComment(line).trim()]
      while (!parts[parts.length - 1].endsWith(';') && i + 1 < lines.length) parts.push(stripComment(lines[++i]).trim())
      const joined = parts.filter(Boolean).join(' ')
      // A literal it misread (a raw string, say) would swallow the next
      // item; stop rather than drop it.
      if (/\bpub(?:\([^)]*\))?\s+(?:const|static)\s/.test(joined.slice(1)))
        throw new RefError(`${where(source)}: line ${start + 1} runs into the next item; is a literal on it unusual?`)
      const item = PUB_ITEM_PARTS.exec(joined)
      if (!item) throw new RefError(`${where(source)}: line ${start + 1} starts a \`pub const\` that can't be read as \`pub const NAME: Type = value;\``)
      consts.push({ name: item[1], type: item[2].trim(), raw: item[3].trim(), doc: joinDoc(doc), section, line: start + 1 })
    }
    doc = []
  }
  return consts
}

// The doc of a `pub fn`, or throws.
export function rustFnDoc(source: Source, name: string): { doc: string; line: number } {
  const lines = linesOf(source)
  const index = lines.findIndex((line) => new RegExp(String.raw`^pub(\([^)]*\))?\s+fn\s+${name}\b`).test(line))
  if (index < 0) throw new RefError(`${where(source)}: no \`pub fn ${name}\``)
  // Attributes such as `#[must_use]` may sit between the doc and the fn.
  let i = index - 1
  while (i >= 0 && /^#\[/.test(lines[i])) i--
  const doc: string[] = []
  for (; i >= 0 && /^\/\/\//.test(lines[i]); i--) doc.unshift(lines[i].replace(/^\/\/\/ ?/, ''))
  if (!doc.length) throw new RefError(`${where(source)}: \`pub fn ${name}\` has no doc comment`)
  return { doc: joinDoc(doc), line: index + 1 }
}

// The rows of a `name! { /// doc  Variant => "value", ... }` invocation.
export function rustTable(source: Source, macro: string): RustTableRow[] {
  const lines = linesOf(source)
  const start = lines.findIndex((line) => line.startsWith(`${macro}! {`))
  if (start < 0) throw new RefError(`${where(source)}: no \`${macro}! { ... }\` table`)
  const rows: RustTableRow[] = []
  let doc: string[] = []
  for (let i = start + 1; i < lines.length; i++) {
    const raw = lines[i].trim()
    const docLine = /^\/\/\/ ?(.*)$/.exec(raw)
    if (docLine) {
      doc.push(docLine[1])
      continue
    }
    // Plain comments and blank lines carry no row.
    const line = stripComment(lines[i]).trim()
    if (line === '') continue
    if (line === '}') break
    // The last row may leave out its comma.
    const row = /^(\w+) => "([^"]*)",?$/.exec(line)
    if (!row) throw new RefError(`${where(source)}: line ${i + 1} of \`${macro}!\` isn't \`Variant => "TEXT",\``)
    rows.push({ variant: row[1], value: row[2], doc: joinDoc(doc), line: i + 1 })
    doc = []
  }
  if (!rows.length) throw new RefError(`${where(source)}: \`${macro}!\` has no rows`)
  return rows
}

// Finds one const, or throws.
export function rustConst(source: Source, consts: RustConst[], name: string): RustConst {
  const found = consts.find((c) => c.name === name)
  if (!found) throw new RefError(`${where(source)}: no \`pub const ${name}\``)
  return found
}

// A const's doc, or throws when it has none: the docs show it to readers.
export function documented(source: Source, item: { name?: string; variant?: string; doc: string }): string {
  if (!item.doc) throw new RefError(`${where(source)}: \`${item.name ?? item.variant}\` has no \`///\` doc comment`)
  return item.doc
}

// A `"string"` value.
export function rustString(source: Source, item: RustConst): string {
  const match = /^"((?:[^"\\]|\\.)*)"$/.exec(item.raw)
  if (!match) throw new RefError(`${where(source)}: \`${item.name}\` isn't a string literal`)
  return match[1].replace(/\\(.)/g, '$1')
}

// A `["a", "b"]` value.
export function rustStrings(source: Source, item: RustConst): string[] {
  const match = /^\[(.*)\]$/.exec(item.raw)
  const parts = match?.[1].split(',').map((part) => part.trim()).filter(Boolean)
  if (!parts?.length || parts.some((part) => !/^"[^"\\]*"$/.test(part)))
    throw new RefError(`${where(source)}: \`${item.name}\` isn't an array of string literals`)
  return parts.map((part) => part.slice(1, -1))
}

// An integer written with `_`, `*` and `+` only, such as `10 * 60_000`.
export function rustInteger(source: Source, item: RustConst): number {
  if (!/^[\d_\s*+]+$/.test(item.raw)) throw new RefError(`${where(source)}: \`${item.name}\` = \`${item.raw}\` isn't plain integer arithmetic`)
  return item.raw
    .split('+')
    .map((term) => term.split('*').reduce((product, factor) => product * Number(factor.replace(/[_\s]/g, '')), 1))
    .reduce((sum, term) => sum + term, 0)
}

// Rewrites rustdoc links (``[`NAME`]``) with `resolve`, or to plain code.
export const unlink = (doc: string, resolve: (name: string) => string | null = () => null) =>
  doc.replace(/\[`([^`]+)`\](\([^)]*\))?/g, (_, name: string) => resolve(name) ?? `\`${name}\``)
