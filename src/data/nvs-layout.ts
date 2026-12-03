// Where the monitor keeps its settings in flash (NVS). Read from
// open-aiq/device `src/storage/keys.rs` at the latest shipped firmware (see
// lib/code-ref.ts and lib/extract/device.ts).
import { extract } from '../lib/code-ref'
import { nvsLayout as read } from '../lib/extract/device.ts'

export type { NvsEntry } from '../lib/extract/device.ts'

export const nvsLayout = await extract('firmware', read, [])
