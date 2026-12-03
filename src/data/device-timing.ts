// The monitor's sampling and upload timing. Read from open-aiq/device
// `src/sensors/schedule.rs` at the latest shipped firmware (see
// lib/code-ref.ts and lib/extract/device.ts).
import { extract } from '../lib/code-ref'
import { deviceTimings } from '../lib/extract/device.ts'

export type { Timing } from '../lib/extract/device.ts'

export const timings = await extract('firmware', deviceTimings, [])

// One timing's value for prose, such as `20 s`. '?' while it can't be read.
export const timing = (name: string) => timings.find((t) => t.name === name)?.value ?? '?'
