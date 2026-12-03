// What every extractor reads: one file of one repository at one ref.
//
// The extractors in this folder are pure: they get a `Reader` and return
// data, or throw a RefError that names the file, the ref and what's missing.
// The site (src/lib/code-ref.ts) and `make refs:check`
// (scripts/check-refs.mjs) hand them different readers, so both run the very
// same parsing. Only erasable TypeScript here: Node runs these files as they
// are.

export type Source = {
  repo: string
  ref: string
  path: string
  text: string
}

export type Reader = (path: string) => Promise<Source>

export class RefError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RefError'
  }
}

// A link to the file at the ref, or to one line of it.
export const blobUrl = (source: Pick<Source, 'repo' | 'ref' | 'path'>, line?: number) =>
  `https://github.com/${source.repo}/blob/${source.ref}/${source.path}${line ? `#L${line}` : ''}`

export const where = (source: Pick<Source, 'repo' | 'ref' | 'path'>) => `${source.repo} ${source.path} at ${source.ref}`

// The file's lines, whether it was saved with LF or CRLF endings.
export const linesOf = (source: Pick<Source, 'text'>) => source.text.split(/\r?\n/)

// The 1-based line where `symbol` is defined: a declaration in Rust, Go,
// Dart or JavaScript, or a make target. Only a definition counts, so a
// rename fails even while old mentions linger.
export function lineOf(source: Source, symbol: string): number {
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const lines = linesOf(source)
  const definition = new RegExp(String.raw`^\s*(pub(\([^)]*\))?\s+)?(export\s+)?(const|static|fn|struct|enum|type|mod|func|var|let|class|final|function|interface)\s+(\S+\s+)?${escaped}\b`)
  const make = new RegExp(String.raw`^${escaped}:`)
  for (const re of [definition, make]) {
    const index = lines.findIndex((line) => re.test(line))
    if (index >= 0) return index + 1
  }
  throw new RefError(`${where(source)}: no \`${symbol}\``)
}
