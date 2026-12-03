// The BLE provisioning vocabulary: every line the phone sends and every line
// the monitor sends back.
//
// Hand-kept for now, copied exactly from open-aiq/device
// `src/ble/ble_wire/{command,reply,error,service}.rs`. A later change replaces
// this file with an extractor that reads those files at the latest shipped
// firmware tag, so don't add facts here that the firmware doesn't state.
//
// Text in backticks renders as code.

export type BleKind = 'Command' | 'Setter' | 'Reply' | 'Field' | 'Value' | 'Error'

export type BleLine = {
  kind: BleKind
  /** The exact text on the wire. */
  wire: string
  /** What it does, and for commands the reply sequence. */
  meaning: string
}

export const service = {
  name: 'AirMonitor-XXXX',
  service: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E',
  rx: '6E400002-B5A3-F393-E0A9-E50E24DCCA9E',
  tx: '6E400003-B5A3-F393-E0A9-E50E24DCCA9E',
  maxCommandBytes: 512,
}

export const lines: BleLine[] = [
  // Commands (src/ble/ble_wire/command.rs).
  { kind: 'Command', wire: 'PING', meaning: 'Checks the link is alive. Reply: `PONG`.' },
  { kind: 'Command', wire: 'STATUS', meaning: 'One-line WiFi summary. Reply: `WiFi: connected IP: <ip>`, or `WiFi: disconnected IP: 0.0.0.0`.' },
  { kind: 'Command', wire: 'INFO', meaning: 'Everything the app shows about the monitor. Reply: `INFO_BEGIN`, `FW:<ver>`, `MAC:<hex>`, `DEVID:<id>`, `DEVKEY_SET:0/1`, `WIFI:connected/disconnected`, `SSID:<ssid>`, `IP:<ip>`, `LAST_UPLOAD:<http>,<secs ago>` or `LAST_UPLOAD:none`, `INFO_END`.' },
  { kind: 'Command', wire: 'SCAN', meaning: 'Lists nearby WiFi networks, strongest first, at most 15. Reply: `SCAN_BEGIN`, `NET:<rssi>,<open/secured>,<ssid>` per network (the SSID may contain commas), `SCAN_END`. If the scan fails: `SCAN_BEGIN`, `ERROR:SCAN`, `SCAN_END`.' },
  { kind: 'Command', wire: 'READ', meaning: 'The latest 20 s sample, with PM from the latest burst. Reply: `READING:{json}`, or `ERROR:NO_READING`.' },
  { kind: 'Command', wire: 'LIVE:ON', meaning: 'Streams every new sample until `LIVE:OFF` or disconnect. Reply: `OK: live on`, then `READING:{json}` after every sample.' },
  { kind: 'Command', wire: 'LIVE:OFF', meaning: 'Stops the live stream. Reply: `OK: live off`.' },
  { kind: 'Command', wire: 'OTA:CHECK', meaning: 'Checks the backend for an approved update and installs it. Reply: `OK: ota check`, then `OTA:NONE` (nothing to install, or a new image is still being verified), `OTA:STARTING <ver>`, or `OTA:FAILED` (WiFi is down, or the check failed). After `OTA:STARTING`, `OTA:NONE` follows if the job was cancelled, or `OTA:FAILED` if the install failed; a good install reboots instead.' },
  { kind: 'Command', wire: 'SAVE', meaning: 'Saves the setters to storage and reconnects WiFi. Credentials are saved even when WiFi then fails. Reply: `SAVE_BEGIN`, then `WIFI_CONNECTING` and `SAVE_OK` + `IP:<ip>` or `SAVE_FAILED:WIFI`; or `SAVE_FAILED:STORAGE` with no `WIFI_CONNECTING`; then `SAVE_END`.' },
  { kind: 'Command', wire: 'LOAD', meaning: 'The saved provisioning, secrets as set/unset flags. Reply: `LOAD_BEGIN`, `SSID:`, `PASS_SET:0/1`, `LAT:`, `LON:`, `DEVID:`, `DEVKEY_SET:0/1`, `LOAD_END`.' },
  { kind: 'Command', wire: 'CLEAR', meaning: 'Factory reset: wipes the provisioning and every BLE bond. Reply: `CLEARED all stored config`, or `ERROR:STORAGE` if the wipe failed.' },

  // Setters, sent as `<KEY>:<value>`. RAM only until `SAVE`.
  { kind: 'Setter', wire: 'SSID', meaning: 'WiFi network name. Reply: `OK: SSID set to <name>`.' },
  { kind: 'Setter', wire: 'PASS', meaning: 'WiFi password. Never echoed. Reply: `OK: password set`.' },
  { kind: 'Setter', wire: 'LAT', meaning: 'Latitude in degrees. Reply: `OK: LAT set to <6dp>`, or `ERROR:INVALID_LAT`.' },
  { kind: 'Setter', wire: 'LON', meaning: 'Longitude in degrees. Reply: `OK: LON set to <6dp>`, or `ERROR:INVALID_LON`.' },
  { kind: 'Setter', wire: 'DEVID', meaning: 'The device ID from the dashboard (`dev_...`). Reply: `OK: DEVID set to <id>`.' },
  { kind: 'Setter', wire: 'DEVKEY', meaning: 'The device key from the dashboard (`sk_...`). Never echoed. Reply: `OK: device key set`.' },

  // Whole reply lines (src/ble/ble_wire/reply.rs).
  { kind: 'Reply', wire: 'PONG', meaning: 'Answers `PING`.' },
  { kind: 'Reply', wire: 'INFO_BEGIN', meaning: 'Opens the `INFO` block.' },
  { kind: 'Reply', wire: 'INFO_END', meaning: 'Closes the `INFO` block.' },
  { kind: 'Reply', wire: 'SCAN_BEGIN', meaning: 'Opens the `SCAN` block.' },
  { kind: 'Reply', wire: 'SCAN_END', meaning: 'Closes the `SCAN` block.' },
  { kind: 'Reply', wire: 'SAVE_BEGIN', meaning: 'Opens the `SAVE` block.' },
  { kind: 'Reply', wire: 'SAVE_END', meaning: 'Closes the `SAVE` block.' },
  { kind: 'Reply', wire: 'LOAD_BEGIN', meaning: 'Opens the `LOAD` block.' },
  { kind: 'Reply', wire: 'LOAD_END', meaning: 'Closes the `LOAD` block.' },
  { kind: 'Reply', wire: 'WIFI_CONNECTING', meaning: '`SAVE` stored the config and is joining WiFi.' },
  { kind: 'Reply', wire: 'SAVE_OK', meaning: '`SAVE` joined WiFi; `IP:<ip>` follows.' },
  { kind: 'Reply', wire: 'CLEARED all stored config', meaning: '`CLEAR` wiped the provisioning and the BLE bonds.' },
  { kind: 'Reply', wire: 'OK: live on', meaning: 'Answers `LIVE:ON`.' },
  { kind: 'Reply', wire: 'OK: live off', meaning: 'Answers `LIVE:OFF`.' },
  { kind: 'Reply', wire: 'OK: ota check', meaning: 'Answers `OTA:CHECK` before the check starts.' },
  { kind: 'Reply', wire: 'OK: password set', meaning: 'Answers `PASS:<secret>` without echoing it.' },
  { kind: 'Reply', wire: 'OK: device key set', meaning: 'Answers `DEVKEY:<key>` without echoing it.' },
  { kind: 'Reply', wire: 'OK: <KEY> set to <value>', meaning: 'Built by `ok_set()`: the answer to a setter.' },
  { kind: 'Reply', wire: 'OTA:NONE', meaning: 'No update to install, a new image is still being verified, or the job was cancelled.' },
  { kind: 'Reply', wire: 'OTA:FAILED', meaning: 'WiFi is down, the check failed, or the install failed.' },
  { kind: 'Reply', wire: 'OTA:STARTING', meaning: 'An update is installing. Followed by a space and its version.' },

  // Field keys, sent as `<KEY>:<value>`.
  { kind: 'Field', wire: 'FW', meaning: 'Firmware version.' },
  { kind: 'Field', wire: 'MAC', meaning: 'MAC address in hex.' },
  { kind: 'Field', wire: 'DEVID', meaning: 'Device ID.' },
  { kind: 'Field', wire: 'DEVKEY_SET', meaning: 'Whether a device key is saved: `1` or `0`.' },
  { kind: 'Field', wire: 'PASS_SET', meaning: 'Whether a WiFi password is saved: `1` or `0`.' },
  { kind: 'Field', wire: 'WIFI', meaning: '`connected` or `disconnected`.' },
  { kind: 'Field', wire: 'SSID', meaning: 'WiFi network name.' },
  { kind: 'Field', wire: 'IP', meaning: 'IP address, `0.0.0.0` when offline.' },
  { kind: 'Field', wire: 'LAT', meaning: 'Latitude, 6 decimal places.' },
  { kind: 'Field', wire: 'LON', meaning: 'Longitude, 6 decimal places.' },
  { kind: 'Field', wire: 'LAST_UPLOAD', meaning: '`<http status>,<seconds ago>` of the last upload, or `none`.' },
  { kind: 'Field', wire: 'NET', meaning: 'One scanned network: `<rssi>,<open/secured>,<ssid>`.' },
  { kind: 'Field', wire: 'READING', meaning: 'A sample as JSON, with the upload\'s field names, flattened.' },
  { kind: 'Field', wire: 'SAVE_FAILED', meaning: 'Why `SAVE` failed: `WIFI` (saved, but WiFi didn\'t connect) or `STORAGE` (nothing was saved).' },
  { kind: 'Field', wire: 'ERROR', meaning: 'A failure; the value is one of the error codes below.' },

  // Values.
  { kind: 'Value', wire: 'connected', meaning: 'WiFi is up.' },
  { kind: 'Value', wire: 'disconnected', meaning: 'WiFi is down.' },
  { kind: 'Value', wire: '0.0.0.0', meaning: 'The IP while offline.' },
  { kind: 'Value', wire: 'none', meaning: 'No upload yet.' },
  { kind: 'Value', wire: 'open', meaning: 'A network with no password.' },
  { kind: 'Value', wire: 'secured', meaning: 'A network with a password.' },
  { kind: 'Value', wire: 'WIFI', meaning: '`SAVE_FAILED:WIFI`: saved, but WiFi didn\'t connect.' },
  { kind: 'Value', wire: 'STORAGE', meaning: '`SAVE_FAILED:STORAGE`: nothing was saved.' },

  // Error codes, sent as `ERROR:<code>` (src/ble/ble_wire/error.rs).
  { kind: 'Error', wire: 'ERROR:SCAN', meaning: '`SCAN` couldn\'t list networks. Sent between `SCAN_BEGIN` and `SCAN_END`.' },
  { kind: 'Error', wire: 'ERROR:NO_READING', meaning: '`READ` came before the first sample.' },
  { kind: 'Error', wire: 'ERROR:STORAGE', meaning: '`CLEAR` couldn\'t wipe the stored config.' },
  { kind: 'Error', wire: 'ERROR:COMMAND_TOO_LONG', meaning: 'More than 512 bytes arrived without a newline. The buffer is cleared.' },
  { kind: 'Error', wire: 'ERROR:INVALID_UTF8', meaning: 'The line isn\'t valid UTF-8. Lines around it still run.' },
  { kind: 'Error', wire: 'ERROR:INVALID_LAT', meaning: '`LAT:` wasn\'t a latitude.' },
  { kind: 'Error', wire: 'ERROR:INVALID_LON', meaning: '`LON:` wasn\'t a longitude.' },
  { kind: 'Error', wire: 'ERROR:UNKNOWN_COMMAND', meaning: 'The line isn\'t a command. Its text is dropped, so a secret is never echoed.' },
]
