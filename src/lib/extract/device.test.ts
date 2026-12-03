// Unit tests for the firmware extractors, on small made-up files:
// `npm run test:refs` (part of `make verify`).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bleProtocol, deviceTimings } from './device.ts'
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

test('reads every integer timing, in any integer type', async () => {
  const text = '/// Climate.\npub const CLIMATE_INTERVAL_MS: u64 = 20_000;\n/// Rewakes.\npub const PMS_REWAKES: usize = 3;'
  const timings = await deviceTimings(reader({ 'src/sensors/schedule.rs': text }))
  assert.deepEqual(timings.map((t) => [t.name, t.value]), [['CLIMATE_INTERVAL_MS', '20 s'], ['PMS_REWAKES', '3']])
})

test('throws on a timing that isn\'t an integer', async () => {
  const text = '/// Climate.\npub const CLIMATE: Duration = Duration::from_secs(20);'
  await assert.rejects(deviceTimings(reader({ 'src/sensors/schedule.rs': text })), { name: 'RefError', message: /`CLIMATE` is a `Duration`/ })
})
