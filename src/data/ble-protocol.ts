// The BLE provisioning vocabulary: every line the phone sends and every line
// the monitor sends back. Read from open-aiq/device
// `src/ble/ble_wire/{command,reply,error,service}.rs` and `src/ble/mod.rs` at
// the latest shipped firmware (see lib/code-ref.ts and lib/extract/device.ts).
// Text in backticks renders as code.
import { extract } from '../lib/code-ref'
import { bleProtocol, type BleService } from '../lib/extract/device.ts'

export type { BleKind, BleLine } from '../lib/extract/device.ts'

const empty: BleService = { name: '', service: '', rx: '', tx: '', maxCommandBytes: 0, url: '' }
const loaded = await extract('firmware', bleProtocol, { service: empty, lines: [] })

export const service = loaded.service
export const lines = loaded.lines
