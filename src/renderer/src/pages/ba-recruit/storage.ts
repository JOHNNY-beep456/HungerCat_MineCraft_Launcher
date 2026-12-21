/**
 * BA 招募彩蛋的本地持久化。
 *
 * 数据只保存在当前 WebView 的 localStorage 中（键 `hcmcl.baRecruit.v1`），
 * 不写入游戏目录，也不通过 IPC 传到后端。每条招募记录包含学生 + 当次从
 * Modrinth / CurseForge 真实抽到的资源快照；读取时对 JSON 做完整白名单校验。
 */
import {
  REWARD_KIND_BY_RARITY,
  STUDENT_BY_ID,
  type DrawResult,
  type Rarity,
  type RecruitResource,
  type ResourceSource,
  type RewardKind
} from './data'

export const RECRUIT_STORAGE_KEY = 'hcmcl.baRecruit.v1'
const MAX_SIGNATURE_LENGTH = 1_500_000
const MAX_COUNT = 999_999
const MAX_RESOURCES_PER_STUDENT = 100
/** 历史招募最多保留的最新条数。 */
export const MAX_HISTORY_ENTRIES = 30
/** 历史招募整份状态的字符预算，防止多张签名 data URL 撑爆 localStorage。 */
const MAX_HISTORY_STATE_CHARS = 3_000_000

export interface StudentCollectionEntry {
  /** 累计抽到该学生的次数。 */
  count: number
  firstAt: number
  lastAt: number
  /** 与这名学生一起获得的真实资源（按最近获得排序，同 key 去重，最多 100 条）。 */
  resources: RecruitResource[]
}

export interface StoredDraw {
  studentId: string
  rarity: Rarity
  resource: RecruitResource
}

/** 一次已完成的招募（单发或十连）的完整快照，用于「历史招募」回顾。 */
export interface RecruitHistoryEntry {
  /** 稳定的唯一 id（时间戳 + 随机后缀）。 */
  id: string
  /** 本次招募完成时间（毫秒时间戳）。 */
  at: number
  /** 当次是单发还是十连。 */
  count: 1 | 10
  /** 当次签署的顾问签名（data URL）；无有效签名时为 null。 */
  signature: string | null
  /** 当次学生与真实资源快照（1 或 10 条）。 */
  results: StoredDraw[]
}

export interface RecruitState {
  /** 已招募学生：学生 id → 获得次数、时间与对应资源。 */
  students: Record<string, StudentCollectionEntry>
  /** 最近一次招募签署的签名图片（data URL）。 */
  lastSignature: string | null
  lastSignedAt: number | null
  /** 最近一次招募结果（最多 10 条，含每次对应的真实资源）。 */
  lastResults: StoredDraw[]
  lastResultsAt: number | null
  /** 历史招募记录（按时间从旧到新追加，最多 MAX_HISTORY_ENTRIES 条）。 */
  history: RecruitHistoryEntry[]
}

export function emptyRecruitState(): RecruitState {
  return {
    students: {},
    lastSignature: null,
    lastSignedAt: null,
    lastResults: [],
    lastResultsAt: null,
    history: []
  }
}

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

function isTimestamp(value: unknown): value is number {
  // 上限取 JS Date 可表示的最大毫秒时间，避免损坏快照让 toISOString 直接抛错。
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8_640_000_000_000_000
}

function isRarity(value: unknown): value is Rarity {
  return value === 'blue' || value === 'gold' || value === 'rainbow'
}

function isRewardKind(value: unknown): value is RewardKind {
  return value === 'resourcepack' || value === 'mod' || value === 'modpack'
}

function isResourceSource(value: unknown): value is ResourceSource {
  return value === 'modrinth' || value === 'curseforge'
}

function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('https://')) return undefined
  return value.length <= 1000 ? value : undefined
}

/** 校验并清洗资源快照；kind 必须与该学生等级应附带的资源类型一致。 */
export function sanitizeRecruitResource(value: unknown, expectKind?: RewardKind): RecruitResource | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const rec = value as Record<string, unknown>
  const kind = rec['kind']
  if (!isRewardKind(kind)) return null
  if (expectKind && kind !== expectKind) return null
  const source = rec['source']
  if (!isResourceSource(source)) return null
  const slug = typeof rec['slug'] === 'string' ? rec['slug'].trim().slice(0, 240) : ''
  const name = typeof rec['name'] === 'string' ? rec['name'].trim().slice(0, 240) : ''
  const description = typeof rec['description'] === 'string' ? rec['description'].trim().slice(0, 600) : ''
  if (!slug || !name || !description) return null
  const iconUrl = safeHttpsUrl(rec['iconUrl'])
  const pageUrl = safeHttpsUrl(rec['pageUrl'])
  const resource: RecruitResource = {
    key: `${source}:${slug}`,
    kind,
    source,
    slug,
    name,
    description
  }
  if (iconUrl) resource.iconUrl = iconUrl
  if (pageUrl) resource.pageUrl = pageUrl
  return resource
}

