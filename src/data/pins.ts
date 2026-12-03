// The monitor's pins, read at build time from `src/board.rs` in open-aiq/device
// at its latest shipped release (see lib/code-ref.ts and lib/extract/pins.ts),
// so the wiring diagram and pin table match the firmware you'd flash. In CI
// (or with STRICT_REFS=1) the build fails if board.rs can't be read or no
// longer looks the way the extractor expects, GitHub being down included.
// Otherwise it warns and carries on with SNAPSHOT, and the page says the pins
// are a snapshot.
import { extract } from '../lib/code-ref'
import { boardPins, type PinName, type SourceLine } from '../lib/extract/pins.ts'

export type { PinName, SourceLine } from '../lib/extract/pins.ts'

// The values as of device v0.4.12.
const SNAPSHOT: Record<PinName, string> = {
  sda: '5', scl: '4', tx: '18', rx: '17', right: '15', left: '6', pair: '7', ledA: '48', ledB: '38',
}

const loaded = await extract('firmware', boardPins, null)

export const pins = loaded?.pins ?? SNAPSHOT
// Lines of board.rs that name a GPIO, with their line numbers.
export const sourceLines: SourceLine[] = loaded?.lines ?? []
// The device release the pins came from, or null for the snapshot.
export const device: { version: string; tag: string; url: string } | null = loaded
  ? { version: loaded.ref.replace(/^v/, ''), tag: loaded.ref, url: loaded.url }
  : null
