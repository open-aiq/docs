// Where each part of the database is defined, from the Ent schema in
// `internal/platform/ent/schema/` in open-aiq/backend, and what the diagram's
// data says about it (docs/erd.json, written by `make erd:gen` there).

import { mismatches, problemsWith, type Erd, type Layout, type Table } from '../erd/layout.ts'
import { blobUrl, lineOf, linesOf, RefError, where, type Reader } from './source.ts'

export const ERD_FILE = 'docs/erd.json'
export const SCHEMA_DIR = 'internal/platform/ent/schema'

export type CodeLine = { url: string; label: string }

/** `DeviceReading` lives in `device_reading.go`. */
export const schemaFile = (entity: string) =>
  `${SCHEMA_DIR}/${entity.replace(/(?<!^)([A-Z])/g, '_$1').toLowerCase()}.go`

/** The line that defines each table and column, by its ID. A join table has
 *  no schema of its own, so it's left out.
 *
 *  Anything that can't be found throws, unless `onMissing` takes it. The site
 *  passes one: between a backend release and the sync that follows, its
 *  snapshot and the shipped schema can differ, and a missing link is better
 *  than a failed deploy. */
export async function schemaLines(
  read: Reader,
  tables: Table[],
  onMissing: (error: RefError) => void = (error) => { throw error },
): Promise<Record<string, CodeLine>> {
  const found: Record<string, CodeLine> = {}
  for (const table of tables) {
    if (!table.entity) continue
    let source, typeLine: number
    try {
      source = await read(schemaFile(table.entity))
      typeLine = lineOf(source, table.entity)
    } catch (error) {
      if (!(error instanceof RefError)) throw error
      onMissing(error)
      continue
    }
    const { path } = source
    const at = (line: number): CodeLine => ({ url: blobUrl(source, line), label: `${path.split('/').at(-1)}:${line}` })
    found[table.id] = at(typeLine)
    const lines = linesOf(source)
    for (const column of table.columns) {
      const field = new RegExp(String.raw`^\s*field\.\w+\("${column.name}"|StorageKey\("${column.name}"\)`)
      const index = lines.findIndex((line) => field.test(line))
      // Ent adds an `id` by itself when the schema doesn't define one.
      if (index < 0 && column.name !== 'id') {
        onMissing(new RefError(`${where(source)}: no field \`${column.name}\``))
        continue
      }
      found[column.id] = at(index < 0 ? typeLine : index + 1)
    }
  }
  return found
}

export async function readErd(read: Reader): Promise<Erd> {
  const source = await read(ERD_FILE)
  const erd = JSON.parse(source.text) as Erd
  if (erd.version !== 1) throw new RefError(`${where(source)}: format version ${erd.version}, but the docs read version 1`)
  return erd
}

/** Fails when the diagram's layout and the schema at this ref disagree, or the
 *  diagram would come out untidy. Returns the ID of every part. */
export async function erdParts(read: Reader, layout: Layout): Promise<string[]> {
  const erd = await readErd(read)
  const problems = [...new Set([...mismatches(erd, layout), ...problemsWith(erd, layout)])]
  if (problems.length) throw new RefError(`${ERD_FILE}: ${problems.join('; ')}. See the oaiq-erd-layout skill`)
  await schemaLines(read, erd.tables)
  return erd.tables.flatMap((table) => [table.id, ...table.columns.map((column) => column.id)])
}
