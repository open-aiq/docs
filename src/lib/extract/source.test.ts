// Unit tests for lineOf, which <CodeRef symbol=…> links use:
// `npm run test:refs` (part of `make verify`).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lineOf, type Source } from './source.ts'

const src = (...lines: string[]): Source => ({ repo: 'open-aiq/x', ref: 'main', path: 'f', text: lines.join('\n') })

test('finds top-level definitions in Rust, Go, Dart and JavaScript', () => {
  assert.equal(lineOf(src('// RX_BUFFER_LIMIT', 'pub const RX_BUFFER_LIMIT: usize = 256;'), 'RX_BUFFER_LIMIT'), 2)
  assert.equal(lineOf(src('pub(crate) fn start() {}'), 'start'), 1)
  assert.equal(lineOf(src('func RegisterAPI(r *gin.Engine) {'), 'RegisterAPI'), 1)
  assert.equal(lineOf(src('export async function load() {}'), 'load'), 1)
  assert.equal(lineOf(src('class ReadingKey {'), 'ReadingKey'), 1)
})

test('finds members, Go methods and Dart typed statics', () => {
  assert.equal(lineOf(src('impl X {', '    pub fn new() -> Self {'), 'new'), 2)
  assert.equal(lineOf(src('func (s *Server) Routes() {'), 'Routes'), 1)
  assert.equal(lineOf(src('class E {', '  static const String readings = "/readings";'), 'readings'), 2)
})

test('ignores a local let or var left after a rename', () => {
  assert.throws(() => lineOf(src('fn main() {', '    let LIMIT = 3;', '}'), 'LIMIT'), { name: 'RefError' })
  assert.throws(() => lineOf(src('function f() {', '  var limit = 3', '}'), 'limit'), { name: 'RefError' })
})

test('doesn\'t take a type or a value for the name', () => {
  assert.throws(() => lineOf(src('pub const A: Limit = 3;'), 'Limit'), { name: 'RefError' })
  assert.throws(() => lineOf(src('const a = b'), 'b'), { name: 'RefError' })
})

test('finds make targets, with or without an escaped colon', () => {
  assert.equal(lineOf(src('.PHONY: build', 'build:'), 'build'), 2)
  assert.equal(lineOf(src('refs\\:check:'), 'refs:check'), 1)
})

test('ignores a JavaScript local const but finds a Rust associated const', () => {
  assert.throws(() => lineOf(src('function f() {', '  const foo = 3', '}'), 'foo'), { name: 'RefError' })
  assert.equal(lineOf(src('impl X {', '    pub const LIMIT: u32 = 3;', '}'), 'LIMIT'), 2)
})
