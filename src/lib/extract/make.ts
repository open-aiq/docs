// Every make target a repository lists in `make help`: the `## target: help`
// lines of its Makefile and the files it `include`s, in that order. This
// mirrors the help recipe every Makefile shares:
//   sed -n 's/^## //p' $(MAKEFILE_LIST) | awk '{ i = index($0, ": ") ... }'

import { blobUrl, linesOf, RefError, where, type Reader, type Source } from './source.ts'

export type MakeTarget = { target: string; help: string; url: string }

function targets(source: Source): MakeTarget[] {
  return linesOf(source).flatMap((line, i) => {
    if (!line.startsWith('## ')) return []
    const text = line.slice(3)
    const split = text.indexOf(': ')
    // A `## ` line without `: ` is a blank line in the help output.
    if (split < 0) return []
    return [{ target: text.slice(0, split), help: text.slice(split + 2), url: blobUrl(source, i + 1) }]
  })
}

export async function makeHelp(read: Reader): Promise<MakeTarget[]> {
  const makefile = await read('Makefile')
  // `include x` must exist; `-include .env` is optional and never committed.
  const included = [...makefile.text.matchAll(/^include\s+(.+)$/gm)].flatMap((m) => m[1].trim().split(/\s+/))
  const sources = [makefile, ...(await Promise.all(included.map((path) => read(path))))]
  const all = sources.flatMap(targets)
  if (!all.some((t) => t.target === 'help')) throw new RefError(`${where(makefile)}: no \`## help: ...\` line`)
  return all
}
