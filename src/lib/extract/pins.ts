// The monitor's pins, from `src/board.rs` in open-aiq/device: each driver is
// built with its GPIOs in argument order.

import { blobUrl, RefError, where, type Reader } from './source.ts'

export type PinName = 'sda' | 'scl' | 'tx' | 'rx' | 'right' | 'left' | 'pair' | 'ledA' | 'ledB'
export type SourceLine = { number: number; text: string }

export const BOARD_FILE = 'src/board.rs'

// Comments may sit between arguments, as they do on the UART's.
const gap = String.raw`,\s*(?:\/\/[^\n]*\s*)*`
const gpio = String.raw`pins\.gpio(\d+)`
const patterns: { driver: string; re: RegExp; names: PinName[] }[] = [
  { driver: 'I2cDriver::new', re: new RegExp(String.raw`I2cDriver::new\(\s*\w+${gap}${gpio}${gap}${gpio}`), names: ['sda', 'scl'] },
  { driver: 'UartDriver::new', re: new RegExp(String.raw`UartDriver::new\(\s*\w+${gap}${gpio}${gap}${gpio}`), names: ['tx', 'rx'] },
  { driver: 'EspButtons::new', re: new RegExp(String.raw`EspButtons::new\(\s*${gpio}${gap}${gpio}${gap}${gpio}`), names: ['right', 'left', 'pair'] },
  { driver: 'led::start', re: new RegExp(String.raw`led::start\(\s*${gpio}${gap}${gpio}`), names: ['ledA', 'ledB'] },
]

export async function boardPins(read: Reader) {
  const source = await read(BOARD_FILE)
  const pins: Partial<Record<PinName, string>> = {}
  for (const { driver, re, names } of patterns) {
    const match = re.exec(source.text)
    if (!match) throw new RefError(`${where(source)}: no \`${driver}(...)\` built with ${names.length} \`pins.gpioN\``)
    names.forEach((name, i) => (pins[name] = match[i + 1]))
  }
  // The lines that hand pins to a driver, for the page's code excerpt.
  const lines: SourceLine[] = source.text
    .split('\n')
    .map((text, i) => ({ number: i + 1, text }))
    .filter((line) => /pins\.gpio\d+/.test(line.text))
  return { pins: pins as Record<PinName, string>, lines, ref: source.ref, url: blobUrl(source) }
}
