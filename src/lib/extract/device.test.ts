// Unit tests for the firmware extractors, on small made-up files:
// `npm run test:refs` (part of `make verify`).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bleProtocol } from './device.ts'
import type { Reader } from './source.ts'

const BLE_FILES: Record<string, string> = {
  'src/ble/ble_wire/command.rs': ['/// Checks the link.', 'pub const PING: &str = "PING";', '// Setters, sent as `<KEY>:<value>`.', '/// Sets the SSID.', 'pub const SSID: &str = "SSID";'].join('\n'),
  'src/ble/ble_wire/reply.rs': [
    '// Whole lines.',
    '/// Answers PING.',
    'pub const PONG: &str = "PONG";',
    '// Field keys, sent as `<KEY>:<value>`.',
    '/// Firmware version.',
    'pub const FW: &str = "FW";',
    '// Values.',
    '/// Nothing.',
    'pub const NONE: &str = "none";',
    '/// `OK:<KEY>`, after a setter.',
    'pub fn ok_set(key: &str) -> String {',
  ].join('\n'),
  'src/ble/ble_wire/error.rs': ['error_codes! {', '    /// Unknown command.', '    Unknown => "UNKNOWN",', '}'].join('\n'),
  'src/ble/ble_wire/service.rs': [
    '//! The service; it advertises as `AirIQ-XXXX`.',
    'pub const NUS_SERVICE_UUID: &str = "S";',
    'pub const NUS_RX_UUID: &str = "R";',
    'pub const NUS_TX_UUID: &str = "T";',
  ].join('\n'),
  'src/ble/mod.rs': 'pub const RX_BUFFER_LIMIT: usize = 256;',
}

const reader =
  (files: Record<string, string>): Reader =>
  async (path) => {
    if (!(path in files)) throw new Error(`no ${path}`)
    return { repo: 'open-aiq/device', ref: 'main', path, text: files[path] }
  }

test('files BLE lines by their section comments', async () => {
  const { service, lines } = await bleProtocol(reader(BLE_FILES))
  assert.deepEqual(
    lines.map((l) => [l.kind, l.wire]),
    [['Command', 'PING'], ['Setter', 'SSID'], ['Reply', 'PONG'], ['Reply', 'OK:<KEY>'], ['Field', 'FW'], ['Value', 'none'], ['Error', 'ERROR:UNKNOWN']],
  )
  assert.equal(service.name, 'AirIQ-XXXX')
  assert.equal(service.maxCommandBytes, 256)
})

test('throws when a command sits under an unknown section comment', async () => {
  const command = BLE_FILES['src/ble/ble_wire/command.rs'] + '\n// Location.\n/// Sets the latitude.\npub const LAT: &str = "LAT";'
  await assert.rejects(bleProtocol(reader({ ...BLE_FILES, 'src/ble/ble_wire/command.rs': command })), {
    name: 'RefError',
    message: /`LAT` is under `\/\/ Location\.`/,
  })
})
