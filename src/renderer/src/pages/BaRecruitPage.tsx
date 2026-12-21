import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useApp } from '../store'
import { Button, Icon, Segmented, Spinner } from '../components/ui'
import aronaChibi from '../assets/ba/arona-chibi.webp'
import {
  RARITY_ORDER,
  REWARD_KIND_BY_RARITY,
  STUDENTS,
  STUDENT_BY_ID,
  drawRecruits,
  pickLocalized,
  type DrawResult,
  type Rarity,
  type RecruitResource,
  type Student
} from './ba-recruit/data'
import {
  applyRecruitResults,
  clearRecruitHistory,
  emptyRecruitState,
  loadRecruitState,
  saveRecruitState,
  type RecruitHistoryEntry,
  type RecruitState,
  type StoredDraw,
  type StudentCollectionEntry
} from './ba-recruit/storage'
import { RecruitResourceError, fetchRecruitResources } from './ba-recruit/resources'
import { SignatureDialog } from './ba-recruit/SignatureDialog'

type Tab = 'recruit' | 'students' | 'history'
type StudentFilter = 'all' | Rarity
/** 历史招募列表每次先显示的条数（「加载更多」每次追加同样数量）。 */
const HISTORY_PAGE_SIZE = 10
/** 未签名时只展示稀有度卡背，不提前暴露任何学生立绘。 */
const MYSTERY_ORDER: Rarity[] = ['blue', 'gold', 'rainbow']

/** 按当前界面语言格式化招募 / 签署时间；非法或缺失时间显示占位符。 */
function formatTime(timestamp: number | null, locale: string): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) return '—'
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return date.toLocaleString(locale)
  } catch {
    return date.toLocaleString()
  }
}

function isoTime(timestamp: number): string | undefined {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return undefined
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function RarityBadge({ rarity }: { rarity: Rarity }): JSX.Element {
  const { t } = useApp()
  return <span className={`ba-rarity-badge ba-rarity-${rarity}`}>{t(`ba.recruit.rarity.${rarity}`)}</span>
}

function ResourceIcon({ resource, rarity }: { resource: RecruitResource; rarity: Rarity }): JSX.Element {
  const [broken, setBroken] = useState(false)
  if (!resource.iconUrl || broken) {
    return (
      <span className={`ba-student-reward-icon ba-student-reward-icon--fallback ba-rarity-${rarity}`} aria-hidden="true">
        <Icon name="cube" size={18} />
      </span>
    )
  }
  return (
    <img
      className="ba-student-reward-icon"
      src={resource.iconUrl}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setBroken(true)}
    />
  )
}

/**
 * 单张招募结果卡：当前招募结果与「历史招募」共用同一套视觉。
 * `expandable` 开启后，点击卡片或底部按钮可展开资源完整简介与原页链接。
 */
