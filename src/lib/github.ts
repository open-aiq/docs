// Reads from the GitHub REST API at build time. GITHUB_TOKEN, GH_TOKEN or a
// signed-in `gh` lifts the anonymous rate limit, as in scripts/check-refs.mjs;
// without one, a build or two uses it up and pages show fallbacks.
import { execFileSync } from 'node:child_process'

const ghToken = () => {
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

const headers: Record<string, string> = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'open-aiq-docs',
}
const token = import.meta.env.GITHUB_TOKEN || process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ghToken()
if (token) headers.Authorization = `Bearer ${token}`

// GETs an API path such as `/repos/open-aiq/docs/releases`. Returns null and
// logs a warning under `tag` if it fails, so a page can show a fallback.
export async function githubGet<T>(path: string, tag: string, what: string): Promise<T | null> {
  try {
    const response = await fetch(`https://api.github.com${path}`, { headers })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return (await response.json()) as T
  } catch (error) {
    console.warn(`[${tag}] could not load ${what}: ${error}`)
    return null
  }
}
