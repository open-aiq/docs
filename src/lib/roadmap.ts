// Roadmap progress, built from GitHub issues labelled `phase:N` across the
// open-aiq organisation. The roadmap board (src/data/roadmap.json `board`)
// is the source of truth: its Phase field is copied to the `phase:N` labels
// every hour by open-aiq/.github (`make board:sync`).
//
// A phase's goals are its top-level issues, the ones without a parent. Their
// steps are sub-issues and count toward the goal, not separately. A goal
// counts as done when closed; an open goal counts for the share of its
// sub-issues that are closed. A phase's progress is the mean of its goals.
// If GitHub is unreachable the phases are still returned, with
// `progress: null`.
import roadmap from '../data/roadmap.json'
import { githubGet } from './github'

export type RoadmapGroup = {
  title: string
  url: string
  progress: number | null
  done: number
  total: number
}

export type RoadmapPhase = {
  id: number
  title: string
  persona: string
  // Same as `title`; kept so existing /roadmap.json readers don't break.
  who: string
  summary: string
  url: string
  status: 'complete' | 'current' | 'planned'
  progress: number | null
  groups: RoadmapGroup[]
}

export type Roadmap = {
  board: string
  updatedAt: string
  progress: number | null
  done: number
  total: number
  // Open reports nobody has looked at yet, and the board filtered on them.
  triage: number | null
  triageUrl: string
  phases: RoadmapPhase[]
}

type SearchItem = {
  number: number
  title: string
  html_url: string
  created_at: string
  state: 'open' | 'closed'
  parent_issue_url?: string | null
  sub_issues_summary?: { completed: number; total: number }
}

async function search(query: string, what: string) {
  const q = encodeURIComponent(`org:${roadmap.org} is:issue ${query}`)
  return githubGet<{ total_count: number; items: SearchItem[] }>(`/search/issues?q=${q}&per_page=100`, 'roadmap', what)
}

async function phaseGoals(label: string): Promise<SearchItem[] | null> {
  const result = await search(`label:"${label}"`, `${label} issues`)
  if (!result) return null
  return result.items
    .filter((issue) => !issue.parent_issue_url)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

function progressOf(issue: SearchItem): number {
  if (issue.state === 'closed') return 1
  const sub = issue.sub_issues_summary
  return sub && sub.total > 0 ? sub.completed / sub.total : 0
}

// Steps done and in all: the sub-issues, or the goal itself when it has none.
function stepsOf(issue: SearchItem): { done: number; total: number } {
  const sub = issue.sub_issues_summary
  if (sub && sub.total > 0) return { done: issue.state === 'closed' ? sub.total : sub.completed, total: sub.total }
  return { done: issue.state === 'closed' ? 1 : 0, total: 1 }
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0)

// The phase, and the Triage column, filtered on the board.
const boardFilter = (query: string) => `${roadmap.board}?filterQuery=${encodeURIComponent(query)}`

let cached: Promise<Roadmap> | undefined

async function build(): Promise<Roadmap> {
  const [triage, ...results] = await Promise.all([
    search('is:open label:triage', 'reports in triage'),
    ...roadmap.phases.map((phase) => phaseGoals(phase.label)),
  ])
  let currentFound = false
  const phases: RoadmapPhase[] = roadmap.phases.map((phase, index) => {
    const goals = results[index]
    const groups = (goals ?? []).map((goal) => ({
      title: goal.title,
      url: goal.html_url,
      progress: progressOf(goal),
      ...stepsOf(goal),
    }))
    const progress = goals ? mean(goals.map(progressOf)) : null
    const complete = progress !== null && goals!.length > 0 && progress >= 1
    let status: RoadmapPhase['status'] = 'planned'
    if (complete) status = 'complete'
    else if (!currentFound) {
      status = 'current'
      currentFound = true
    }
    return { id: phase.id, title: phase.title, persona: phase.persona, who: phase.title, summary: phase.summary, url: boardFilter(`label:${phase.label}`), status, progress, groups }
  })
  const reachable = results.every((goals) => goals !== null)
  const allGoals = results.flatMap((goals) => goals ?? [])
  return {
    board: roadmap.board,
    updatedAt: new Date().toISOString(),
    progress: reachable ? mean(allGoals.map(progressOf)) : null,
    done: allGoals.filter((goal) => goal.state === 'closed').length,
    total: allGoals.length,
    triage: triage ? triage.total_count : null,
    triageUrl: boardFilter('status:Triage'),
    phases,
  }
}

// One GitHub round-trip per build, shared by the page and /roadmap.json.
export function loadRoadmap(): Promise<Roadmap> {
  cached ??= build()
  return cached
}
