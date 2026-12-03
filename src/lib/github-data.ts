// Everything the site reads from GitHub at build time, fetched once and shared:
// each repository's releases (with downloads), its tags, and whether each tag
// has reached the `deploy` branch (merging into deploy is what ships a
// release).
//
// With GITHUB_TOKEN or GH_TOKEN set (CI always has one), it's one GraphQL
// request for every repository, plus one more when a page needs a file's
// contents. Without a token (GraphQL needs one) it falls back to one REST
// call per repository for releases, and nothing is known about deploy, so
// every version counts as shipped; code references then fail when strict. If
// GitHub can't be reached at all, pages show their fallbacks.
import registry from '../data/versions.json'
import { githubGet } from './github'

export type Asset = { name: string; size: number; browser_download_url: string }
export type Release = {
  tag_name: string
  html_url: string
  published_at: string
  prerelease: boolean
  draft: boolean
  assets: Asset[]
}
// merged: true or false once checked against deploy, null when unknown.
export type Tag = { name: string; merged: boolean | null }
export type RepoData = {
  releases: Release[] | null
  tags: Tag[] | null
  // Null when it wasn't checked; false when the repository has no deploy branch.
  hasDeploy: boolean | null
  // Open release PRs into deploy, by tag (from their release/<tag> branch).
  releasePrs: Map<string, string> | null
}

const DEPLOY = 'deploy'
const token = import.meta.env.GITHUB_TOKEN ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN
const repos = [...new Set(Object.values(registry.components).map((c) => c.repo))]

async function graphql<T>(query: string, what: string): Promise<T | null> {
  try {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'open-aiq-docs' },
      body: JSON.stringify({ query }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const body = (await response.json()) as { data?: T; errors?: { message: string }[] }
    // Some errors are expected and leave the rest of the data intact: a
    // repository without a deploy branch can't compare its tags with it.
    if (body.data) return body.data
    throw new Error(body.errors?.map((e) => e.message).join('; ') ?? 'no data')
  } catch (error) {
    console.warn(`[github] could not load ${what}: ${error}`)
    return null
  }
}

type GqlRepo = {
  deploy: { name: string } | null
  tags: { nodes: { name: string; compare: { status: string } | null }[] }
  releasePrs: { nodes: { headRefName: string; url: string }[] }
  releases: {
    nodes: {
      tagName: string
      url: string
      publishedAt: string | null
      isDraft: boolean
      isPrerelease: boolean
      releaseAssets: { nodes: { name: string; size: number; downloadUrl: string }[] }
    }[]
  }
}

// One request for every repository. Each tag is compared with deploy as the
// head: AHEAD or IDENTICAL means deploy contains the tag.
async function loadAll(): Promise<Map<string, RepoData>> {
  const data = new Map<string, RepoData>()
  if (token) {
    const fields = repos
      .map((repo, i) => {
        const [owner, name] = repo.split('/')
        return `r${i}: repository(owner: "${owner}", name: "${name}") {
          deploy: ref(qualifiedName: "refs/heads/${DEPLOY}") { name }
          tags: refs(refPrefix: "refs/tags/", first: 100, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) {
            nodes { name compare(headRef: "refs/heads/${DEPLOY}") { status } }
          }
          releasePrs: pullRequests(baseRefName: "${DEPLOY}", states: OPEN, first: 50) {
            nodes { headRefName url }
          }
          releases(first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
            nodes {
              tagName url publishedAt isDraft isPrerelease
              releaseAssets(first: 50) { nodes { name size downloadUrl } }
            }
          }
        }`
      })
      .join('\n')
    const result = await graphql<Record<string, GqlRepo | null>>(`{ ${fields} }`, 'releases and tags')
    if (result) {
      repos.forEach((repo, i) => {
        const r = result[`r${i}`]
        if (!r) return data.set(repo, { releases: null, tags: null, hasDeploy: null, releasePrs: null })
        const hasDeploy = !!r.deploy
        data.set(repo, {
          hasDeploy,
          releasePrs: new Map(
            r.releasePrs.nodes
              .filter((pr) => pr.headRefName.startsWith('release/'))
              .map((pr) => [pr.headRefName.slice('release/'.length), pr.url]),
          ),
          tags: r.tags.nodes.map((t) => ({
            name: t.name,
            merged: !hasDeploy || !t.compare ? null : t.compare.status === 'AHEAD' || t.compare.status === 'IDENTICAL',
          })),
          releases: r.releases.nodes.map((rel) => ({
            tag_name: rel.tagName,
            html_url: rel.url,
            published_at: rel.publishedAt ?? '',
            draft: rel.isDraft,
            prerelease: rel.isPrerelease,
            assets: rel.releaseAssets.nodes.map((a) => ({ name: a.name, size: a.size, browser_download_url: a.downloadUrl })),
          })),
        })
      })
      return data
    }
  }
  // No token, or GraphQL failed: releases only, one REST call per repository.
  await Promise.all(
    repos.map(async (repo) => {
      const releases = await githubGet<Release[]>(`/repos/${repo}/releases?per_page=100`, 'github', `${repo} releases`)
      data.set(repo, { releases, tags: null, hasDeploy: null, releasePrs: null })
    }),
  )
  return data
}