function validSignature(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('data:image/')) return null
  if (value.length > MAX_SIGNATURE_LENGTH) return null
  return value
}

function normalizeResourceList(value: unknown, expectKind: RewardKind): RecruitResource[] {
  if (!Array.isArray(value)) return []
  const out: RecruitResource[] = []
  const seen = new Set<string>()
  for (const item of value.slice(-MAX_RESOURCES_PER_STUDENT)) {
    const resource = sanitizeRecruitResource(item, expectKind)
    if (!resource || seen.has(resource.key)) continue
    seen.add(resource.key)
    out.push(resource)
  }
  return out
}

function sanitizeStoredDraws(value: unknown): StoredDraw[] {
  if (!Array.isArray(value)) return []
  const results: StoredDraw[] = []
  for (const item of value.slice(-10)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const id = rec['studentId']
    if (typeof id !== 'string') continue
    const student = STUDENT_BY_ID[id]
    if (!student || !isRarity(rec['rarity'])) continue
    const resource = sanitizeRecruitResource(rec['resource'], REWARD_KIND_BY_RARITY[student.rarity])
    if (!resource) continue
    results.push({ studentId: id, rarity: student.rarity, resource })
  }
  return results
}

function sanitizeHistoryEntry(value: unknown): RecruitHistoryEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const rec = value as Record<string, unknown>
  const id = typeof rec['id'] === 'string' ? rec['id'].trim().slice(0, 120) : ''
  if (!id) return null
  if (!isTimestamp(rec['at'])) return null
  const results = sanitizeStoredDraws(rec['results'])
  if (results.length === 0) return null
  const requested = rec['count']
  const count: 1 | 10 = requested === 10 ? 10 : requested === 1 ? 1 : results.length === 10 ? 10 : 1
  return {
    id,
    at: rec['at'],
    count,
    signature: validSignature(rec['signature']),
    results
  }
}

/** 把历史裁剪到条数上限，并在整份状态超过字符预算时从最旧记录开始丢弃。 */
function fitHistoryBudget(state: RecruitState): RecruitState {
  let history = state.history.slice(-MAX_HISTORY_ENTRIES)
  let next = history.length === state.history.length ? state : { ...state, history }
  while (history.length > 1 && JSON.stringify(next).length > MAX_HISTORY_STATE_CHARS) {
    history = history.slice(1)
    next = { ...state, history }
  }
  return next
}

function historyIdSuffix(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    /* 某些环境可能禁用 crypto，回落到 Math.random */
  }
  return Math.random().toString(36).slice(2, 10)
}

