// Places the database diagram's tables and routes the lines between them.
//
// Tables sit on a small grid, in the cells src/data/erd-layout.json gives
// them, so the picture stays tidy and only changes when someone changes it.
// Lines run in the gutters between columns, never over a table. Sizes are
// fixed here and used by ErdDiagram.astro, so everything is known at build
// time. The rules behind the arrangement are in the oaiq-erd-layout skill.
//
// Pure, with erasable TypeScript only: Node runs this file as it is in the
// tests and in scripts/check-refs.mjs.

export type Column = {
  id: string
  name: string
  type: string
  nullable: boolean
  primaryKey: boolean
  foreignKey: boolean
  unique: boolean
  identity?: boolean
  default?: string
  enum?: string[]
  description?: string
}
export type Index = {
  name: string
  columns: string[]
  unique: boolean
  descending?: string[]
  where?: string
  method?: string
}
export type Table = {
  id: string
  entity?: string
  description?: string
  primaryKey: string[]
  columns: Column[]
  indexes: Index[]
}
export type End = { table: string; columns: string[] }
export type Relation = {
  id: string
  name: string
  from: End
  to: End
  oneToOne: boolean
  optional: boolean
  onDelete: string
  onUpdate: string
}
export type Erd = { version: number; tables: Table[]; relations: Relation[] }

export type Cell = { id: string; row: number; column: number }
export type Area = { id: string; label: string; tables: Cell[] }
export type Layout = { areas: Area[]; explain: string[] }

export type Box = { x: number; y: number; width: number; height: number }
export type Point = [x: number, y: number]
export type Card = Box & { table: Table; gapAbove: number; columns: Column[]; notes: string[][]; area: string }
export type Line = { relation: Relation; points: Point[] }
export type Placed = {
  width: number
  height: number
  areas: (Box & { id: string; label: string })[]
  cards: Card[]
  lines: Line[]
}

/** Every size in pixels. Three columns fill the page's 52rem text column. */
export const SIZE = {
  columns: 3,
  card: 235,
  gutter: 40,
  margin: 22,
  areaPadding: 14,
  areaLabel: 26,
  rowGap: 28,
  header: 34,
  row: 23,
  note: 16,
  notesPadding: 7,
  lane: 6,
  noteLength: 40,
} as const

/** The tables that the layout and the schema don't agree on. */
export function mismatches(erd: Erd, layout: Layout): string[] {
  const tables = new Set(erd.tables.map((table) => table.id))
  const parts = new Set([...tables, ...erd.tables.flatMap((table) => table.columns.map((column) => column.id))])
  const cells = layout.areas.flatMap((area) => area.tables)
  const placed = new Set(cells.map((cell) => cell.id))
  return [
    ...[...tables].filter((id) => !placed.has(id)).map((id) => `table \`${id}\` has no place in src/data/erd-layout.json`),
    ...[...placed].filter((id) => !tables.has(id)).map((id) => `src/data/erd-layout.json places \`${id}\`, which isn't a table`),
    ...layout.explain.filter((id) => !parts.has(id)).map((id) => `src/data/erd-layout.json explains \`${id}\`, which isn't in the schema`),
  ]
}

/** Primary key first, then foreign keys, data, and timestamps last. */
export function sortColumns(columns: Column[]): Column[] {
  const rank = (column: Column) => (column.primaryKey ? 0 : column.foreignKey ? 1 : column.type.startsWith('timestamp') ? 3 : 2)
  return columns
    .map((column, i) => ({ column, i }))
    .sort((a, b) => rank(a.column) - rank(b.column) || a.i - b.i)
    .map(({ column }) => column)
}

// Splits a note into lines that fit the card.
function wrap(text: string): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= SIZE.noteLength) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** The small print under a table: what happens on delete, then its indexes. */
export function notesFor(table: Table, relations: Relation[]): string[][] {
  const keys = relations
    .filter((relation) => relation.from.table === table.id)
    .map((r) => `${r.from.columns.join(', ')} → ${r.to.table}, on delete ${r.onDelete.toLowerCase()}`)
  const indexes = table.indexes.map((index) => {
    const columns = index.columns.map((name) => (index.descending?.includes(name) ? `${name} desc` : name)).join(', ')
    return `${index.unique ? 'unique index' : 'index'} on ${columns}${index.where ? ` where ${index.where}` : ''}`
  })
  return [...keys, ...indexes].map(wrap)
}

const heightOf = (columns: number, notes: string[][]) =>
  SIZE.header + columns * SIZE.row + (notes.length ? SIZE.notesPadding * 2 + notes.flat().length * SIZE.note : 0)

/** Places every table and routes every relation. Tables the layout doesn't
 *  know yet go in a "New" area at the bottom, so a backend release never
 *  blocks the site; `make refs:check REF=main` reports them. */
