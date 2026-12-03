// Reads the shapes the firmware keeps its facts in: a `///` doc followed by a
// `pub const`, grouped under plain `// Section.` comments, and the
// `error_codes!` table.

import { RefError, where, type Source } from './source.ts'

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

// Every `pub const` at the start of a line, with its doc and section.
export function rustConsts(source: Source): RustConst[] {
  const consts: RustConst[] = []
  let doc: string[] = []
  let section: string | null = null
  const lines = source.text.split('\n')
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
    if (/^#\[/.test(line)) continue
    const item = /^pub const (\w+): ([^=]+?) = (.+?);\s*$/.exec(line)
    if (item) consts.push({ name: item[1], type: item[2].trim(), raw: item[3].trim(), doc: joinDoc(doc), section, line: i + 1 })
    doc = []
  }
  return consts
}

// The doc of a `pub fn`, or throws.
export function rustFnDoc(source: Source, name: string): { doc: string; line: number } {
  const lines = source.text.split('\n')
  const index = lines.findIndex((line) => new RegExp(String.raw`^pub fn ${name}\b`).test(line))
  if (index < 0) throw new RefError(`${where(source)}: no \`pub fn ${name}\``)
  const doc: string[] = []
  for (let i = index - 1; i >= 0 && /^\/\/\//.test(lines[i]); i--) doc.unshift(lines[i].replace(/^\/\/\/ ?/, ''))
  if (!doc.length) throw new RefError(`${where(source)}: \`pub fn ${name}\` has no doc comment`)
  return { doc: joinDoc(doc), line: index + 1 }
}

// The rows of a `name! { /// doc  Variant => "value", ... }` invocation.
export function rustTable(source: Source, macro: string): RustTableRow[] {
  const lines = source.text.split('\n')
  const start = lines.findIndex((line) => line.startsWith(`${macro}! {`))
  if (start < 0) throw new RefError(`${where(source)}: no \`${macro}! { ... }\` table`)
  const rows: RustTableRow[] = []
  let doc: string[] = []
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line === '}') break
    const docLine = /^\/\/\/ ?(.*)$/.exec(line)
    if (docLine) {
      doc.push(docLine[1])
      continue
    }
    const row = /^(\w+) => "([^"]*)",$/.exec(line)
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
