import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crossings, mismatches, notesFor, pathOf, place, problemsWith, sortColumns, untidy, type Column, type Erd, type Layout, type Table } from './layout.ts'

// A frozen copy, not the live files: these tests are about the code. The live
// schema changes with every backend release, and must never fail the build
// that brings it in; `make erd:check` and `make refs:check` look at that.
const { erd, layout }: { erd: Erd; layout: Layout } = JSON.parse(readFileSync('src/lib/erd/fixture.json', 'utf8'))

const column = (table: string, name: string, more: Partial<Column> = {}): Column => ({
  id: `${table}.${name}`, name, type: 'bigint', nullable: false, primaryKey: name === 'id', foreignKey: false, unique: false, ...more,
})
const table = (id: string, ...columns: Column[]): Table => ({ id, primaryKey: ['id'], columns: [column(id, 'id'), ...columns], indexes: [] })
const link = (from: string, name: string, to: string) => ({
  id: `${from}.${name}->${to}.id`, name: `${from}_${name}`, from: { table: from, columns: [name] }, to: { table: to, columns: ['id'] },
  oneToOne: false, optional: false, onDelete: 'CASCADE', onUpdate: 'NO ACTION',
})

test('the diagram is tidy', () => {
  const placed = place(erd, layout)
  assert.deepEqual(untidy(placed), [])
  assert.equal(crossings(placed.lines), 0)
})

test('the diagram leaves nothing out', () => {
  const placed = place(erd, layout)
  assert.deepEqual(placed.cards.map((card) => card.table.id).sort(), erd.tables.map((t) => t.id).sort())
  assert.equal(placed.cards.flatMap((card) => card.columns).length, erd.tables.flatMap((t) => t.columns).length)
  assert.equal(placed.lines.length, erd.relations.length)
  const notes = placed.cards.flatMap((card) => card.notes)
  assert.equal(notes.length, erd.relations.length + erd.tables.flatMap((t) => t.indexes).length)
})

test('rows that face each other across a gutter never meet', () => {
  const xs = place(erd, layout).lines
    .filter((line) => ['ota_jobs', 'device_logs'].includes(line.relation.from.table) && line.relation.to.table === 'devices')
    .map((line) => ({ start: line.points[0][0], lane: line.points[1][0] }))
  const [left, right] = xs.sort((a, b) => a.start - b.start)
  assert.ok(left.lane < right.lane)
})

test('mismatches names every table and part that only one side has', () => {
  assert.deepEqual(mismatches({ ...erd, tables: [...erd.tables, table('sensors')] }, layout), [
    'table `sensors` has no place in src/data/erd-layout.json',
  ])
  assert.deepEqual(mismatches(erd, { areas: [...layout.areas, { id: 'x', label: 'X', tables: [{ id: 'gone', row: 9, column: 1 }] }], explain: ['devices.gone'] }), [
    'src/data/erd-layout.json places `gone`, which isn\'t a table',
    'src/data/erd-layout.json explains `devices.gone`, which isn\'t in the schema',
  ])
})

test('new tables land in a New area without disturbing the rest', () => {
  const before = place(erd, layout)
  const after = place(
    {
      ...erd,
      tables: [...erd.tables, table('a', column('a', 'device_id', { foreignKey: true })), table('b'), table('c', column('c', 'log_id', { foreignKey: true })), table('d')],
      relations: [...erd.relations, link('a', 'device_id', 'devices'), link('c', 'log_id', 'ota_jobs')],
    },
    layout,
  )
  assert.equal(after.areas.at(-1)!.label, 'New')
  assert.deepEqual(after.cards.slice(0, before.cards.length), before.cards)
  assert.deepEqual(untidy(after), [])
})

test('a relation between any two tables stays clear of every card', () => {
  for (const from of erd.tables)
    for (const to of erd.tables) {
      const extra = { ...link(from.id, from.columns.at(-1)!.name, to.id), from: { table: from.id, columns: [from.columns.at(-1)!.name] } }
      const placed = place({ ...erd, relations: [...erd.relations, extra] }, layout)
      assert.deepEqual(untidy(placed), [], extra.id)
      for (const [x, y] of placed.lines.flatMap((line) => line.points)) assert.ok(x > 0 && x < placed.width && y > 0 && y < placed.height)
    }
})

test('problemsWith accepts a layout that is a release ahead, not one that is behind', () => {
  assert.deepEqual(problemsWith(erd, layout), [])
  const ahead = { ...layout, areas: [...layout.areas, { id: 'x', label: 'X', tables: [{ id: 'soon', row: 3, column: 3 }] }] }
  assert.deepEqual(problemsWith(erd, ahead), [])
  assert.match(problemsWith({ ...erd, tables: [...erd.tables, table('sensors')] }, layout)[0], /`sensors` has no place/)
})

test('a table dropped from the schema leaves no gap or error', () => {
  const without = (id: string): Erd => ({
    ...erd,
    tables: erd.tables.filter((t) => t.id !== id),
    relations: erd.relations.filter((r) => r.from.table !== id && r.to.table !== id),
  })
  for (const { id } of erd.tables) assert.deepEqual(untidy(place(without(id), layout)), [], id)
})

test('a table can point to itself', () => {
  const tree: Erd = { version: 1, tables: [table('t', column('t', 'parent_id', { foreignKey: true }))], relations: [link('t', 'parent_id', 't')] }
  const placed = place(tree, { areas: [], explain: [] })
  assert.deepEqual(untidy(placed), [])
  assert.equal(new Set(placed.lines[0].points.map(String)).size, 4)
})

test('columns go primary key, foreign keys, data, timestamps', () => {
  const sorted = sortColumns([
    column('t', 'made_at', { type: 'timestamptz' }), column('t', 'b'), column('t', 'x_id', { foreignKey: true }), column('t', 'a'), column('t', 'id'),
  ])
  assert.deepEqual(sorted.map((c) => c.name), ['id', 'x_id', 'b', 'a', 'made_at'])
})

test('notes keep the whole index condition', () => {
  const ota = erd.tables.find((t) => t.id === 'ota_jobs')!
  const notes = notesFor(ota, erd.relations).map((lines) => lines.join(' '))
  assert.ok(notes.includes("unique index on device_id where status IN ('approved', 'downloading', 'installing')"))
  assert.ok(notes.includes('release_id → firmware_releases, on delete cascade'))
})

test('pathOf rounds corners and keeps the ends', () => {
  assert.equal(pathOf([[0, 0], [10, 0], [10, 20]], 2), 'M0 0L8 0Q10 0 10 2L10 20')
})
