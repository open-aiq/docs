// Facts the docs read from the firmware (open-aiq/device): the BLE
// vocabulary, the NVS layout and the sampling timings. Each one throws a
// RefError naming the file and the missing piece when the code no longer has
// the shape these expect.

import { documented, rustConst, rustConsts, rustFnDoc, rustInteger, rustString, rustStrings, rustTable, unlink } from './rust.ts'
import { blobUrl, RefError, where, type Reader } from './source.ts'

export type BleKind = 'Command' | 'Setter' | 'Reply' | 'Field' | 'Value' | 'Error'

export type BleLine = {
  kind: BleKind
  /** The exact text on the wire. */
  wire: string
  /** What it does, and for commands the reply sequence. */
  meaning: string
  /** Where it's defined. */
  url: string
}

export type BleService = {
  name: string
  service: string
  rx: string
  tx: string
  maxCommandBytes: number
  url: string
}

const BLE_DIR = 'src/ble/ble_wire'

// Section comments in command.rs and reply.rs, and the kind each one holds.
const COMMAND_SECTIONS: [string, BleKind][] = [['Setters', 'Setter']]
const REPLY_SECTIONS: [string, BleKind][] = [
  ['Whole lines', 'Reply'],
  ['Field keys', 'Field'],
  ['Values', 'Value'],
]
// Reply helpers worth a row: their doc starts with the line they build.
const REPLY_HELPERS = ['ok_set']

// The kind a section comment holds. Items above every section comment get
// `beforeSections`; an unknown section gets null, so a new comment can't
// quietly file setters as commands.
function kindOf(section: string | null, sections: [string, BleKind][], beforeSections: BleKind | null): BleKind | null {
  if (section === null) return beforeSections
  return sections.find(([prefix]) => section.startsWith(prefix))?.[1] ?? null
}

