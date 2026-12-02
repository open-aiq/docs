// The Proto2 board's schematic, copper and 3D renders, downloaded at build time
// from the latest shipped open-aiq/hardware release (its `make export` makes them and
// `make release` attaches them). The page serves them itself, from
// /hardware-assets/, because GitHub sends release files as downloads, which
// browsers won't show as images.
//
// To preview images that aren't released yet, point HARDWARE_RENDERS at a
// board's renders folder (like ../hardware/pcb/proto2/renders); files there
// are used in place of the release's.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { latestShipped } from '../lib/github-data'

const REPO = 'open-aiq/hardware'

export type View = 'schematic' | 'copper' | 'iso' | 'top' | 'bottom'
export const VIEWS: Record<View, { ext: 'svg' | 'png'; label: string }> = {
  schematic: { ext: 'svg', label: 'Schematic' },
  iso: { ext: 'png', label: 'Angle' },
  top: { ext: 'png', label: 'Top' },
  bottom: { ext: 'png', label: 'Bottom' },
  copper: { ext: 'svg', label: 'Copper' },
}

export type BoardImage = { name: string; href: string; width: number; height: number; bytes: Uint8Array; type: string }

// A PNG's size is in its IHDR chunk; an SVG's comes from its viewBox.
function size(bytes: Uint8Array, ext: string): { width: number; height: number } {
  if (ext === 'png') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }
  const head = new TextDecoder().decode(bytes.slice(0, 4096))
  const box = /viewBox="\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(head)
  return box ? { width: Math.round(Number(box[1])), height: Math.round(Number(box[2])) } : { width: 1600, height: 1000 }
}

async function download(url: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return new Uint8Array(await response.arrayBuffer())
  } catch (error) {
    console.warn(`[board-images] could not download ${url}: ${error}`)
    return null
  }
}

async function load() {
  const release = latestShipped(REPO)
  const local = process.env.HARDWARE_RENDERS
  const images: Partial<Record<View, BoardImage>> = {}
  for (const [view, { ext }] of Object.entries(VIEWS) as [View, (typeof VIEWS)[View]][]) {
    const suffix = `-${view}.${ext}`
    let name: string | undefined
    let bytes: Uint8Array | null = null
    if (local) {
      const file = (await readdir(local)).find((f) => f.endsWith(suffix))
      if (file) {
        name = file
        bytes = new Uint8Array(await readFile(join(local, file)))
      }
    }
    if (!bytes && release) {
      const asset = release.assets.find((a) => a.name.endsWith(suffix))
      if (asset) {
        name = asset.name
        bytes = await download(asset.browser_download_url)
      }
    }
    if (name && bytes) {
      images[view] = {
        name,
        href: `/hardware-assets/${name}`,
        bytes,
        type: ext === 'svg' ? 'image/svg+xml' : 'image/png',
        ...size(bytes, ext),
      }
    }
  }
  const pdf = release?.assets.find((a) => a.name.endsWith('.pdf') && !a.name.includes('rationale'))
  return {
    images,
    hardware: release
      ? { version: release.tag_name.replace(/^v/, ''), url: release.html_url, pdf: pdf?.browser_download_url }
      : null,
  }
}

const loaded = await load()

export const boardImages = loaded.images
// The hardware release the images came from, or null if GitHub was unreachable.
export const hardware = loaded.hardware