function RecruitResultCard({
  item,
  student,
  locale,
  index = 0,
  animate = false,
  expandable = false
}: {
  item: StoredDraw
  student: Student
  locale: string
  index?: number
  animate?: boolean
  expandable?: boolean
}): JSX.Element {
  const { t } = useApp()
  const [expanded, setExpanded] = useState(false)
  const name = pickLocalized(locale, student.name)
  const toggle = (): void => {
    if (expandable) setExpanded((value) => !value)
  }

  return (
    <motion.article
      className={`ba-result-card ba-rarity-${student.rarity}${expandable ? ' is-expandable' : ''}`}
      initial={animate ? { opacity: 0, y: 14, scale: 0.96 } : { opacity: 1, y: 0, scale: 1 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={animate ? { delay: index * 0.045, type: 'spring', bounce: 0.18, duration: 0.45 } : undefined}
      onClick={
        expandable
          ? (event) => {
              if ((event.target as Element).closest('button, a')) return
              toggle()
            }
          : undefined
      }
    >
      <div className="ba-result-art">
        <span className="ba-result-art-stripes" aria-hidden="true" />
        <div className="ba-result-badge">
          <RarityBadge rarity={student.rarity} />
        </div>
        <img
          className="ba-result-portrait"
          src={student.portrait}
          alt={name}
          draggable={false}
        />
      </div>
      <div className="ba-result-body">
        <div className="ba-result-name">{name}</div>
        <div className="ba-result-reward">
          <span className="ba-result-kind">{t(`ba.recruit.kind.${item.resource.kind}`)}</span>
          <span className="truncate" title={item.resource.name}>
            {item.resource.name}
          </span>
        </div>
        <div className="ba-result-resource-source">
          {t(`ba.recruit.source.${item.resource.source}`)}
        </div>
      </div>
      {expandable && (
        <div className="ba-result-detail-wrap">
          <button
            type="button"
            className="ba-result-detail-toggle"
            aria-expanded={expanded}
            onClick={(event) => {
              event.stopPropagation()
              toggle()
            }}
          >
            <span>{expanded ? t('ba.recruit.history.hideDetail') : t('ba.recruit.history.showDetail')}</span>
            <Icon name="chevronRight" size={13} className={`ba-detail-caret${expanded ? ' is-open' : ''}`} />
          </button>
          {expanded && (
            <div className="ba-result-detail">
              <div className="ba-student-reward-main">
                <ResourceIcon resource={item.resource} rarity={student.rarity} />
                <div className="min-w-0">
                  <div className="ba-student-reward-name">{item.resource.name}</div>
                  <p className="ba-student-reward-desc">{item.resource.description}</p>
                </div>
              </div>
              {item.resource.pageUrl && (
                <button
                  type="button"
                  className="ba-resource-link"
                  onClick={(event) => {
                    event.stopPropagation()
                    void window.api.shell.openExternal(item.resource.pageUrl!)
                  }}
                >
                  <Icon name="link" size={13} />
                  <span>
                    {t('ba.recruit.viewOriginal', { source: t(`ba.recruit.source.${item.resource.source}`) })}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </motion.article>
  )
}

/** 「历史招募」里的单次招募卡片：时间、单发/十连、签名与当次结果。 */
function HistorySessionCard({
  entry,
  locale,
  onPreviewSignature
}: {
  entry: RecruitHistoryEntry
  locale: string
  onPreviewSignature: (signature: string) => void
}): JSX.Element | null {
  const { t } = useApp()
  const items = useMemo(
    () =>
      entry.results
        .map((item) => ({ item, student: STUDENT_BY_ID[item.studentId] }))
        .filter((entry): entry is { item: StoredDraw; student: Student } => Boolean(entry.student)),
    [entry.results]
  )
  const signature = entry.signature
  if (items.length === 0) return null
  const dateTime = isoTime(entry.at)

  return (
    <article className="ba-history-card glass">
      <header className="ba-history-head">
        <div className="min-w-0">
          <div className="ba-history-title">
            <span className={`ba-history-badge${entry.count === 10 ? ' is-ten' : ''}`}>
              {entry.count === 10 ? t('ba.recruit.ten') : t('ba.recruit.single')}
            </span>
            <span className="caption">{t('ba.recruit.result.count', { n: items.length })}</span>
          </div>
          <div className="ba-history-time">
            {dateTime ? (
              <time dateTime={dateTime}>
                {t('ba.recruit.result.signedAt', { time: formatTime(entry.at, locale) })}
              </time>
            ) : (
              <span>{t('ba.recruit.result.signedAt', { time: '—' })}</span>
            )}
          </div>
        </div>
        {signature && (
          <button
            type="button"
            className="ba-signature-thumb ba-history-sign-btn"
            title={t('ba.recruit.history.viewSignature')}
            aria-label={t('ba.recruit.history.viewSignature')}
            onClick={() => onPreviewSignature(signature)}
          >
            <img src={signature} alt={t('ba.recruit.result.signature')} />
          </button>
        )}
      </header>
      <div className={`ba-recruit-result-grid ba-history-grid${items.length === 1 ? ' is-single' : ''}`}>
        {items.map(({ item, student }, index) => (
          <RecruitResultCard
            key={`${entry.id}-${index}-${student.id}`}
            item={item}
            student={student}
            locale={locale}
            expandable
          />
        ))}
      </div>
    </article>
  )
}

/** 「历史招募」页签视图：倒序展示历史（新→旧），分页加载，支持清空历史。 */
function RecruitHistoryView({
  entries,
  locale,
  onPreviewSignature,
  onGoRecruit,
  onClear
}: {
  entries: RecruitHistoryEntry[]
  locale: string
  onPreviewSignature: (signature: string) => void
  onGoRecruit: () => void
  onClear: () => void
}): JSX.Element {
  const { t } = useApp()
  const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE)

  if (entries.length === 0) {
    return (
      <div className="ba-recruit-empty glass">
        <img src={aronaChibi} alt="" aria-hidden="true" draggable={false} />
        <div className="min-w-0">
          <h2>{t('ba.recruit.history.emptyTitle')}</h2>
          <p className="caption">{t('ba.recruit.history.emptyDesc')}</p>
          <Button variant="primary" onClick={onGoRecruit}>
            {t('ba.recruit.students.goRecruit')}
          </Button>
        </div>
      </div>
    )
  }

  const visible = entries.slice(0, visibleCount)
  const totalPulls = entries.reduce((sum, entry) => sum + entry.results.length, 0)
  return (
    <div className="ba-recruit-view">
      <section className="ba-recruit-summary glass">
        <div className="ba-recruit-summary-stats">
          <div className="ba-recruit-stat">
            <span className="ba-recruit-stat-value">{entries.length}</span>
            <span className="caption">{t('ba.recruit.history.sessions')}</span>
          </div>
          <div className="ba-recruit-stat">
            <span className="ba-recruit-stat-value">{totalPulls}</span>
            <span className="caption">{t('ba.recruit.students.totalLabel')}</span>
          </div>
        </div>
        <button type="button" className="ba-recruit-reset" onClick={onClear}>
          {t('ba.recruit.history.clear')}
        </button>
      </section>

      <div className="ba-recruit-history-list">
        {visible.map((entry) => (
          <HistorySessionCard
            key={entry.id}
            entry={entry}
            locale={locale}
            onPreviewSignature={onPreviewSignature}
          />
        ))}
      </div>

      {visible.length < entries.length && (
        <div className="ba-history-more">
          <Button variant="secondary" onClick={() => setVisibleCount((count) => count + HISTORY_PAGE_SIZE)}>
            {t('ba.recruit.history.loadMore', { n: entries.length - visible.length })}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * 「我的学生」里的单张学生卡：左侧 / 上方展示官方立绘，下方展示简介与真实资源。
 * 同一学生多次获得时，资源区顶部出现切换条目，默认为最近一次获得的资源。
 */
function StudentCollectionCard({
  student,
  entry,
  locale
}: {
  student: Student
  entry: StudentCollectionEntry
  locale: string
}): JSX.Element {
  const { t } = useApp()
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const active =
    entry.resources.find((resource) => resource.key === selectedKey) ??
    entry.resources[entry.resources.length - 1]
  const name = pickLocalized(locale, student.name)
  const meta = pickLocalized(locale, student.meta)
  const desc = pickLocalized(locale, student.desc)
  if (!active) return <></>

  return (
    <article className={`ba-student-card ba-rarity-${student.rarity}`}>
      <div className="ba-student-art">
        <span className="ba-student-art-stripes" aria-hidden="true" />
        <div className="ba-student-art-copy">
          <div className="ba-student-badges">
            <RarityBadge rarity={student.rarity} />
            {entry.count > 1 && (
              <span className="ba-student-count">{t('ba.recruit.students.ownedCount', { n: entry.count })}</span>
            )}
          </div>
          <h3>{name}</h3>
          <div className="ba-student-meta">{meta}</div>
        </div>
        <img
          className="ba-student-portrait"
          src={student.portrait}
          alt={name}
          loading="lazy"
          draggable={false}
        />
      </div>

      <div className="ba-student-body">
        <p className="ba-student-desc">{desc}</p>
        <div className="ba-student-reward">
          <div className="ba-student-reward-head">
            <span className="ba-student-reward-label">{t('ba.recruit.reward.title')}</span>
            <div className="ba-student-reward-badges">
              <span className="ba-kind-badge">{t(`ba.recruit.kind.${active.kind}`)}</span>
              <span className={`ba-source-badge ba-source-${active.source}`}>
                {t(`ba.recruit.source.${active.source}`)}
              </span>
            </div>
          </div>

          {entry.resources.length > 1 && (
            <div className="ba-student-resource-tabs" role="tablist" aria-label={t('ba.recruit.reward.title')}>
              {entry.resources.slice(-8).map((resource) => {
                const isActive = resource.key === active.key
                return (
                  <button
                    key={resource.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`ba-student-resource-tab${isActive ? ' is-active' : ''}`}
                    title={resource.name}
                    onClick={() => setSelectedKey(resource.key)}
                  >
                    {resource.name}
                  </button>
                )
              })}
            </div>
          )}

          <div className="ba-student-reward-main">
            <ResourceIcon resource={active} rarity={student.rarity} />
            <div className="min-w-0">
              <div className="ba-student-reward-name">{active.name}</div>
              <p className="ba-student-reward-desc">{active.description}</p>
            </div>
          </div>

          {active.pageUrl && (
            <button
              type="button"
              className="ba-resource-link"
              onClick={() => void window.api.shell.openExternal(active.pageUrl!)}
            >
              <Icon name="link" size={13} />
              <span>{t('ba.recruit.viewOriginal', { source: t(`ba.recruit.source.${active.source}`) })}</span>
            </button>
          )}
        </div>

        <div className="ba-student-foot">
          <span>{t('ba.recruit.students.firstAt', { time: formatTime(entry.firstAt, locale) })}</span>
          {entry.count > 1 && (
            <span>{t('ba.recruit.students.lastAt', { time: formatTime(entry.lastAt, locale) })}</span>
          )}
        </div>
      </div>
    </article>
  )
}

/**
 * BA 招募彩蛋页。
 *
 * 入口藏在设置页版本号（仅 BA 主题下连续点击 7 次）；不在侧栏 / 导航里露出。
 * 单发 / 十连都必须先签署顾问签名；学生从本地名册随机抽取并附带官方立绘，
 * 对应资源则通过主进程从 Modrinth / CurseForge 实时随机抽取，一起保存在 localStorage。
 */
export function BaRecruitPage(): JSX.Element {
  const { settings, locale, t, requestNavigate } = useApp()
  const isBa = settings.experimental === 'ba' && settings.mode !== 'minimal'

  const [tab, setTab] = useState<Tab>('recruit')
  const [filter, setFilter] = useState<StudentFilter>('all')
  const [state, setState] = useState<RecruitState>(() => loadRecruitState())
  const stateRef = useRef(state)
  stateRef.current = state
  const [pendingCount, setPendingCount] = useState<1 | 10 | null>(null)
  const [drawing, setDrawing] = useState(false)
  /** 抽卡过程中展示的学生（供加载遮罩显示立绘）。 */
  const [drawingStudents, setDrawingStudents] = useState<DrawResult[]>([])
  const [drawError, setDrawError] = useState<string | null>(null)
  /** 历史招募里点击签名缩略图后放大的签名 data URL。 */
  const [previewSignature, setPreviewSignature] = useState<string | null>(null)
  const resultRef = useRef<HTMLElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const justDrewRef = useRef(false)

  const collectedStudents = useMemo(() => {
    return STUDENTS.filter((student) => Boolean(state.students[student.id])).sort((a, b) => {
      const rarityDiff = RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity)
      if (rarityDiff !== 0) return rarityDiff
      const ta = state.students[a.id]?.lastAt ?? 0
      const tb = state.students[b.id]?.lastAt ?? 0
      return tb - ta
    })
  }, [state.students])

  const filteredStudents = useMemo(
    () => collectedStudents.filter((student) => filter === 'all' || student.rarity === filter),
    [collectedStudents, filter]
  )

  const rarityCounts = useMemo(() => {
    const counts: Record<Rarity, number> = { blue: 0, gold: 0, rainbow: 0 }
    for (const [id, entry] of Object.entries(state.students)) {
      const student = STUDENT_BY_ID[id]
      if (student) counts[student.rarity] += entry.count
    }
    return counts
  }, [state.students])

  const totalPulls = rarityCounts.blue + rarityCounts.gold + rarityCounts.rainbow
  const uniqueCount = collectedStudents.length

  const resultItems = useMemo(() => {
    return state.lastResults
      .map((item) => ({ item, student: STUDENT_BY_ID[item.studentId] }))
      .filter((entry): entry is { item: RecruitState['lastResults'][number]; student: Student } =>
        Boolean(entry.student)
      )
  }, [state.lastResults])

  /** 历史招募按最新在前展示；只保留仍能解析到学生的条目。 */
  const historyEntries = useMemo(
    () =>
      [...state.history]
        .reverse()
        .filter((entry) => entry.results.some((item) => Boolean(STUDENT_BY_ID[item.studentId]))),
    [state.history]
  )

  useEffect(() => {
    if (!justDrewRef.current) return
    justDrewRef.current = false
    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [state.lastResultsAt])

  useEffect(() => {
    if (!previewSignature) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setPreviewSignature(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previewSignature])

  const selectTab = (next: Tab): void => {
    setTab(next)
    setPreviewSignature(null)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }

  const openSignature = (count: 1 | 10): void => {
    if (drawing) return
    setDrawError(null)
    setPendingCount(count)
  }

  const handleSigned = async (signature: string): Promise<void> => {
    const count = pendingCount
    if (count === null || drawing) return
    setPendingCount(null)
    setDrawing(true)
    setDrawError(null)
    try {
      const results = drawRecruits(count)
      setDrawingStudents(results)
      // 资源必须是 Modrinth / CurseForge 的真实随机结果；抽取失败不落盘、不伪造。
      const resources = await fetchRecruitResources(results)
      const now = Date.now()
      const next = applyRecruitResults(stateRef.current, results, resources, signature, now)
      stateRef.current = next
      saveRecruitState(next)
      setState(next)
      setTab('recruit')
      justDrewRef.current = true
    } catch (err) {
      const message =
        err instanceof RecruitResourceError && err.code === 'NO_RESULTS'
          ? t('ba.recruit.fetchEmpty')
          : t('ba.recruit.fetchErrorDetail', {
              msg: err instanceof Error ? err.message : String(err)
            })
      setDrawError(message)
    } finally {
      setDrawing(false)
      setDrawingStudents([])
    }
  }

  const resetCollection = (): void => {
    // 清空收藏必须二次确认，避免误触把招募记录全部清掉。
    if (!window.confirm(t('ba.recruit.students.resetConfirm'))) return
    const next = emptyRecruitState()
    stateRef.current = next
    saveRecruitState(next)
    setState(next)
    setFilter('all')
    setDrawError(null)
    setPreviewSignature(null)
  }

  const resetHistory = (): void => {
    if (!window.confirm(t('ba.recruit.history.clearConfirm'))) return
    const next = clearRecruitHistory(stateRef.current)
    stateRef.current = next
    saveRecruitState(next)
    setState(next)
    setPreviewSignature(null)
  }

  if (!isBa) {
    return (
      <div className="ba-recruit-page flex h-full flex-col">
        <div className="ba-recruit-locked glass">
          <span className="ba-recruit-eyebrow">SCHALE · RECRUITMENT</span>
          <h1 className="display">{t('ba.recruit.locked.title')}</h1>
          <p className="caption">{t('ba.recruit.locked.desc')}</p>
          <Button variant="primary" icon="chevronLeft" onClick={() => requestNavigate('settings')}>
            {t('ba.recruit.back')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="ba-recruit-page flex h-full flex-col gap-4">
      <header className="ba-recruit-top">
        <div className="ba-recruit-top-left">
          <Button size="sm" variant="secondary" icon="chevronLeft" onClick={() => requestNavigate('settings')}>
            {t('ba.recruit.back')}
          </Button>
          <div className="min-w-0">
            <h1 className="display">{t('ba.recruit.title')}</h1>
            <p className="caption mt-1">{t('ba.recruit.subtitle')}</p>
          </div>
        </div>
        <Segmented<Tab>
          value={tab}
          onChange={selectTab}
          options={[
            { value: 'recruit', label: t('ba.recruit.tab.recruit') },
            { value: 'students', label: `${t('ba.recruit.tab.students')}${uniqueCount > 0 ? ` · ${uniqueCount}` : ''}` },
            {
              value: 'history',
              label: `${t('ba.recruit.tab.history')}${historyEntries.length > 0 ? ` · ${historyEntries.length}` : ''}`
            }
          ]}
        />
      </header>

      <div ref={scrollRef} className="ba-recruit-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === 'recruit' ? (
          <div className="ba-recruit-view">
            <section className="ba-recruit-hero">
              <div className="ba-recruit-hero-stripes" aria-hidden="true" />
              <svg className="ba-recruit-hero-halo" viewBox="0 0 240 170" fill="none" aria-hidden="true">
                <rect x="30" y="58" width="102" height="74" rx="16" transform="rotate(-13 30 58)" stroke="currentColor" strokeWidth="8" />
                <rect x="116" y="34" width="102" height="74" rx="16" transform="rotate(11 116 34)" stroke="currentColor" strokeWidth="8" />
              </svg>
              <div className="ba-recruit-hero-copy">
                <span className="ba-recruit-eyebrow">SCHALE · RECRUITMENT</span>
                <h2>{t('ba.recruit.bannerTitle')}</h2>
                <p>{t('ba.recruit.bannerDesc')}</p>
                <div className="ba-recruit-rates">
                  {RARITY_ORDER.map((rarity) => (
                    <span key={rarity} className={`ba-rate-chip ba-rarity-${rarity}`}>
                      {t(`ba.recruit.rarity.${rarity}`)}
                      {rarity === 'rainbow' ? ' 3%' : rarity === 'gold' ? ' 18.5%' : ' 78.5%'}
                    </span>
                  ))}
                </div>
                <p className="ba-recruit-rates-note">{t('ba.recruit.ratesNote')}</p>
              </div>
              <img className="ba-recruit-hero-chara" src={aronaChibi} alt="" aria-hidden="true" draggable={false} />
            </section>

            <section className="ba-recruit-mystery" aria-label={t('ba.recruit.mysteryTitle')}>
              <div className="ba-recruit-mystery-head">
                <h3>{t('ba.recruit.mysteryTitle')}</h3>
                <span className="caption">{t('ba.recruit.mysteryHint')}</span>
              </div>
              <div className="ba-recruit-mystery-row">
                {MYSTERY_ORDER.map((rarity) => (
                  <div key={rarity} className={`ba-mystery-card ba-rarity-${rarity}`}>
                    <span className="ba-mystery-halo" aria-hidden="true" />
                    <span className="ba-mystery-mark" aria-hidden="true">
                      ?
                    </span>
                    <div className="ba-mystery-info">
                      <RarityBadge rarity={rarity} />
                      <span className="ba-mystery-kind">
                        {t(`ba.recruit.kind.${REWARD_KIND_BY_RARITY[rarity]}`)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="ba-recruit-actions" aria-label={t('ba.recruit.tab.recruit')}>
              <div className="ba-recruit-action-card">
                <div className="ba-recruit-action-top">
                  <span className="ba-recruit-action-count">×1</span>
                  <span className="ba-kind-badge">{t('ba.recruit.kind.resourcepack')}</span>
                </div>
                <p className="caption">{t('ba.recruit.singleNote')}</p>
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={drawing}
                  onClick={() => openSignature(1)}
                >
                  {t('ba.recruit.single')}
                </Button>
              </div>
              <div className="ba-recruit-action-card is-ten">
                <div className="ba-recruit-action-top">
                  <span className="ba-recruit-action-count">×10</span>
                  <span className="ba-recruit-guarantee">{t('ba.recruit.guarantee')}</span>
                </div>
                <p className="caption">{t('ba.recruit.tenNote')}</p>
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={drawing}
                  onClick={() => openSignature(10)}
                >
                  {t('ba.recruit.ten')}
                </Button>
              </div>
            </section>
            <div className="ba-recruit-hints">
              <p className="ba-recruit-sign-hint">{t('ba.recruit.signHint')}</p>
              <p className="ba-recruit-source-note">{t('ba.recruit.sourceNote')}</p>
            </div>

            {drawError && (
              <div className="ba-recruit-error glass-soft" role="alert">
                <div className="ba-recruit-error-copy">
                  <strong>{t('ba.recruit.fetchFailedTitle')}</strong>
                  <span>{drawError}</span>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setDrawError(null)}>
                  {t('ba.recruit.dismiss')}
                </Button>
              </div>
            )}

            {resultItems.length > 0 && (
              <section ref={resultRef} className="ba-recruit-result glass">
                <div className="ba-recruit-result-head">
                  <div className="min-w-0">
                    <h2 className="ba-recruit-section-title">{t('ba.recruit.result.title')}</h2>
                    <p className="caption">
                      {t('ba.recruit.result.count', { n: resultItems.length })}
                      {' · '}
                      {t('ba.recruit.result.signedAt', { time: formatTime(state.lastSignedAt, locale) })}
                    </p>
                  </div>
                  {state.lastSignature && (
                    <div className="ba-signature-thumb" title={t('ba.recruit.result.signature')}>
                      <img src={state.lastSignature} alt={t('ba.recruit.result.signature')} />
                    </div>
                  )}
                </div>
                <div className={`ba-recruit-result-grid${resultItems.length === 1 ? ' is-single' : ''}`}>
                  {resultItems.map(({ item, student }, index) => (
                    <RecruitResultCard
                      key={`${state.lastResultsAt ?? 0}-${index}-${student.id}`}
                      item={item}
                      student={student}
                      locale={locale}
                      index={index}
                      animate
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : tab === 'history' ? (
          <RecruitHistoryView
            entries={historyEntries}
            locale={locale}
            onPreviewSignature={setPreviewSignature}
            onGoRecruit={() => selectTab('recruit')}
            onClear={resetHistory}
          />
        ) : collectedStudents.length === 0 ? (
          <div className="ba-recruit-empty glass">
            <img src={aronaChibi} alt="" aria-hidden="true" draggable={false} />
            <div className="min-w-0">
              <h2>{t('ba.recruit.students.emptyTitle')}</h2>
              <p className="caption">{t('ba.recruit.students.emptyDesc')}</p>
              <Button variant="primary" onClick={() => selectTab('recruit')}>
                {t('ba.recruit.students.goRecruit')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="ba-recruit-view">
            <section className="ba-recruit-summary glass">
              <div className="ba-recruit-summary-stats">
                <div className="ba-recruit-stat">
                  <span className="ba-recruit-stat-value">{uniqueCount}</span>
                  <span className="caption">{t('ba.recruit.students.uniqueLabel')}</span>
                </div>
                <div className="ba-recruit-stat">
                  <span className="ba-recruit-stat-value">{totalPulls}</span>
                  <span className="caption">{t('ba.recruit.students.totalLabel')}</span>
                </div>
                {RARITY_ORDER.map((rarity) => (
                  <div key={rarity} className={`ba-recruit-stat ba-rarity-${rarity}`}>
                    <span className="ba-recruit-stat-value">{rarityCounts[rarity]}</span>
                    <span className="caption">{t(`ba.recruit.rarity.${rarity}`)}</span>
                  </div>
                ))}
              </div>
              {state.lastSignature && (
                <div className="ba-recruit-summary-sign">
                  <div className="caption">{t('ba.recruit.students.lastSignature')}</div>
                  <div className="ba-signature-thumb">
                    <img src={state.lastSignature} alt={t('ba.recruit.result.signature')} />
                  </div>
                </div>
              )}
            </section>

            <div className="ba-recruit-filter-row">
              <Segmented<StudentFilter>
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: t('ba.recruit.students.filterAll') },
                  ...RARITY_ORDER.map((rarity) => ({
                    value: rarity,
                    label: `${t(`ba.recruit.rarity.${rarity}`)} ${rarityCounts[rarity]}`
                  }))
                ]}
              />
              <button type="button" className="ba-recruit-reset" onClick={resetCollection}>
                {t('ba.recruit.students.reset')}
              </button>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="ba-recruit-empty glass is-small">
                <p className="caption">{t('ba.recruit.students.filterEmpty')}</p>
              </div>
            ) : (
              <div className="ba-recruit-student-list">
                {filteredStudents.map((student) => {
                  const entry = state.students[student.id]
                  if (!entry) return null
                  return (
                    <StudentCollectionCard key={student.id} student={student} entry={entry} locale={locale} />
                  )
                })}
              </div>
            )}
            <p className="caption ba-recruit-note">{t('ba.recruit.students.rewardNote')}</p>
          </div>
        )}
      </div>

      {pendingCount !== null && (
        <SignatureDialog
          count={pendingCount}
          onCancel={() => setPendingCount(null)}
          onConfirm={(signature) => {
            void handleSigned(signature)
          }}
        />
      )}

      {previewSignature && (
        <div
          className="ba-signature-overlay ba-signature-preview-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={t('ba.recruit.history.signaturePreview')}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setPreviewSignature(null)
          }}
        >
          <div className="ba-signature-dialog ba-signature-preview-dialog">
            <div className="ba-signature-preview-head">
              <div className="min-w-0">
                <span className="ba-recruit-eyebrow">SCHALE · SIGNATURE</span>
                <h2 className="title">{t('ba.recruit.history.signaturePreview')}</h2>
              </div>
              <button
                type="button"
                className="ba-signature-preview-close"
                aria-label={t('ba.recruit.history.closePreview')}
                onClick={() => setPreviewSignature(null)}
              >
                <Icon name="xmark" size={16} />
              </button>
            </div>
            <div className="ba-signature-preview-frame">
              <img src={previewSignature} alt={t('ba.recruit.result.signature')} />
            </div>
          </div>
        </div>
      )}

      {drawing && (
        <div className="ba-recruit-fetching" role="status" aria-live="polite">
          <div className={`ba-recruit-fetching-card${drawingStudents.length > 1 ? ' is-many' : ''}`}>
            <div className="ba-recruit-fetching-head">
              <Spinner size={34} />
              <div className="min-w-0">
                <div className="ba-recruit-fetching-title">{t('ba.recruit.fetching')}</div>
                <div className="caption">{t('ba.recruit.fetchingHint')}</div>
              </div>
            </div>
            {drawingStudents.length > 0 && (
              <div className={`ba-fetching-roster${drawingStudents.length > 1 ? ' is-many' : ''}`}>
                {drawingStudents.map((result, index) => {
                  const student = STUDENT_BY_ID[result.studentId]
                  if (!student) return null
                  const name = pickLocalized(locale, student.name)
                  return (
                    <motion.div
                      key={`${index}-${student.id}`}
                      className={`ba-fetching-student ba-rarity-${student.rarity}`}
                      initial={{ opacity: 0, y: 12, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: index * 0.04, type: 'spring', bounce: 0.16, duration: 0.4 }}
                    >
                      <img src={student.portrait} alt={name} draggable={false} />
                      <span className="ba-fetching-student-name">{name}</span>
                    </motion.div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
