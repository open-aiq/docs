// The token for GitHub API calls: GITHUB_TOKEN, GH_TOKEN or a signed-in `gh`,
// or '' without any. A token lifts GitHub's limit of 60 anonymous requests an
// hour.
import { execFileSync } from 'node:child_process'

export function githubToken() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  if (token) return token
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}