export const repoData = await loadAll()

// Published releases (drafts can't be downloaded), or null if unknown.
export const publishedReleases = (repo: string) => repoData.get(repo)?.releases?.filter((r) => !r.draft) ?? null

// False only when the tag is known not to be on deploy.
export const isShipped = (repo: string, tag: string) =>
  repoData.get(repo)?.tags?.find((t) => t.name === tag)?.merged !== false

// Tags known not to be on deploy.
export const unshippedTags = (repo: string) =>
  repoData.get(repo)?.tags?.filter((t) => t.merged === false).map((t) => t.name) ?? []

// The open release PR into deploy for a tag, if there is one.
export const releasePr = (repo: string, tag: string) => repoData.get(repo)?.releasePrs?.get(tag) ?? null

// Tags known to be on deploy.
export const shippedTags = (repo: string) =>
  repoData.get(repo)?.tags?.filter((t) => t.merged === true).map((t) => t.name) ?? []

// The newest published, non-prerelease release that has shipped. With
// `known`, a release counts only when deploy is known to contain its tag (or
// the repository has no deploy branch), and unknown deploy data throws: code
// references use this in CI, where a guess could read unshipped code.
export function latestShipped(repo: string, known = false): Release | null {
  const data = repoData.get(repo)
  if (known && (data?.tags == null || data.hasDeploy == null))
    throw new Error(`${repo}: GitHub didn't say which tags deploy contains (GraphQL needs GITHUB_TOKEN), so the shipped release is unknown`)
  const newestFirst = (publishedReleases(repo) ?? [])
    .filter((r) => !r.prerelease)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
  if (!known) return newestFirst.find((r) => isShipped(repo, r.tag_name)) ?? null
  if (data!.hasDeploy === false) return newestFirst[0] ?? null
  // Newest first: skip a release known not to be on deploy, and stop on one
  // whose tag is missing or unchecked, rather than read an older one.
  for (const release of newestFirst) {
    const merged = data!.tags!.find((t) => t.name === release.tag_name)?.merged ?? null
    if (merged === true) return release
    if (merged === null)
      throw new Error(`${repo}: can't tell whether ${release.tag_name} is on deploy (tag missing or not compared)`)
  }
  return null
}

// A file's text at a tag: one small GraphQL request, or one REST call
// without a token.
export async function fileAt(repo: string, tag: string, path: string): Promise<string | null> {
  if (token) {
    const [owner, name] = repo.split('/')
    const result = await graphql<{ repository: { object: { text: string | null } | null } | null }>(
      `{ repository(owner: "${owner}", name: "${name}") { object(expression: "${tag}:${path}") { ... on Blob { text } } } }`,
      `${path} at ${tag}`,
    )
    return result?.repository?.object?.text ?? null
  }
  const file = await githubGet<{ content: string }>(`/repos/${repo}/contents/${path}?ref=${tag}`, 'github', `${path} at ${tag}`)
  return file ? Buffer.from(file.content, 'base64').toString('utf8') : null
}
