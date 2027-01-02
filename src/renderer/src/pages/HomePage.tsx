import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { InstalledVersion, SystemMemoryInfo, VersionDir } from '@shared/types'
import type { TFunction } from '../i18n'
import { activeGameDir, useAdaptivePolling, useApp, versionDirLabel } from '../store'
import { useRuntime, LAUNCH_CANCEL_SUPPORTED } from '../runtime'
import { runWhenIdle } from '../startup'
import { Avatar, Button, Icon, ProgressBar, Select } from '../components/ui'

const PlayerModel3D = lazy(() => import('../components/PlayerModel3D').then((m) => ({ default: m.PlayerModel3D })))

export function HomePage({ onManage }: { onManage?: (versionId: string) => void }): JSX.Element {
  const { settings, selectedAccount, updateSettings, reloadSettings, t } = useApp()
  const { download, launchState, launchLog, busy, launch, stopLaunch } = useRuntime()
  /** 仅正版 / 第三方账号展示 3D 模型；离线账号不展示。 */
  const showModel = !!selectedAccount && !selectedAccount.offline && selectedAccount.authType !== 'offline'

  const [installed, setInstalled] = useState<InstalledVersion[]>([])
  const [dirs, setDirs] = useState<VersionDir[]>([])
  const [memory, setMemory] = useState(settings.memoryMb)
  const [liveInfo, setLiveInfo] = useState<SystemMemoryInfo | null>(null)
  const [memMotion, setMemMotion] = useState<'direct' | 'auto' | 'refresh'>('direct')
  const [drag, setDrag] = useState<{
    id: number; x: number; width: number; value: number; info: SystemMemoryInfo | null; bar: HTMLDivElement
  } | null>(null)
  const [dragging, setDragging] = useState(false)
  // 从按下到松开沿用同一份采样，期间的轮询结果在松开后一次性生效。
  const memInfo = drag ? drag.info : liveInfo
  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [appVersion, setAppVersion] = useState('')
  const logRef = useRef<HTMLDivElement>(null)

  // 启动器版本号：显示在标题左侧，便于用户反馈问题时直接对照版本。
  useEffect(() => {
    let alive = true
    void window.api.getVersion().then((version) => { if (alive) setAppVersion(version) }).catch(() => undefined)
    return () => { alive = false }
  }, [])

  const activeDirId = settings.selectedVersionDirId || 'default'

  const refreshMemory = async (current: () => boolean): Promise<void> => {
    const info = await window.api.system.memory().catch(() => null)
    if (!current()) return
    setMemMotion('refresh')
    setLiveInfo(info && info.total > 0 ? info : null)
  }

  // 已安装版本随「当前版本目录」收敛：切换目录后重新拉取。
  //
  // 首次挂载刻意延后到首帧之后：installed:list 要全量扫描版本目录（几十个版本 ×
  // 存档 / 服务器 / 版本 JSON），若在挂载时立即发起，会和首屏渲染抢主进程 IO 与主线程，
  // 表现为「启动后界面要点一下才动 / 首屏卡顿」。延后到空闲时执行，首屏先出骨架。
  const installedFirstRun = useRef(true)
  useEffect(() => {
    let cancelled = false
    let idleId: number | undefined
    let timerId: ReturnType<typeof setTimeout> | undefined
    const run = (): void => {
      void (async () => {
        try {
          const list = await window.api.installed.list()
          if (!cancelled) setInstalled(list)
        } catch {
          /* installed:list 偶发失败时保持上次状态，不做阻塞 */
        }
      })()
    }
    if (installedFirstRun.current) {
      installedFirstRun.current = false
      // 优先 requestIdleCallback（浏览器空闲）；不支持时退化为 setTimeout 宏任务，
      // 两者都在首帧提交之后执行，不再阻塞启动。
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
      if (typeof ric === 'function') idleId = ric(run)
      else timerId = setTimeout(run, 0)
    } else {
      run()
    }
    return () => {
      cancelled = true
      const cic = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback
      if (idleId !== undefined && typeof cic === 'function') cic(idleId)
      if (timerId !== undefined) clearTimeout(timerId)
    }
  }, [activeDirId])

  /**
   * 选中的游戏版本由设置持久化（与自定义主页共用同一个 selectedVersionId 字段）：
   * 关闭启动器后再打开仍保留上次选择。若该版本已被删除、或不在当前版本目录，
   * 则回落到首个已装版本。
   */
  const versionId = useMemo(() => {
    const saved = settings.selectedVersionId
    if (saved && installed.some((v) => v.id === saved)) return saved
    return installed[0]?.id ?? ''
  }, [settings.selectedVersionId, installed])

  // 回落后把结果写回设置，避免每次都重新计算（也保持两处界面选择一致）。
  useEffect(() => {
    if (versionId && versionId !== settings.selectedVersionId) {
      void updateSettings({ selectedVersionId: versionId })
    }
  }, [versionId, settings.selectedVersionId, updateSettings])

  const setVersionId = (id: string): void => {
    void updateSettings({ selectedVersionId: id })
  }

  // 版本目录列表与首帧无关（只在「切换目录」下拉里用到），与 installed:list 一样
  // 挪到首个空闲帧：三条启动 IPC（getVersion / versionDirs / memory）不再挤在
  // 首屏渲染的那几毫秒里抢主进程的磁盘与序列化。
  useEffect(() => {
    let alive = true
    const cancel = runWhenIdle(() => {
      void window.api.versionDirs.list().then((list) => { if (alive) setDirs(list) }).catch(() => undefined)
    })
    return () => { alive = false; cancel() }
  }, [])
  // 已用内存轮询：常规 30s。
  useAdaptivePolling(refreshMemory, 30000)

  // 切换版本目录：主进程持久化选中项并失效缓存，installed 副作用随之重新拉取。
  const selectDir = async (id: string): Promise<void> => {
    if (id === activeDirId) return
    await window.api.versionDirs.select(id)
    await reloadSettings()
  }

  useEffect(() => setMemory(settings.memoryMb), [settings.memoryMb])
  // 预留内存不得超过剩余可用内存：内存信息变化时自动收敛。
  useEffect(() => {
    if (!memInfo || memInfo.free < 1024) return
    const cap = Math.floor(memInfo.free / 512) * 512
    setMemory((m) => Math.min(m, cap))
  }, [memInfo])
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [launchLog])

  /**
   * 准备阶段 = 进程尚未派发（starting / downloading / launching）。
   *
   * 这三段里再点一次「启动」只会换回后端的「游戏启动仍在准备或收尾」，所以主按钮改成
   * 「取消启动」；只有真正进入 `running` 才显示「停止游戏」。
   */
  const preparing = busy && (launchState === 'starting' || launchState === 'downloading' || launchState === 'launching')
  const running = busy && launchState === 'running'

  // PCL 风格启动进度：下载阶段取真实下载百分比，其余阶段用分阶段近似值。
  const progressPercent =
    launchState === 'downloading'
      ? download?.percent ?? 0
      : launchState === 'launching'
        ? 90
        : launchState === 'running'
          ? 100
          : 0

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return installed.filter((v) => !q || v.id.toLowerCase().includes(q)).slice(0, 400)
  }, [installed, search])

  const current = installed.find((v) => v.id === versionId)

  // 自动内存：占用剩余内存的至多 30%，最少 4096MB（按 512MB 对齐）
  const autoMemory = (): void => {
    if (!memInfo || memInfo.free < 1024 || drag) return
    setMemMotion('auto')
    const auto = Math.max(4096, Math.floor((memInfo.free * 0.3) / 512) * 512)
    setMemory(Math.min(auto, memInfo.free))
  }

  // 有采样时整条代表物理内存；探测失败时只画可调范围，兼容已保存的较大预留值。
  const insufficient = !!memInfo && memInfo.free < 1024
  const memMax = memInfo ? Math.max(1024, memInfo.free) : Math.max(16384, settings.memoryMb)
  const span = memInfo ? memInfo.total : memMax - 1024
  const usedPct = memInfo ? pct(memInfo.used, memInfo.total) : 0
  const reservedPct = pct(memInfo ? memory : memory - 1024, span)
  const barStyle = {
    '--mem-start': usedPct / 100,
    '--mem-end': Math.min(100, usedPct + reservedPct) / 100
  } as CSSProperties

  /**
   * 拖动改预留值（只认拖动，不认点击）。
   *
   * 按下只记录起点、**不改值**；移动时按「位移 / 轨道宽度」换算成内存增量。
   * 换算是相对按下时的值累加，而不是按指针绝对位置取值 —— 后者就是原生 range 的
   * 「点哪跳哪」，在只有一条细轨道的控件上很容易误触。
   */
  const onBarPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (insufficient || drag || !e.isPrimary || e.button !== 0) return
    const bar = e.currentTarget
    const width = bar.getBoundingClientRect().width
    if (!width) return
    bar.setPointerCapture(e.pointerId)
    setMemMotion('direct')
    setDrag({ id: e.pointerId, x: e.clientX, width, value: memory, info: memInfo, bar })
  }

  const onBarPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x
    if (!dragging && Math.abs(dx) < 2) return
    setDragging(true)
    const next = drag.value + (dx / drag.width) * span
    // 端点直接到达上下限（上限不一定按 512 对齐），中间仍按 512 MB 对齐。
    setMemory(dx === 0 ? drag.value : next >= memMax ? memMax : Math.max(1024, Math.round(next / 512) * 512))
  }

  const onBarPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (drag?.id !== e.pointerId) return
    setDrag(null)
    setDragging(false)
  }

  useEffect(() => {
    if (!drag) return
    const cancel = (): void => {
      setDrag(null)
      setDragging(false)
    }
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      if (drag.bar.hasPointerCapture(drag.id)) drag.bar.releasePointerCapture(drag.id)
    }
  }, [drag])

  /** 键盘等价操作：方向键 ±512MB，Shift 加速到 ±2048MB，Home/End 到两端。 */
  const onBarKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (insufficient || drag) return
    const step = e.shiftKey ? 2048 : 512
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      setMemory((v) => Math.max(1024, v - step))
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      setMemory((v) => Math.min(memMax, v + step))
    } else if (e.key === 'Home') {
      setMemory(1024)
    } else if (e.key === 'End') {
      setMemory(memMax)
    } else return
    e.preventDefault()
    setMemMotion('direct')
  }

  const handleLaunch = (): void => {
    if (!selectedAccount) return
    if (!versionId) return
    void updateSettings({ memoryMb: memory })
    // 不传 javaPath：由主进程按「Java 管理 → 自动检测」开关决定用哪个 Java。
    // （传 settings.javaPath 会绕过自动检测，导致切换游戏版本时不换 Java。）
    void launch({
      versionId,
      accountId: selectedAccount.id,
      gameDir: activeGameDir(settings),
      memoryMb: memory
    })
  }

  return (
    <div className="launch-home flex h-full flex-col gap-5">
      <div className="flex items-end justify-between">
        <div>
          {/* 版本号贴在标题左上角：反馈问题时用户能直接照着念，
              也便于区分「是不是装到了旧版本」。取主进程的 app.getVersion()，
              与「设置 → 更新」显示的是同一个来源。 */}
          <div className="mb-1 flex items-center gap-2">
            <h1 className="display">{t('home.title')}</h1>
            {appVersion && (
              <span className="chip selectable" title={t('home.versionBadge')}>
                v{appVersion}
              </span>
            )}
          </div>
          <p className="caption mt-1">{t('home.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          {selectedAccount ? (
            <div className="glass-soft flex items-center gap-2 rounded-2xl px-3 py-1.5">
              <Avatar name={selectedAccount.name} uuid={selectedAccount.id} skinUrl={selectedAccount.skinUrl} authType={selectedAccount.authType} yggdrasilServer={selectedAccount.yggdrasilServer} offline={selectedAccount.offline} size={26} />
              <span className="text-[13px] font-medium">{selectedAccount.name}</span>
            </div>
          ) : (
            <span className="chip">{t('home.notLoggedIn')}</span>
          )}
        </div>
      </div>

      {/* 网格带 overflow-hidden（小窗口下裁掉多余内容），会把面板的外投影一起裁掉。
          这里加一圈内边距 + 等量负外边距：内容区大小与位置完全不变，只把裁剪边界向外挪，
          给面板投影留出渲染空间（左右各 8px、底部 20px，正好落在 main 的内边距里）。 */}
      <div
        className={`launch-grid grid flex-1 grid-cols-1 gap-5 overflow-hidden px-2 pb-5 -mx-2 -mb-5 ${
          showModel ? 'lg:grid-cols-[1.4fr_1fr]' : settings.debugMode ? 'lg:grid-cols-[1.1fr_1fr]' : ''
        }`}
      >
        {/* Left: controls */}
        <div className="launch-controls glass flex flex-col gap-5 rounded-[28px] p-6">
          {/* 版本目录：版本列表与启动落点都以当前选中的版本目录为准 */}
          <div className="glass-soft flex items-center gap-3 rounded-2xl px-3 py-2">
            <Icon name="folder" size={15} className="shrink-0 opacity-60" />
            <span className="caption shrink-0">{t('home.versionDir')}</span>
            {/* 选择器整体置于行尾并缩短；文字靠右显示当前目录 */}
            <Select
              variant="seamless"
              align="right"
              className="ml-auto min-w-0 w-[220px] max-w-[45%]"
              value={activeDirId}
              onChange={(v) => void selectDir(v)}
              options={dirs.map((d) => ({ value: d.id, label: versionDirLabel(d) }))}
            />
          </div>

          <div className="launch-version-row flex items-center justify-between">
            <div className="launch-version-summary">
              <div className="headline">{t('home.gameVersion')}</div>
              <div className="caption">
                {current
                  ? t('home.versionSummary', { loader: loaderLabel(current.loader, t), mc: current.mcVersion })
                  : t('home.noVersion')}
              </div>
            </div>
            <div className="launch-version-actions flex items-center gap-2">
              <div className="launch-version-picker relative min-w-0 flex-1">
                <Button className="launch-version-trigger min-w-0 w-full" title={versionId || t('home.selectVersion')} icon="cube" onClick={() => setPickerOpen((v) => !v)}>
                  <span className="launch-version-label min-w-0 flex-1 truncate text-left">{versionId || t('home.selectVersion')}</span>
                  <Icon name="chevronRight" size={15} className="rotate-90 shrink-0" />
                </Button>
                <AnimatePresence>
                  {pickerOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.98 }}
                      transition={{ type: 'spring', bounce: 0.15, duration: 0.32 }}
                      className="glass-strong absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl p-2"
                    >
                      <div className="relative mb-1">
                        <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                        <input
                          autoFocus
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder={t('home.searchPlaceholder')}
                          className="input w-full input-leading-icon"
                        />
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {filtered.length === 0 ? (
                          <div className="px-3 py-4 text-center text-[13px] opacity-60">
                            {t('home.emptyInstalled')}
                          </div>
                        ) : (
                          filtered.map((v) => (
                            <VersionOption
                              key={v.id}
                              v={v}
                              active={v.id === versionId}
                              onSelect={() => {
                                setVersionId(v.id)
                                setPickerOpen(false)
                                setSearch('')
                              }}
                            />
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {/* 直接进入当前选中版本的管理页（模组 / 资源 / 存档 / 设置） */}
              <Button
                size="sm"
                icon="settings"
                className="shrink-0 whitespace-nowrap"
                disabled={!versionId}
                onClick={() => versionId && onManage?.(versionId)}
              >
                {t('home.manage')}
              </Button>
            </div>
          </div>

          <div className="mem-allocation">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="headline">{t('home.memoryAlloc')}</span>
              <div className="ms-auto flex items-center gap-2">
                <span className="mem-value">{gb(memory)} <span>GB</span></span>
                {memInfo && (
                  <Button size="sm" disabled={insufficient} onClick={autoMemory}>
                    {t('home.auto')}
                  </Button>
                )}
              </div>
            </div>

            {/* 图例与滑块共用主题色。拖动提示借用图例所在行，避免遮住上方的自动按钮。 */}
            <div className="mem-control" data-dragging={dragging}>
              <div
                role="slider"
                tabIndex={insufficient ? -1 : 0}
                aria-disabled={insufficient}
                aria-label={t('home.memoryAlloc')}
                aria-valuemin={Math.min(1024, memory)}
                aria-valuemax={Math.max(memMax, memory)}
                aria-valuenow={memory}
                aria-valuetext={t('home.memReserved', { n: gb(memory) })}
                data-motion={drag ? 'direct' : memMotion}
                data-pressed={!!drag}
                style={barStyle}
                onPointerDown={onBarPointerDown}
                onPointerMove={onBarPointerMove}
                onPointerUp={onBarPointerUp}
                onPointerCancel={onBarPointerUp}
                onLostPointerCapture={onBarPointerUp}
                onKeyDown={onBarKeyDown}
                className="mem-bar select-none"
              >
                <div className="mem-bar-track" aria-hidden="true">
                  <div className="mem-bar-used" />
                  <div className="mem-bar-reserved" />
                </div>
                <span className="mem-bar-thumb" aria-hidden="true" />
                <span className="mem-tip" aria-hidden="true">{gb(memory)} GB</span>
              </div>

              <div className="mem-legend">
                {memInfo && <span className="mem-used" title={t('home.memUsedTotal', { used: gb(memInfo.used), total: gb(memInfo.total) })}>
                  {t('home.memUsed', { n: gb(memInfo.used) })}
                </span>}
                <span className="mem-reserved">{t('home.memReserved', { n: gb(memory) })}</span>
                {memInfo && <span className="mem-remaining">
                  {t('home.memRemaining', { n: gb(Math.max(0, memInfo.free - memory)) })}
                </span>}
              </div>
              {insufficient && <p className="caption">{t('home.memLow')}</p>}
            </div>
          </div>

          <div className="mt-auto">
            {busy && (
              <div className="mb-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="headline">{launchStage(t, launchState)}</span>
                  <span className="chip">{launchState === 'starting' ? '…' : `${progressPercent}%`}</span>
                </div>
                <ProgressBar percent={progressPercent} />
                {launchState === 'downloading' && download && (
                  <div className="caption mt-1.5 truncate">{download.task}</div>
                )}
              </div>
            )}
            {!selectedAccount && (
              <div className="glass-soft mb-3 flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[13px]">
                <Icon name="user" size={16} />
                {t('home.loginFirst')}
              </div>
            )}
            {preparing && LAUNCH_CANCEL_SUPPORTED ? (
              <Button variant="danger" icon="stop" size="lg" className="w-full rounded-2xl" onClick={stopLaunch}>
                {t('home.cancelLaunch')}
              </Button>
            ) : preparing ? (
              // 移动端后端不支持中途停止：保持启动按钮但禁用，避免点了必然报错。
              <Button
                variant="primary"
                icon="play"
                size="lg"
                className="w-full rounded-2xl text-[16px]"
                disabled
              >
                {t('home.launchMinecraft')}
              </Button>
            ) : running ? (
              <Button variant="danger" icon="stop" size="lg" className="w-full rounded-2xl" onClick={stopLaunch}>
                {t('home.stopGame')}
              </Button>
            ) : (
              <Button
                variant="primary"
                icon="play"
                size="lg"
                className="w-full rounded-2xl text-[16px]"
                disabled={!selectedAccount || !versionId}
                onClick={handleLaunch}
              >
                {t('home.launchMinecraft')}
              </Button>
            )}
          </div>
        </div>

        {/* Right: 3D 玩家模型（仅正版 / 第三方）+ 调试控制台（仅 Debug 模式） */}
        {(showModel || settings.debugMode) && (
          <div className="flex min-h-0 flex-col gap-5">
            {showModel && (
              <div className="launch-model glass flex min-h-0 flex-1 items-center justify-center rounded-[28px] p-5">
                <Suspense fallback={null}>
                  <PlayerModel3D
                    name={selectedAccount?.name}
                    uuid={selectedAccount?.id}
                    skinUrl={selectedAccount?.skinUrl}
                    capeUrl={selectedAccount?.capeUrl}
                    authType={selectedAccount?.authType}
                    yggdrasilServer={selectedAccount?.yggdrasilServer}
                    skinModel={selectedAccount?.skinModel}
                    size={200}
                  />
                </Suspense>
              </div>
            )}
            {settings.debugMode && (
              <div className="glass flex min-h-0 flex-1 flex-col rounded-[28px] p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="headline">{t('home.launchLog')}</span>
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-2 w-2 rounded-full"
                style={{
                  background:
                    launchState === 'running'
                      ? 'var(--fill-success)'
                      : launchState === 'error'
                        ? 'var(--fill-danger)'
                        : 'var(--text-tertiary)'
                }}
              />
              <span className="caption">{statusLabel(t, launchState)}</span>
            </div>
          </div>
          <div
            ref={logRef}
            className="selectable min-h-0 flex-1 overflow-y-auto rounded-2xl p-3 font-mono text-[12px] leading-relaxed"
            style={{ background: 'rgba(0,0,0,0.28)', color: 'rgba(255,255,255,0.82)' }}
          >
            {launchLog.length === 0 ? (
              <div className="opacity-40">{t('home.consoleEmpty')}</div>
            ) : (
              launchLog.map((line, i) => <div key={i} className="whitespace-pre-wrap break-all">{line}</div>)
            )}
          </div>
          {download && (
            <div className="mt-3 shrink-0">
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="truncate">{download.task}</span>
                <span className="opacity-60">{download.percent}%</span>
              </div>
              <ProgressBar percent={download.percent} />
            </div>
          )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function statusLabel(t: TFunction, s: string | null): string {
  switch (s) {
    case 'starting':
      return t('home.status.starting')
    case 'downloading':
      return t('home.status.downloading')
    case 'launching':
      return t('home.status.launching')
    case 'running':
      return t('home.status.running')
    case 'exited':
      return t('home.status.exited')
    case 'error':
      return t('home.status.error')
    default:
      return t('home.status.idle')
  }
}

/** PCL 风格启动进度的阶段标题。 */
function launchStage(t: TFunction, s: string | null): string {
  switch (s) {
    case 'starting':
      return t('home.stage.starting')
    case 'downloading':
      return t('home.stage.downloading')
    case 'launching':
      return t('home.stage.launching')
    case 'running':
      return t('home.stage.running')
    case 'exited':
      return t('home.stage.exited')
    case 'error':
      return t('home.stage.error')
    default:
      return t('home.stage.default')
  }
}

function VersionOption({
  v,
  active,
  onSelect
}: {
  v: InstalledVersion
  active: boolean
  onSelect: () => void
}): JSX.Element {
  const { t } = useApp()
  return (
    <button
      onClick={onSelect}
      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left no-drag"
      style={{ background: active ? 'var(--fill-secondary)' : 'transparent' }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = 'var(--fill-secondary)'
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = 'transparent'
      }}
    >
      <span className="truncate text-[13px] font-medium">{v.id}</span>
      <span className="chip">{loaderLabel(v.loader, t)}</span>
    </button>
  )
}

function loaderLabel(loader: string | null, t: TFunction): string {
  if (!loader) return t('home.vanilla')
  return loader.charAt(0).toUpperCase() + loader.slice(1)
}

/** MB -> GB，保留一位小数。 */
function gb(mb: number): string {
  return (Math.round((mb / 1024) * 10) / 10).toFixed(1)
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.max(0, (part / total) * 100))
}
