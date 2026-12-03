// The monitor's sampling and upload timing. Read from open-aiq/device
// `src/sensors/schedule.rs` at the latest shipped firmware (see
// lib/code-ref.ts and lib/extract/device.ts).
import { extract, strict } from '../lib/code-ref'
import { deviceTimings } from '../lib/extract/device.ts'
import { RefError } from '../lib/extract/source.ts'

export type { Timing } from '../lib/extract/device.ts'

export const timings = await extract('firmware', deviceTimings, [])

// One timing's value for prose, such as `20 s`. A name schedule.rs doesn't
// have fails the build when strict; otherwise it warns and shows '?'.
export function timing(name: string): string {
  const found = timings.find((t) => t.name === name)
  if (found) return found.value
  const message = `timing('${name}'): no such const in open-aiq/device src/sensors/schedule.rs`
  if (strict) throw new RefError(message)
  console.warn(`[refs] ${message}. Showing '?'; CI fails here.`)
  return '?'
}
