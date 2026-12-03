// Unit tests for the Rust extractor: `npm run test:refs` (part of
// `make verify`). Each case is a shape the firmware could reasonably take.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rustConsts, rustInteger, rustString, rustStrings, rustTable } from './rust.ts'
import type { Source } from './source.ts'

const src = (text: string): Source => ({ repo: 'open-aiq/device', ref: 'main', path: 'src/x.rs', text })

test('reads a documented const with its section and line', () => {
  const source = src(['// Setters.', '', '/// Sets the', '/// name.', 'pub const NAME: &str = "NAME";'].join('\n'))
  const [item] = rustConsts(source)
  assert.deepEqual(
    { ...item },
    { name: 'NAME', type: '&str', raw: '"NAME"', doc: 'Sets the name.', section: 'Setters.', line: 5 },
  )
  assert.equal(rustString(source, item), 'NAME')
})

test('skips a one-line attribute between the doc and the const', () => {
  const [item] = rustConsts(src(['/// Doc.', '#[allow(dead_code)]', 'pub const A: u32 = 1;'].join('\n')))
  assert.equal(item.doc, 'Doc.')
})

test('evaluates integer arithmetic', () => {
  const source = src('/// Ten minutes.\npub const T: u64 = 10 * 60_000 + 5;')
  assert.equal(rustInteger(source, rustConsts(source)[0]), 600_005)
})

test('reads a table macro', () => {
  const source = src(['error_codes! {', '    /// Bad.', '    Bad => "BAD",', '}'].join('\n'))
  assert.deepEqual(
    rustTable(source, 'error_codes').map((r) => [r.variant, r.value, r.doc, r.line]),
    [['Bad', 'BAD', 'Bad.', 3]],
  )
})

test('reads a one-line string array', () => {
  const source = src('/// Keys.\npub const K: [&str; 2] = ["a", "b"];')
  assert.deepEqual(rustStrings(source, rustConsts(source)[0]), ['a', 'b'])
})

test('reads a file saved with CRLF endings', () => {
  const [item] = rustConsts(src('// Values.\r\n/// Doc.\r\npub const A: &str = "a";\r\n'))
  assert.deepEqual([item.name, item.doc, item.section, item.line], ['A', 'Doc.', 'Values.', 3])
})
