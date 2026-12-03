// How the site reads code: every extractor in src/lib/extract/ gets a reader
// for one component's repository at its latest shipped release (see
// lib/github-data.ts), or at CODE_REF when that's set (`CODE_REF=main` previews
// what the next release will show). The docs' own files are read from disk.
//
// A broken reference (a renamed file or symbol, or code in a shape an
// extractor no longer understands) fails the build in CI and under
// STRICT_REFS=1. Locally it warns, and the page shows the fallback (usually
// nothing), so you can still work offline.
import { readFile } from 'node:fs/promises'
import registry from '../data/versions.json'
import { fileAt, latestShipped } from './github-data'
import { blobUrl, lineOf, RefError, type Reader, type Source } from './extract/source.ts'

export type Component = keyof typeof registry.components | 'docs'

const env = (name: string): string | undefined => import.meta.env[name] ?? process.env[name]
const override = env('CODE_REF')
export const strict = !!env('CI') || env('STRICT_REFS') === '1'

// The repository and ref a component is read at.
export function refFor(component: Component): { repo: string; ref: string } {
  if (component === 'docs') return { repo: 'open-aiq/docs', ref: 'main' }
  const repo = registry.components[component]?.repo
  if (!repo) throw new RefError(`no component \`${component}\` in src/data/versions.json`)
  if (override) return { repo, ref: override }
  let release
  try {
    release = latestShipped(repo, strict)
  } catch (error) {
    throw new RefError(error instanceof Error ? error.message : String(error))
  }
  if (!release) throw new RefError(`${repo} has no shipped release, or GitHub couldn't be reached`)
  return { repo, ref: release.tag_name }
}

const cache = new Map<string, Promise<Source>>()

async function load(component: Component, path: string): Promise<Source> {
  const { repo, ref } = refFor(component)
  const text = component === 'docs' ? await readFile(path, 'utf8').catch(() => null) : await fileAt(repo, ref, path)
  if (text === null) throw new RefError(`${repo} ${path} at ${ref}: no such file, or GitHub couldn't be reached`)
  return { repo, ref, path, text }
}

export const readerFor =
  (component: Component): Reader =>
  (path) => {
    const key = `${component}:${path}`
    if (!cache.has(key)) cache.set(key, load(component, path))
    return cache.get(key)!
  }

// Runs an extractor. A failure throws when strict; otherwise it warns and
// returns the fallback.
export async function extract<T>(component: Component, run: (read: Reader) => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run(readerFor(component))
  } catch (error) {
    if (strict) throw error
    console.warn(`[refs] ${error instanceof Error ? error.message : error}. Showing a fallback; CI fails here.`)
    return fallback
  }
}

export type CodeRef = { url: string; label: string; line?: number }

// A link to a file, or to the line defining `symbol` in it, at the component's
// ref. Null (and a warning) when it can't be resolved outside strict mode.
export const codeRef = (component: Component, path: string, symbol?: string) =>
  extract<CodeRef | null>(
    component,
    async (read) => {
      const source = await read(path)
      if (!symbol) return { url: blobUrl(source), label: path }
      const line = lineOf(source, symbol)
      return { url: blobUrl(source, line), label: `${path}:${line}`, line }
    },
    null,
  )