export function place(erd: Erd, layout: Layout): Placed {
  const known = new Map(erd.tables.map((table) => [table.id, table]))
  const areas = layout.areas
    .map((area) => ({ ...area, tables: area.tables.filter((cell) => known.has(cell.id)) }))
    .filter((area) => area.tables.length)
  const placedIds = new Set(areas.flatMap((area) => area.tables.map((cell) => cell.id)))
  const lastRow = Math.max(0, ...areas.flatMap((area) => area.tables.map((cell) => cell.row)))
  const fresh = erd.tables.filter((table) => !placedIds.has(table.id))
  if (fresh.length)
    areas.push({
      id: 'new',
      label: 'New',
      tables: fresh.map((table, i) => ({ id: table.id, row: lastRow + 1 + Math.floor(i / SIZE.columns), column: 1 + (i % SIZE.columns) })),
    })

  // Row by row, each as tall as its tallest card, with every top edge level.
  const cells = areas.flatMap((area) => area.tables.map((cell) => ({ ...cell, area: area.id })))
  const cards: Card[] = []
  let y: number = SIZE.margin - SIZE.areaPadding + SIZE.areaLabel
  for (const row of [...new Set(cells.map((cell) => cell.row))].sort((a, b) => a - b)) {
    let tallest = 0
    // A row that starts an area leaves room for its label.
    const startsArea = areas.some((area) => Math.min(...area.tables.map((cell) => cell.row)) === row)
    if (cards.length && startsArea) y += SIZE.areaLabel
    // Halfway between this row and the one above, clear of both; for the first
    // row, the strip above the areas.
    const gapAbove = cards.length ? y - (startsArea ? SIZE.areaLabel : 0) - SIZE.rowGap / 2 : 3
    for (const cell of cells.filter((c) => c.row === row)) {
      const table = known.get(cell.id)!
      const notes = notesFor(table, erd.relations)
      const height = heightOf(table.columns.length, notes)
      tallest = Math.max(tallest, height)
      cards.push({
        table,
        gapAbove,
        columns: sortColumns(table.columns),
        notes,
        area: cell.area,
        x: SIZE.margin + (cell.column - 1) * (SIZE.card + SIZE.gutter),
        y,
        width: SIZE.card,
        height,
      })
    }
    y += tallest + SIZE.rowGap
  }

  const boxes = areas.map((area) => {
    const own = cards.filter((card) => card.area === area.id)
    const left = Math.min(...own.map((card) => card.x)) - SIZE.areaPadding
    const top = Math.min(...own.map((card) => card.y)) - SIZE.areaLabel
    const right = Math.max(...own.map((card) => card.x + card.width)) + SIZE.areaPadding
    const bottom = Math.max(...own.map((card) => card.y + card.height)) + SIZE.areaPadding
    return { id: area.id, label: area.label, x: left, y: top, width: right - left, height: bottom - top }
  })

  return {
    width: SIZE.margin * 2 + SIZE.columns * SIZE.card + (SIZE.columns - 1) * SIZE.gutter,
    height: Math.max(0, ...boxes.map((box) => box.y + box.height)) + SIZE.margin - SIZE.areaPadding,
    areas: boxes,
    cards,
    lines: route(cards, erd.relations),
  }
}

const columnOf = (card: Card) => Math.round((card.x - SIZE.margin) / (SIZE.card + SIZE.gutter))
const rowCenter = (card: Card, name: string) =>
  card.y + SIZE.header + (card.columns.findIndex((column) => column.name === name) + 0.5) * SIZE.row

// A line leaves its foreign key's row sideways, runs along a gutter and ends
// at the row it points to. Gutter `n` is left of column `n`; the last one is
// the right margin. Lines to the same table from the same side share a lane,
// like a trunk. From opposite sides they don't: two rows at the same height
// would meet in the middle and look linked to each other.
function route(cards: Card[], relations: Relation[]): Line[] {
  const byId = new Map(cards.map((card) => [card.table.id, card]))
  type Plan = { relation: Relation; from: Card; to: Card; first: number; last: number }
  const plans: Plan[] = relations.map((relation) => {
    const from = byId.get(relation.from.table)!
    const to = byId.get(relation.to.table)!
    const [a, b] = [columnOf(from), columnOf(to)]
    // In one column: the outer margin on the right, the left gutter otherwise.
    if (a === b) return { relation, from, to, first: a === SIZE.columns - 1 ? a + 1 : a, last: a === SIZE.columns - 1 ? a + 1 : a }
    return a > b ? { relation, from, to, first: a, last: b + 1 } : { relation, from, to, first: a + 1, last: b }
  })

  // Each gutter's lanes. Those for lines from the left start on the left.
  const fromLeft = (plan: Plan) => columnOf(plan.from) < plan.first
  const laneOf = (plan: Plan) => `${fromLeft(plan) ? 'left' : 'right'} ${plan.to.table.id}`
  const lanes = new Map<number, string[]>()
  for (const plan of [...plans].sort((a, b) => Number(fromLeft(b)) - Number(fromLeft(a))))
    for (const gutter of new Set([plan.first, plan.last])) {
      const list = lanes.get(gutter) ?? []
      if (!list.includes(laneOf(plan))) lanes.set(gutter, [...list, laneOf(plan)])
    }

  const draw = (): Line[] =>
    plans.map((plan) => {
      const { relation, from, to, first, last } = plan
      const laneX = (gutter: number) => {
        const list = lanes.get(gutter)!
        const center =
          gutter === 0
            ? SIZE.margin - SIZE.areaPadding / 2 - 1
            : gutter === SIZE.columns
              ? SIZE.margin + gutter * (SIZE.card + SIZE.gutter) - SIZE.gutter + SIZE.areaPadding / 2 + 1
              : SIZE.margin + gutter * (SIZE.card + SIZE.gutter) - SIZE.gutter / 2
        return center + (list.indexOf(laneOf(plan)) - (list.length - 1) / 2) * SIZE.lane
      }
      const side = (card: Card, gutter: number) => (gutter <= columnOf(card) ? card.x : card.x + card.width)
      const start: Point = [side(from, first), rowCenter(from, relation.from.columns[0])]
      const end: Point = [side(to, last), rowCenter(to, relation.to.columns[0])]
      const [x1, x2] = [laneX(first), laneX(last)]
      if (first === last) return { relation, points: [start, [x1, start[1]], [x1, end[1]], end] }
      // Not neighbors: cross over in the gap above the line's own row.
      const gap = from.gapAbove
      return { relation, points: [start, [x1, start[1]], [x1, gap], [x2, gap], [x2, end[1]], end] }
    })

  // Try each lane order in turn and keep the one with the fewest crossings.
  for (const [gutter, list] of [...lanes].sort(([a], [b]) => a - b)) {
    if (list.length < 2 || list.length > 5) continue
    let best = { count: Infinity, order: list }
    for (const order of permutations(list)) {
      lanes.set(gutter, order)
      const count = crossings(draw())
      if (count < best.count) best = { count, order }
    }
    lanes.set(gutter, best.order)
  }
  return draw()
}

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items]
  return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]))
}

