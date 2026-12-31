import assert from 'node:assert/strict'
import { test } from 'node:test'
import { erdParts, readErd, schemaFile, schemaLines } from './ent.ts'
import { RefError, type Reader } from './source.ts'

const go = `package schema

// Pet is an animal.
type Pet struct {
	ent.Schema
}

func (Pet) Fields() []ent.Field {
	return []ent.Field{
		field.String("name").
			Comment("Not field.String(\\"age\\")"),
		field.Int("years").
			StorageKey("age"),
	}
}
`
const column = (name: string) => ({ id: `pets.${name}`, name, type: 'bigint', nullable: false, primaryKey: false, foreignKey: false, unique: false })
const pets = { id: 'pets', entity: 'Pet', primaryKey: ['id'], columns: [column('id'), column('name'), column('age')], indexes: [] }
const reader = (files: Record<string, string>): Reader => async (path) => {
  if (!(path in files)) throw new Error(`no ${path}`)
  return { repo: 'open-aiq/backend', ref: 'v1', path, text: files[path] }
}
const files = (erd: object) => ({ 'internal/platform/ent/schema/pet.go': go, 'docs/erd.json': JSON.stringify(erd) })

test('schemaFile follows the file names in the backend', () => {
  assert.equal(schemaFile('DeviceReading'), 'internal/platform/ent/schema/device_reading.go')
  assert.equal(schemaFile('Admin'), 'internal/platform/ent/schema/admin.go')
})

test('schemaLines finds tables, columns, storage keys and the implicit id', async () => {
  const lines = await schemaLines(reader(files({})), [pets])
  assert.deepEqual(Object.fromEntries(Object.entries(lines).map(([id, line]) => [id, line.label])), {
    pets: 'pet.go:4', 'pets.id': 'pet.go:4', 'pets.name': 'pet.go:10', 'pets.age': 'pet.go:13',
  })
  assert.equal(lines['pets.name'].url, 'https://github.com/open-aiq/backend/blob/v1/internal/platform/ent/schema/pet.go#L10')
})

test('schemaLines fails on a column the schema no longer defines', async () => {
  await assert.rejects(schemaLines(reader(files({})), [{ ...pets, columns: [column('gone')] }]), /no field `gone`/)
})

test('schemaLines hands what is missing to onMissing and keeps the rest', async () => {
  const missing: string[] = []
  const gone = { ...pets, id: 'gone', entity: 'Gone' }
  const read = reader(files({}))
  const lines = await schemaLines(
    async (path) => (path.endsWith('gone.go') ? Promise.reject(new RefError('no such file')) : read(path)),
    [gone, { ...pets, columns: [column('gone'), column('name')] }],
    (error) => missing.push(error.message),
  )
  assert.deepEqual(Object.keys(lines), ['pets', 'pets.name'])
  assert.equal(missing.length, 2)
})

test('readErd refuses a format it does not know', async () => {
  await assert.rejects(readErd(reader(files({ version: 2 }))), /format version 2/)
})

test('erdParts fails until the layout places every table', async () => {
  const read = reader(files({ version: 1, tables: [pets], relations: [] }))
  await assert.rejects(erdParts(read, { areas: [], explain: [] }), /`pets` has no place/)
  const parts = await erdParts(read, { areas: [{ id: 'a', label: 'A', tables: [{ id: 'pets', row: 1, column: 1 }] }], explain: [] })
  assert.deepEqual(parts, ['pets', 'pets.id', 'pets.name', 'pets.age'])
})
