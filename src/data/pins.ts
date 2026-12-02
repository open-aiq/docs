// The monitor's pins, read at build time from `src/board.rs` in open-aiq/device
// at its latest shipped release (merged into deploy; see lib/github-data.ts),
// so the wiring diagram and pin table always match the firmware you'd flash. If GitHub can't be reached, or board.rs no longer
// looks the way the patterns below expect, the build carries on with
// SNAPSHOT and warns, and the page says the pins are a snapshot.
import { fileAt, latestShipped } from '../lib/github-data'

export type PinName = 'sda' | 'scl' | 'tx' | 'rx' | 'right' | 'left' | 'pair' | 'ledA' | 'ledB'

const REPO = 'open-aiq/device'
const FILE = 'src/board.rs'

// The values as of device v0.4.12.
const SNAPSHOT: Record<PinName, string> = {
  sda: '5', scl: '4', tx: '18', rx: '17', right: '15', left: '6', pair: '7', ledA: '48', ledB: '38',
}

// Each pattern names the GPIOs one driver is built with, in argument order.
// Comments may sit between arguments, as they do on the UART's.
const gap = String.raw`,\s*(?:\/\/[^\n]*\s*)*`
const gpio = String.raw`pins\.gpio(\d+)`
const patterns: { re: RegExp; names: PinName[] }[] = [
  { re: new RegExp(String.raw`I2cDriver::new\(\s*\w+${gap}${gpio}${gap}${gpio}`), names: ['sda', 'scl'] },
  { re: new RegExp(String.raw`UartDriver::new\(\s*\w+${gap}${gpio}${gap}${gpio}`), names: ['tx', 'rx'] },
  { re: new RegExp(String.raw`EspButtons::new\(\s*${gpio}${gap}${gpio}${gap}${gpio}`), names: ['right', 'left', 'pair'] },
  { re: new RegExp(String.raw`led::start\(\s*${gpio}${gap}${gpio}`), names: ['ledA', 'ledB'] },
]

export type SourceLine = { number: number; text: string }

function parse(source: string): Record<PinName, string> | null {
  const pins: Partial<Record<PinName, string>> = {}
  for (const { re, names } of patterns) {
    const match = re.exec(source)
    if (!match) return null
    names.forEach((name, i) => (pins[name] = match[i + 1]))
  }
  return pins as Record<PinName, string>
}

async function load() {
  const release = latestShipped(REPO)
  if (release) {
    const tag = release.tag_name
    const source = await fileAt(REPO, tag, FILE)
    if (source) {
      const pins = parse(source)
      if (pins) {
        // The lines that hand pins to a driver, for the page's code excerpt.
        const lines = source
          .split('\n')
          .map((text, i) => ({ number: i + 1, text }))
          .filter((l) => /pins\.gpio\d+/.test(l.text))
        return {
          pins,
          lines,
          device: { version: tag.replace(/^v/, ''), tag, url: `https://github.com/${REPO}/blob/${tag}/${FILE}` },
        }
      }
      console.warn(`[pins] ${FILE} at ${tag} no longer matches the expected drivers; using the snapshot`)
    }
  }
  return { pins: SNAPSHOT, lines: [] as SourceLine[], device: null }
}

const loaded = await load()

export const pins = loaded.pins
// Lines of board.rs that name a GPIO, with their line numbers.
export const sourceLines: SourceLine[] = loaded.lines
// The device release the pins came from, or null for the snapshot.
export const device: { version: string; tag: string; url: string } | null = loaded.device