const segments = (line: Line) => line.points.slice(1).map((point, i): [Point, Point] => [line.points[i], point])

/** How often two lines to different tables cross or run on top of each other. */
export function crossings(lines: Line[]): number {
  let count = 0
  for (const [i, a] of lines.entries())
    for (const b of lines.slice(i + 1)) {
      if (a.relation.to.table === b.relation.to.table) continue
      for (const [p, q] of segments(a))
        for (const [r, s] of segments(b)) {
          const apart = (axis: 0 | 1) =>
            Math.max(p[axis], q[axis]) < Math.min(r[axis], s[axis]) || Math.max(r[axis], s[axis]) < Math.min(p[axis], q[axis])
          if (!apart(0) && !apart(1)) count++
        }
    }
  return count
}

/** Everything that would make the picture untidy: overlapping cards or areas,
 *  a card outside its area's column grid, or a line that runs over a card. */
export function untidy({ cards, areas, lines, width, height }: Placed): string[] {
  const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  const problems: string[] = []
  for (const [i, a] of cards.entries()) {
    if (a.x < 0 || a.y < 0 || a.x + a.width > width || a.y + a.height > height) problems.push(`${a.table.id} is outside the diagram`)
    for (const b of cards.slice(i + 1)) if (overlaps(a, b)) problems.push(`${a.table.id} overlaps ${b.table.id}`)
    for (const area of areas) if (area.id !== a.area && overlaps(a, area)) problems.push(`${a.table.id} is inside the ${area.label} area`)
  }
  for (const [i, a] of areas.entries())
    for (const b of areas.slice(i + 1)) if (overlaps(a, b)) problems.push(`the ${a.label} and ${b.label} areas overlap`)
  for (const line of lines)
    for (const [p, q] of segments(line)) {
      const box = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), width: Math.abs(p[0] - q[0]), height: Math.abs(p[1] - q[1]) }
      for (const card of cards) {
        // Ending at a card's edge is fine; being inside it isn't.
        const inside = box.x < card.x + card.width && box.x + box.width > card.x && box.y < card.y + card.height && box.y + box.height > card.y
        if (inside) problems.push(`${line.relation.id} runs over ${card.table.id}`)
      }
    }
  return problems
}

/** What would make this schema's diagram incomplete or untidy. Tables that the
 *  layout places but the schema lacks are fine here: the layout may be a
 *  release ahead. */
export function problemsWith(erd: Erd, layout: Layout): string[] {
  const placed = place(erd, layout)
  const count = crossings(placed.lines)
  return [
    ...mismatches(erd, layout).filter((problem) => problem.startsWith('table ')),
    ...untidy(placed),
    ...(count ? [`lines cross or overlap ${count} time(s)`] : []),
  ]
}

/** An SVG path along the points, with rounded corners. */
export function pathOf(points: Point[], radius = 6): string {
  let path = `M${points[0].join(' ')}`
  for (let i = 1; i < points.length - 1; i++) {
    const [before, corner, after] = [points[i - 1], points[i], points[i + 1]]
    const toward = (other: Point): Point => {
      const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1
      const step = Math.min(radius, length / 2)
      return [corner[0] + ((other[0] - corner[0]) / length) * step, corner[1] + ((other[1] - corner[1]) / length) * step]
    }
    path += `L${toward(before).join(' ')}Q${corner.join(' ')} ${toward(after).join(' ')}`
  }
  return `${path}L${points.at(-1)!.join(' ')}`
}
