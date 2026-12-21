/**
 * 从 Modrinth / CurseForge 实时随机抽取真实资源。
 *
 * 通过主进程已有的 `mods:search` 通道（source = 'all'：配置了 CurseForge
 * API Key 时合并两站结果，否则仅 Modrinth）按资源类型搜索，并在真实结果
 * 里随机抽取。不会在本地兜底伪造资源：搜索失败 / 无结果时直接抛错，由页面
 * 提示用户重试，且本次招募不落盘。
 */
import type { ModrinthProject } from '@shared/types'
import {
  REWARD_KIND_BY_RARITY,
  type DrawResult,
  type RecruitResource,
  type RewardKind,
  type ResourceSource
} from './data'

/** 与主进程 `mods:search` 的单页条数（limit=24）保持一致。 */
const PAGE_SIZE = 24
/** 随机翻页的最大偏移，避免过深分页拖慢接口或触发限流。 */
const MAX_RANDOM_OFFSET = 2000

export type RecruitResourceErrorCode = 'NO_RESULTS' | 'SEARCH_FAILED'

export class RecruitResourceError extends Error {
  readonly code: RecruitResourceErrorCode

  constructor(code: RecruitResourceErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'RecruitResourceError'
    this.code = code
  }
}

function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

function toResource(hit: ModrinthProject, kind: RewardKind): RecruitResource | null {
  const title = typeof hit.title === 'string' ? hit.title.trim() : ''
  const slug = typeof hit.slug === 'string' ? hit.slug.trim() : ''
  if (!title || !slug) return null
  // CurseForge 作者禁止第三方分发时，不把它当作可抽取的“可用资源”。
  if (hit.downloadable === false) return null
  const source: ResourceSource = hit.source === 'curseforge' ? 'curseforge' : 'modrinth'
  const iconUrl = httpsUrl(hit.icon_url)
  let pageUrl = httpsUrl(hit.pageUrl)
  if (!pageUrl && source === 'modrinth') {
    const section = typeof hit.project_type === 'string' && hit.project_type ? hit.project_type : kind
    pageUrl = `https://modrinth.com/${encodeURIComponent(section)}/${encodeURIComponent(slug)}`
  }
  const description = (typeof hit.description === 'string' ? hit.description.trim() : '') || title
  return {
    key: `${source}:${slug}`,
    kind,
    source,
    slug,
    name: title.slice(0, 240),
    description: description.slice(0, 600),
    iconUrl,
    pageUrl
  }
}

function dedupeResources(list: RecruitResource[]): RecruitResource[] {
  const seen = new Set<string>()
  const out: RecruitResource[] = []
  for (const item of list) {
    if (seen.has(item.key)) continue
    seen.add(item.key)
    out.push(item)
  }
  return out
}

async function searchPage(
  kind: RewardKind,
  offset: number
): Promise<{ resources: RecruitResource[]; totalHits: number }> {
  let lastError: unknown = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const result = await window.api.mods.search('', kind, undefined, undefined, undefined, offset, 'all')
      const rawHits = Array.isArray(result?.hits) ? result.hits : []
      const resources: RecruitResource[] = []
      for (const hit of rawHits) {
        const resource = toResource(hit, kind)
        if (resource) resources.push(resource)
      }
      const totalHits =
        typeof result?.totalHits === 'number' && Number.isFinite(result.totalHits)
          ? Math.max(0, result.totalHits)
          : resources.length
      return { resources, totalHits }
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError ?? 'resource search failed'))
}

/**
 * 为一次招募结果逐一抽取真实资源。
 *
 * 返回数组与 `results` 一一对应；同一次招募内优先不重复抽到同一个项目。
 * `rng` 可注入用于测试。
 */
export async function fetchRecruitResources(
  results: DrawResult[],
  rng: () => number = Math.random
): Promise<RecruitResource[]> {
  if (results.length === 0) return []
  const need = new Map<RewardKind, number>()
  for (const result of results) {
    const kind = REWARD_KIND_BY_RARITY[result.rarity]
    need.set(kind, (need.get(kind) ?? 0) + 1)
  }
  const kinds = [...need.keys()]

  let firstPages: Array<readonly [RewardKind, { resources: RecruitResource[]; totalHits: number }]>
  try {
    firstPages = await Promise.all(
      kinds.map(async (kind) => [kind, await searchPage(kind, 0)] as const)
    )
  } catch (error) {
    throw new RecruitResourceError(
      'SEARCH_FAILED',
      error instanceof Error ? error.message : String(error)
    )
  }

  const pools = new Map<RewardKind, RecruitResource[]>()
  await Promise.all(
    firstPages.map(async ([kind, first]) => {
      if (first.resources.length === 0) throw new RecruitResourceError('NO_RESULTS')
      let picked = first.resources
      if (first.totalHits > PAGE_SIZE) {
        const maxOffset = Math.min(first.totalHits - PAGE_SIZE, MAX_RANDOM_OFFSET)
        const pages = Math.max(1, Math.floor(maxOffset / PAGE_SIZE) + 1)
        const roll = Math.min(0.999999, Math.max(0, rng()))
        const offset = Math.floor(roll * pages) * PAGE_SIZE
        if (offset > 0) {
          try {
            const page = await searchPage(kind, offset)
            if (page.resources.length > 0) picked = page.resources
          } catch {
            /* 随机页失败时仍使用真实的第一页结果，不阻断本次招募 */
          }
        }
      }
      if (picked.length < (need.get(kind) ?? 1)) {
        picked = dedupeResources([...picked, ...first.resources])
      }
      pools.set(kind, dedupeResources(picked))
    })
  )

  const used = new Map<RewardKind, Set<string>>()
  const output: RecruitResource[] = []
  for (const result of results) {
    const kind = REWARD_KIND_BY_RARITY[result.rarity]
    const pool = pools.get(kind) ?? []
    if (pool.length === 0) throw new RecruitResourceError('NO_RESULTS')
    let usedSet = used.get(kind)
    if (!usedSet) {
      usedSet = new Set<string>()
      used.set(kind, usedSet)
    }
    let candidates = pool.filter((item) => !usedSet.has(item.key))
    if (candidates.length === 0) {
      usedSet.clear()
      candidates = pool
    }
    const roll = Math.min(0.999999, Math.max(0, rng()))
    const resource = candidates[Math.floor(roll * candidates.length)]
    usedSet.add(resource.key)
    output.push(resource)
  }
  return output
}
