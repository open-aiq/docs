// Reads from the GitHub REST API at build time. GITHUB_TOKEN, when set, lifts
// the anonymous rate limit; without it the requests still work, just limited.
const headers: Record<string, string> = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'open-aiq-docs',
}
const token = import.meta.env.GITHUB_TOKEN ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN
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