/** 从 localStorage 读取并清洗状态；任何异常都回落到空状态。 */
export function loadRecruitState(): RecruitState {
  const store = storage()
  if (!store) return emptyRecruitState()
  let raw: unknown
  try {
    const text = store.getItem(RECRUIT_STORAGE_KEY)
    if (!text) return emptyRecruitState()
    raw = JSON.parse(text)
  } catch {
    return emptyRecruitState()
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyRecruitState()
  const data = raw as Record<string, unknown>
  const state = emptyRecruitState()

  if (data['students'] && typeof data['students'] === 'object' && !Array.isArray(data['students'])) {
    for (const [id, entry] of Object.entries(data['students'] as Record<string, unknown>)) {
      const student = STUDENT_BY_ID[id]
      if (!student) continue
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const rec = entry as Record<string, unknown>
      const count = typeof rec['count'] === 'number' && Number.isFinite(rec['count']) ? Math.floor(rec['count']) : 0
      if (count < 1) continue
      const resources = normalizeResourceList(rec['resources'], REWARD_KIND_BY_RARITY[student.rarity])
      // 没有对应真实资源的旧记录不展示，避免“我的学生”里出现空资源。
      if (resources.length === 0) continue
      const firstAt = isTimestamp(rec['firstAt']) ? rec['firstAt'] : 0
      const lastAt = isTimestamp(rec['lastAt']) ? rec['lastAt'] : firstAt
      state.students[id] = {
        count: Math.min(MAX_COUNT, count),
        firstAt,
        lastAt,
        resources
      }
    }
  }

  state.lastSignature = validSignature(data['lastSignature'])
  state.lastSignedAt = state.lastSignature && isTimestamp(data['lastSignedAt']) ? data['lastSignedAt'] : null

  if (Array.isArray(data['lastResults'])) {
    const results = sanitizeStoredDraws(data['lastResults'])
    if (results.length > 0) {
      state.lastResults = results
      state.lastResultsAt = isTimestamp(data['lastResultsAt']) ? data['lastResultsAt'] : null
    }
  }

  const hasHistoryField = Array.isArray(data['history'])
  if (hasHistoryField) {
    const seenIds = new Set<string>()
    for (const rawEntry of (data['history'] as unknown[]).slice(-MAX_HISTORY_ENTRIES)) {
      const entry = sanitizeHistoryEntry(rawEntry)
      if (!entry || seenIds.has(entry.id)) continue
      seenIds.add(entry.id)
      state.history.push(entry)
    }
  }
  // 旧快照没有 history 字段：用最近一次结果补一条历史（显式 history: [] 表示用户
  // 已清空历史，不能再用 lastResults 复活旧记录）。
  if (!hasHistoryField && state.lastResults.length > 0) {
    const at = state.lastResultsAt ?? state.lastSignedAt ?? 0
    state.history = [
      {
        id: `legacy-last-${at}`,
        at,
        count: state.lastResults.length === 10 ? 10 : 1,
        signature: state.lastSignature,
        results: state.lastResults
      }
    ]
  }

  return fitHistoryBudget(state)
}

/** 写回 localStorage；存储不可用 / 配额满时静默失败，不影响彩蛋继续使用。 */
export function saveRecruitState(state: RecruitState): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(RECRUIT_STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* 忽略配额或隐私模式错误 */
  }
}

/** 把一次招募结果（学生 + 真实资源 + 签名）写入收藏。 */
export function applyRecruitResults(
  prev: RecruitState,
  results: DrawResult[],
  resources: RecruitResource[],
  signature: string,
  at: number
): RecruitState {
  if (results.length !== resources.length) {
    throw new Error('draw results and resources length mismatch')
  }
  const students: Record<string, StudentCollectionEntry> = { ...prev.students }
  const storedResults: StoredDraw[] = []
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index]
    const resource = sanitizeRecruitResource(resources[index], REWARD_KIND_BY_RARITY[result.rarity])
    const student = STUDENT_BY_ID[result.studentId]
    if (!student || !resource) continue
    const current = students[student.id]
    const mergedResources = current
      ? [...current.resources.filter((item) => item.key !== resource.key), resource].slice(-MAX_RESOURCES_PER_STUDENT)
      : [resource]
    students[student.id] = {
      count: Math.min(MAX_COUNT, (current?.count ?? 0) + 1),
      firstAt: current?.firstAt ?? at,
      lastAt: at,
      resources: mergedResources
    }
    storedResults.push({ studentId: student.id, rarity: student.rarity, resource })
  }
  const cleanSignature = validSignature(signature)
  const historyEntry: RecruitHistoryEntry | null =
    storedResults.length > 0
      ? {
          id: `recruit-${at}-${historyIdSuffix()}`,
          at,
          count: results.length === 10 ? 10 : 1,
          signature: cleanSignature,
          results: storedResults
        }
      : null
  const previousHistory = Array.isArray(prev.history) ? prev.history : []
  const history = (historyEntry ? [...previousHistory, historyEntry] : previousHistory).slice(-MAX_HISTORY_ENTRIES)
  const next: RecruitState = {
    students,
    lastSignature: cleanSignature ?? prev.lastSignature,
    lastSignedAt: cleanSignature ? at : prev.lastSignedAt,
    lastResults: storedResults.slice(-10),
    lastResultsAt: storedResults.length > 0 ? at : prev.lastResultsAt,
    history
  }
  return fitHistoryBudget(next)
}

/** 清空历史招募记录（保留学生收藏与最近一次结果）。 */
export function clearRecruitHistory(state: RecruitState): RecruitState {
  if (state.history.length === 0) return state
  return { ...state, history: [] }
}