export async function bleProtocol(read: Reader): Promise<{ service: BleService; lines: BleLine[] }> {
  const [commandRs, replyRs, errorRs, serviceRs, bleRs] = await Promise.all(
    ['command.rs', 'reply.rs', 'error.rs', 'service.rs'].map((file) => read(`${BLE_DIR}/${file}`)).concat(read('src/ble/mod.rs')),
  )
  const lines: BleLine[] = []

  // Commands, then setters after the `// Setters ...` comment.
  const commands = rustConsts(commandRs)
  for (const [prefix] of COMMAND_SECTIONS)
    if (!commands.some((c) => c.section?.startsWith(prefix))) throw new RefError(`${where(commandRs)}: no \`// ${prefix} ...\` section comment`)
  for (const item of commands) {
    const kind = kindOf(item.section, COMMAND_SECTIONS, 'Command')
    if (!kind) throw new RefError(`${where(commandRs)}: \`${item.name}\` is under \`// ${item.section}\`, which isn't a known section comment`)
    lines.push({ kind, wire: rustString(commandRs, item), meaning: unlink(documented(commandRs, item)), url: blobUrl(commandRs, item.line) })
  }

  // Whole lines, field keys and values, by their section comments.
  const replies = rustConsts(replyRs)
  for (const [prefix] of REPLY_SECTIONS)
    if (!replies.some((c) => c.section?.startsWith(prefix))) throw new RefError(`${where(replyRs)}: no \`// ${prefix}...\` section comment`)
  // `ErrorCode` is the Rust type; on the page it's the Error rows.
  const errors = (name: string) => (name === 'ErrorCode' ? 'error code (an `Error` row below)' : null)
  for (const item of replies) {
    const kind = kindOf(item.section, REPLY_SECTIONS, null)
    if (!kind) throw new RefError(`${where(replyRs)}: \`${item.name}\` isn't under a known section comment`)
    lines.push({ kind, wire: rustString(replyRs, item), meaning: unlink(documented(replyRs, item), errors), url: blobUrl(replyRs, item.line) })
  }
  // Helper-built lines go after the whole lines.
  const lastReply = lines.findLastIndex((line) => line.kind === 'Reply')
  const helpers = REPLY_HELPERS.map((name) => {
    const { doc, line } = rustFnDoc(replyRs, name)
    const match = /^`([^`]+)`,?\s*(.*)$/.exec(doc)
    if (!match) throw new RefError(`${where(replyRs)}: the doc of \`${name}\` doesn't start with the line it builds in backticks`)
    return { kind: 'Reply' as const, wire: match[1], meaning: `Built by \`${name}()\`: ${unlink(match[2])}`, url: blobUrl(replyRs, line) }
  })
  lines.splice(lastReply + 1, 0, ...helpers)

  // Error codes, each sent as `ERROR:<code>`.
  for (const row of rustTable(errorRs, 'error_codes'))
    lines.push({ kind: 'Error', wire: `ERROR:${row.value}`, meaning: unlink(documented(errorRs, row)), url: blobUrl(errorRs, row.line) })

  // The GATT service and the advertised name.
  const serviceConsts = rustConsts(serviceRs)
  const uuid = (name: string) => rustString(serviceRs, rustConst(serviceRs, serviceConsts, name))
  const name = /advertises as `([^`]+)`/.exec(serviceRs.text)?.[1]
  if (!name) throw new RefError(`${where(serviceRs)}: the module doc no longer says "advertises as \`<name>\`"`)
  const limit = rustConst(bleRs, rustConsts(bleRs), 'RX_BUFFER_LIMIT')

  return {
    service: {
      name,
      service: uuid('NUS_SERVICE_UUID'),
      rx: uuid('NUS_RX_UUID'),
      tx: uuid('NUS_TX_UUID'),
      maxCommandBytes: rustInteger(bleRs, limit),
      url: blobUrl(serviceRs),
    },
    lines,
  }
}

export type NvsEntry = {
  namespace: string
  /** Empty for the row that describes the namespace itself. */
  keys: string[]
  holds: string
  url: string
}

const NVS_FILE = 'src/storage/keys.rs'

// One row per namespace (`*_NAMESPACE`), then one per key or key list, in
// file order. A key's namespace is the first namespace its doc links to.
export async function nvsLayout(read: Reader): Promise<NvsEntry[]> {
  const source = await read(NVS_FILE)
  const consts = rustConsts(source)
  const namespaces = new Map(consts.filter((c) => c.name.endsWith('_NAMESPACE')).map((c) => [c.name, rustString(source, c)]))
  if (!namespaces.size) throw new RefError(`${where(source)}: no \`pub const *_NAMESPACE\``)
  const resolve = (name: string) => (namespaces.has(name) ? `\`${namespaces.get(name)}\`` : null)
  return consts.map((item) => {
    const holds = unlink(documented(source, item), resolve)
    const url = blobUrl(source, item.line)
    if (namespaces.has(item.name)) return { namespace: namespaces.get(item.name)!, keys: [], holds, url }
    const owner = /\[`(\w+_NAMESPACE)`\]/.exec(item.doc)?.[1]
    if (!owner || !namespaces.has(owner)) throw new RefError(`${where(source)}: the doc of \`${item.name}\` doesn't link its namespace as [\`<NAME>_NAMESPACE\`]`)
    const keys = item.raw.startsWith('[') ? rustStrings(source, item) : [rustString(source, item)]
    return { namespace: namespaces.get(owner)!, keys, holds, url }
  })
}

export type Timing = { name: string; value: string; meaning: string; url: string }

export const SCHEDULE_FILE = 'src/sensors/schedule.rs'

// `20_000` ms reads as `20 s`, `600_000` as `10 min`. Counts stay as they are.
function formatTiming(name: string, value: number): string {
  if (!name.endsWith('_MS')) return String(value)
  if (value % 60_000 === 0) return `${value / 60_000} min`
  if (value % 1_000 === 0) return `${value / 1_000} s`
  return `${value} ms`
}

// Every const in schedule.rs, in file order. Each must be a plain integer:
// one in another type (a `Duration`, say) throws rather than dropping out of
// the table.
export async function deviceTimings(read: Reader): Promise<Timing[]> {
  const source = await read(SCHEDULE_FILE)
  const timings = rustConsts(source).map((c) => {
    if (!/^[ui](8|16|32|64|128|size)$/.test(c.type))
      throw new RefError(`${where(source)}: \`${c.name}\` is a \`${c.type}\`; the docs read only integer timings here`)
    return {
      name: c.name,
      value: formatTiming(c.name, rustInteger(source, c)),
      meaning: unlink(documented(source, c)),
      url: blobUrl(source, c.line),
    }
  })
  if (!timings.length) throw new RefError(`${where(source)}: no integer \`pub const\``)
  return timings
}
