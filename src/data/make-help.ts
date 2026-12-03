// Every repository's make targets, as `make help` lists them: read from each
// Makefile and the files it includes, at each repository's latest shipped
// release (the docs' own from this checkout). See lib/code-ref.ts and
// lib/extract/make.ts.
import { extract, type Component } from '../lib/code-ref'
import { makeHelp as read, type MakeTarget } from '../lib/extract/make.ts'

export type { MakeTarget } from '../lib/extract/make.ts'

// Page key -> component in src/data/versions.json.
const repos: Record<string, Component> = {
  backend: 'backend',
  frontend: 'frontend',
  app: 'app',
  device: 'firmware',
  hardware: 'hardware',
  docs: 'docs',
}

export const makeHelp: Record<string, MakeTarget[]> = Object.fromEntries(
  await Promise.all(Object.entries(repos).map(async ([key, component]) => [key, await extract(component, read, [])])),
)
