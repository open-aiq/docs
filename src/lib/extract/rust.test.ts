// Unit tests for the Rust extractor: `npm run test:refs` (part of
// `make verify`). Each case is a shape the firmware could reasonably take.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rustConsts, rustFnDoc, rustInteger, rustString, rustStrings, rustTable, stripComment } from './rust.ts'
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

test('keeps a const that ends in a comment', () => {
  const source = src('/// Rewakes.\npub const PMS_REWAKES: u32 = 3; // per burst')
  const [item] = rustConsts(source)
  assert.equal(item.raw, '3')
  assert.equal(rustInteger(source, item), 3)
})

test('keeps `//` inside a string', () => {
  assert.equal(stripComment('pub const U: &str = "https://a//b"; // c'), 'pub const U: &str = "https://a//b";')
  assert.equal(stripComment('pub const Q: &str = "say \\"//\\""; // c'), 'pub const Q: &str = "say \\"//\\"";')
})

test('reads a const rustfmt wrapped over several lines', () => {
  const source = src(
    [
      '/// Old keys.',
      'pub const LEGACY_KEYS: [&str; 3] = [',
      '    "wifi_ssid", // the first',
      '    "wifi_pass",',
      '    "token",',
      '];',
      '/// Next.',
      'pub const NEXT: &str = "n";',
    ].join('\n'),
  )
  const consts = rustConsts(source)
  assert.deepEqual(consts.map((c) => [c.name, c.line, c.doc]), [['LEGACY_KEYS', 2, 'Old keys.'], ['NEXT', 8, 'Next.']])
  assert.deepEqual(rustStrings(source, consts[0]), ['wifi_ssid', 'wifi_pass', 'token'])
})

test('reads a value on the line after `=`', () => {
  const source = src('/// Long.\npub const LONG: &str =\n    "a long value";')
  assert.equal(rustString(source, rustConsts(source)[0]), 'a long value')
})

test('reads pub(crate) consts and pub statics', () => {
  const names = rustConsts(src('/// A.\npub(crate) const A: u8 = 1;\n/// B.\npub static B: &str = "b";')).map((c) => c.name)
  assert.deepEqual(names, ['A', 'B'])
})

test('skips a multi-line attribute and keeps the doc', () => {
  const [item] = rustConsts(src(['/// Doc.', '#[cfg(any(', '    test,', '))]', 'pub const A: u8 = 1;'].join('\n')))
  assert.equal(item.doc, 'Doc.')
})

test('throws on a pub const it can\'t read', () => {
  assert.throws(() => rustConsts(src('pub const BROKEN = 1;')), { name: 'RefError', message: /line 1/ })
  assert.throws(() => rustConsts(src('pub const UNENDED: u8 =\n    1')), { name: 'RefError' })
})

test('ignores private consts and indented items', () => {
  assert.deepEqual(rustConsts(src('const _: () = assert!(true);\nimpl X {\n    pub const Y: u8 = 1;\n}')), [])
})

test('reads a fn doc across attributes such as #[must_use]', () => {
  const source = src(['/// `OK:SET`, after a setter.', '#[must_use]', 'pub fn ok_set() -> &str {'].join('\n'))
  assert.deepEqual(rustFnDoc(source, 'ok_set'), { doc: '`OK:SET`, after a setter.', line: 3 })
})

test('reads table rows with comments, blank lines and no last comma', () => {
  const source = src(
    ['error_codes! {', '    /// Bad.', '    Bad => "BAD", // since v1', '', '    // Storage.', '    /// Full.', '    Full => "FULL"', '}'].join('\n'),
  )
  assert.deepEqual(rustTable(source, 'error_codes').map((r) => [r.variant, r.value, r.doc]), [['Bad', 'BAD', 'Bad.'], ['Full', 'FULL', 'Full.']])
})

test('throws on a table row it can\'t read', () => {
  assert.throws(() => rustTable(src('error_codes! {\n    Bad => BAD,\n}'), 'error_codes'), { name: 'RefError', message: /line 2/ })
})

test('reads a pub static mut', () => {
  assert.deepEqual(rustConsts(src('/// C.\npub static mut COUNT: u32 = 0;')).map((c) => c.name), ['COUNT'])
})

test('skips a pub const fn', () => {
  const source = src(['pub const fn limit() -> usize {', '    4', '}', '/// A.', 'pub const A: u32 = 1;'].join('\n'))
  assert.deepEqual(rustConsts(source).map((c) => c.name), ['A'])
})

test('a quote in a char literal starts no string', () => {
  const source = src(['/// Q.', `pub const Q: char = '"'; // note`, '/// N.', 'pub const NEXT: u32 = 5;'].join('\n'))
  assert.deepEqual(rustConsts(source).map((c) => [c.name, c.raw]), [['Q', `'"'`], ['NEXT', '5']])
  assert.equal(stripComment(`pub const E: char = '\\''; // x`), `pub const E: char = '\\'';`)
  assert.equal(stripComment(`pub const S: &'static str = "a"; // x`), `pub const S: &'static str = "a";`)
})

test('throws when a misread literal swallows the next item', () => {
  const source = src(['pub const R: &str = r#"a"b"#; // x', 'pub const N: u32 = 5;'].join('\n'))
  assert.throws(() => rustConsts(source), { name: 'RefError' })
})
