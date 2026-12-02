// Fails when the running Node isn't the one .nvmrc pins. CI's setup-node
// reads .nvmrc too, so local builds and CI use the same version.
import { readFileSync } from 'node:fs'

const pinned = readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8').trim()
const running = process.versions.node

if (running !== pinned) {
  console.error(`error: the docs are pinned to Node ${pinned} (.nvmrc), but this is Node ${running}.`)
  console.error("Run 'mise install' or 'nvm install' here (both read .nvmrc), or, to upgrade, change .nvmrc.")
  process.exit(1)
}
console.log(`Node ${running}, as pinned.`)
