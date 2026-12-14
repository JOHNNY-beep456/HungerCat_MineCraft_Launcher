import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type { DownloadProgress, LaunchEvent, LaunchOptions, LaunchState, ModpackOrigin, ModpackProbe } from '@shared/types'
import { diagnoseLaunch, type LaunchReport } from './launch-diagnosis'
import { autoFillLaunchDependencies } from './pages/shared/mod-dependencies'
import { activeGameDir, useApp } from './store'

/**
 * 当前平台是否具备完整的游戏运行时（JVM + LWJGL + 图形与输入栈）。
 *
 * Android 版随包分发 bionic 编译的 Java 17 与 LWJGL for Android（gl4es 转发 GL），
 * 由应用进程内创建 JVM，因此可以真正启动游戏；iOS 仍没有这套运行时，
 * 在「点击启动」这一层就拦下并给出可读说明，不让流程走到后端才抛技术性错误。
 * 这里直接读 `window.api.platform`，避免为一次判断把整个 Tauri 桥接静态拉进首屏包
 * （`main.tsx` 是按需动态导入桥接的）。
 */
const NATIVE_GAME_SUPPORTED = window.api?.platform !== 'ios'

/**
 * 启动准备阶段能否取消。
 *
 * 后端 `launch:stop` 对 Android 的进程内 JVM 明确返回「暂不支持中途停止」，所以在手机上
 * 不提供「取消启动」，避免按钮点下去必失败；桌面的准备阶段可以安全取消（只撤票据、还没派发进程）。
 */
export const LAUNCH_CANCEL_SUPPORTED = window.api?.platform !== 'android' && window.api?.platform !== 'ios'

/**
 * 后端在「用户主动取消」时返回的文案判定。
 *
 * 覆盖 `游戏启动已取消`、`游戏启动已取消或重复派发` 与目录锁的 `操作已取消`。
 * 取消是正常路径：不进入错误诊断，否则用户点一次「取消」就会收到一份「启动失败」报告。
 */
function isCancelMessage(message: string): boolean {
  const text = message.toLowerCase()
  return text.includes('取消') || text.includes('cancel')
}

/**
 * 在本地诊断报告之上，按设置追加 AI 分析。
 *
 * 设计要点：
 *   · **只补不改**——本地规则（`diagnoseLaunch`）命中的结论与建议始终保留，
 *     AI 的补充另起一段，即使 AI 说错也不会覆盖掉可靠的离线结论；
 *   · 全链路静默失败——未配置 / 断网 / 用户关了开关时，报告照常可用；
 *   · 不阻塞界面——调用方先渲染本地报告，本函数在后台把结果 patch 进去。
 *
 * @param local 本地规则生成的报告
 * @param patch 把补充内容合并回报告的回调（只在拿到非空分析时调用）
 */
async function appendAiAnalysis(local: LaunchReport, patch: (next: Partial<LaunchReport>) => void): Promise<void> {
  try {
    const s = await window.api.settings.get()
    if (!s.aiEnabled || !s.aiAutoAnalyzeErrors) return
    const payload = [
      `结论：${local.summary}`,
      local.advice ? `已有建议：${local.advice}` : '',
      `关键错误：${local.detail}`,
      '',
      '【完整错误 / 日志】',
      local.raw.slice(0, 4000)
    ]
      .filter(Boolean)
      .join('\n')
    const r = await window.api.ai.analyzeError(payload)
    if (!r.ok || !r.text.trim()) return
    patch({ advice: `${local.advice ? `${local.advice}\n\n` : ''}【AI 分析】\n${r.text.trim()}` })
  } catch {
    // AI 不可用（未配置 / 断网）时静默跳过：本地报告已经可用。
  }
}

interface RuntimeState {
  download: DownloadProgress | null
  /** 并发下载任务列表 */
  downloads: DownloadProgress[]
  launchState: LaunchState | null
  launchLog: string[]
  launchPid: number | null
  /** 启动异常诊断报告：非空时界面弹窗展示（可关闭）。 */
  launchReport: LaunchReport | null
  /** 是否正在分析启动错误：为真时界面以非侵入式方式显示「错误分析中…」。 */
  analyzingReport: boolean
  busy: boolean
  installingId: string | null
  /** Non-null when a Java version mismatch is waiting for the user's decision. */
  javaPrompt: { required: number } | null
  /** 当前平台不具备游戏运行时（Android/iOS）时为真：界面弹出说明而不是启动。 */
  platformBlocked: boolean
  /** 关闭「当前平台暂不支持启动」说明。 */
  dismissPlatformBlocked: () => void
  /** 下载光球动画的起点（屏幕坐标） */
  flyFrom: { x: number; y: number; key: number } | null
  /**
   * 已下载并解析完、等待用户确认实例名的整合包。
   *
   * 放在全局而不是「资源下载」页组件里：整合包的下载 + 解析动辄几十秒，用户很可能
   * 中途切到别的页面；状态挂在页面组件上会随卸载一起丢掉，下载完成后弹窗再也不出现。
   */
  modpackPending: { temp: string; probe: ModpackProbe; origin?: ModpackPendingOrigin } | null
  triggerFly: (x: number, y: number) => void
  installVersion: (id: string, dirId?: string) => Promise<void>
  cancelDownload: () => void
  /** 只取消单个下载任务（按 taskId），不影响其它并行任务。 */
  cancelTask: (taskId: string) => void
  launch: (opts: LaunchOptions) => Promise<void>
  stopLaunch: () => void
  clearLog: () => void
  installJavaAndLaunch: () => Promise<void>
  cancelJavaPrompt: () => void
  /** 关闭启动异常报告弹窗。 */
  dismissLaunchReport: () => void
  /** 整合包下载 + 解析完成后登记待导入项（弹窗由 Shell 层的 ModpackImportDialog 呈现）。 */
  beginModpackImport: (temp: string, probe: ModpackProbe, origin?: ModpackPendingOrigin) => void
  /** 关闭 / 取消整合包导入。 */
  clearModpackPending: () => void
}

const RuntimeContext = createContext<RuntimeState | null>(null)

/**
 * 启动阶段的**轻量**投影：只含「哪个实例」与「准备/运行」，不随下载进度刷新。
 *
 * 实例列表等大列表原先只订阅 `RuntimeActions`（引用稳定）就是为了避免 80ms 级进度事件
 * 让整页重渲染；但它们又需要知道「现在正在启动哪个实例」来把启动按钮换成取消、禁用其它入口。
 * 单独一个上下文只在启动状态切换时变化，两边诉求都能满足。
 */
export interface LaunchGate {
  /** 本次启动的实例 id；空闲时为 null。 */
  versionId: string | null
  /** `preparing` = 进程派发前（starting / downloading / launching）；`running` = 游戏已运行。 */
  phase: 'preparing' | 'running' | null
}

const LaunchGateContext = createContext<LaunchGate>({ versionId: null, phase: null })

export function useLaunchGate(): LaunchGate {
  return useContext(LaunchGateContext)
}

/** 待导入整合包的来源：持久化的项目/版本 + 本次导入的建议目录与基础名（不落盘）。 */
export type ModpackPendingOrigin = ModpackOrigin & { dirId?: string; baseName?: string }

/**
 * 仅包含「稳定」动作回调（引用在正常运行期间不变），供仅需触发动作的大列表页
 * （资源下载 / 实例列表）订阅。这样下载进度的 80ms 级状态刷新不会让这些整页
 * 重新渲染，降低滚动列表的渲染压力。
 */
interface RuntimeActions {
  triggerFly: (x: number, y: number) => void
  installVersion: (id: string, dirId?: string) => Promise<void>
  cancelDownload: () => void
  /** 只取消单个下载任务（按 taskId），不影响其它并行任务。 */
  cancelTask: (taskId: string) => void
  launch: (opts: LaunchOptions) => Promise<void>
  stopLaunch: () => void
  clearLog: () => void
  /** 关闭「当前平台暂不支持启动」说明。 */
  dismissPlatformBlocked: () => void
  installJavaAndLaunch: () => Promise<void>
  cancelJavaPrompt: () => void
  /** 关闭启动异常报告弹窗。 */
  dismissLaunchReport: () => void
  /** 整合包下载 + 解析完成后登记待导入项（弹窗由 Shell 层的 ModpackImportDialog 呈现）。 */
  beginModpackImport: (temp: string, probe: ModpackProbe, origin?: ModpackPendingOrigin) => void
  /** 关闭 / 取消整合包导入。 */
  clearModpackPending: () => void
}

const RuntimeActionsContext = createContext<RuntimeActions | null>(null)

export function RuntimeProvider({ children }: { children: ReactNode }): JSX.Element {
  // 启动游戏后自动跳转到「启动游戏」页：由这里发起全局导航请求，最外层 Shell 消费。
  const { requestNavigate, settings, selectedAccount } = useApp()
  const [downloads, setDownloads] = useState<DownloadProgress[]>([])
  const [launchState, setLaunchState] = useState<LaunchState | null>(null)
  const [launchLog, setLaunchLog] = useState<string[]>([])
  const [launchPid, setLaunchPid] = useState<number | null>(null)
  const [launchReport, setLaunchReport] = useState<LaunchReport | null>(null)
  /** 是否正在分析启动错误（用于非侵入式显示「错误分析中…」）。 */
  const [analyzingReport, setAnalyzingReport] = useState(false)
  /** 启动日志的最新快照：onEvent 闭包内需读取最新值做诊断，故用 ref 而非 state。 */
  const launchLogRef = useRef<string[]>([])
  /** 「错误分析中」提示的定时器：延迟一帧再计算报告，让提示先绘制出来。 */
  const analyzeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [busy, setBusy] = useState(false)
  const [installingId, setInstallingId] = useState<string | null>(null)
  const [javaPrompt, setJavaPrompt] = useState<{ required: number } | null>(null)
  /** 移动端点击启动时的说明弹窗；桌面平台永远不会置真。 */
  const [platformBlocked, setPlatformBlocked] = useState(false)
  const [modpackPending, setModpackPending] = useState<{ temp: string; probe: ModpackProbe; origin?: ModpackPendingOrigin } | null>(null)
  const [flyFrom, setFlyFrom] = useState<{ x: number; y: number; key: number } | null>(null)
  const pendingLaunchRef = useRef<LaunchOptions | null>(null)
  /** 本次启动的实例 id：给实例列表/管理页判断「取消哪个启动」。 */
  const [launchingVersionId, setLaunchingVersionId] = useState<string | null>(null)
  /**
   * 启动流程的同步守卫：`busy` 要等下一次渲染才生效，快速连点会在同一个事件循环里
   * 通过两次检查；这里用 ref 在第一次点击时就占位，结束后由事件回调 / 停止确认释放。
   */
  const launchActiveRef = useRef(false)

  const download = useMemo(() => (downloads.length > 0 ? downloads[downloads.length - 1] : null), [downloads])

  useEffect(() => {
    // 下载进度事件频率极高（每个网络分块都会触发），直接逐条 setState 会让整个
    // RuntimeContext 的高频重渲染拖慢 UI。这里把中间进度合并、节流到约 80ms 刷新
    // 一次；done 事件仍即时处理，保证完成状态与光球动画不延迟。
    const pendingProgress = new Map<string, DownloadProgress>()
    let flushTimer: ReturnType<typeof setTimeout> | null = null

    const flushProgress = (): void => {
      flushTimer = null
      if (pendingProgress.size === 0) return
      const batch = new Map(pendingProgress)
      pendingProgress.clear()
      setDownloads((prev) => {
        const keep = prev.filter((t) => !batch.has(t.taskId ?? 'main'))
        return [...keep, ...batch.values()]
      })
    }

    const offDownload = window.api.download.onProgress((p) => {
      const id = p.taskId ?? 'main'
      if (p.phase === 'done') {
        pendingProgress.delete(id)
        // done 即时移除该任务条目（含合并中的批次），保证光球 / 进度条不残留。
        setDownloads((prev) => prev.filter((t) => (t.taskId ?? 'main') !== id))
        if (id === 'main') setInstallingId(null)
        return
      }
      const firstForId = !pendingProgress.has(id)
      pendingProgress.set(id, p)
      if (flushTimer == null) {
        // 首个进度立即落库（firstForId 用 0 延迟的下一个宏任务），让光球几乎无延迟出现；
        // 后续高频进度仍走 80ms 合并节流，避免拖慢高频重渲染。
        flushTimer = setTimeout(flushProgress, firstForId ? 0 : 80)
      }
    })
    const offLaunch = window.api.launch.onEvent((e: LaunchEvent) => {
      // 纯日志事件（只有 log、无 state）不改变状态：状态只由生命周期事件驱动，
      // 避免每来一行游戏输出都把状态刷回「运行中」。
      if (e.state) {
        if (e.state === 'running') {
          if (e.pid) setLaunchPid(e.pid)
          setLaunchState('running')
        } else {
          setLaunchState(e.state)
        }
      }
      const log = e.log
      if (log) {
        launchLogRef.current = [...launchLogRef.current, log]
        setLaunchLog(launchLogRef.current)
      }
      if (e.state === 'exited' || e.state === 'error') {
        setBusy(false)
        setLaunchPid(null)
        // 一次启动已经收尾（无论正常退出、失败还是被取消）：释放防连点守卫。
        launchActiveRef.current = false
        setLaunchingVersionId(null)
        // 游戏退出后 AI 浮层不再需要，收起（有大厅时仍由联机 HUD 驱动）。
        void window.api.ai.setHudActive(false)
        // 用户主动取消属于正常路径：把状态落成 exited，不生成「启动失败」报告。
        const cancelled = e.state === 'error' && isCancelMessage(e.error ?? '')
        if (cancelled) setLaunchState('exited')
        // 启动失败 / 非正常退出：先非侵入式提示「错误分析中…」，再按关键词分析日志
        // 生成可读报告；未能识别时报告里仍保留原始错误内容，直接输出给用户。
        if (!cancelled && (e.state === 'error' || (e.exitCode !== undefined && e.exitCode !== 0))) {
          const logs = launchLogRef.current
          const error = e.error
          const exitCode = e.exitCode
          setAnalyzingReport(true)
          if (analyzeTimerRef.current != null) clearTimeout(analyzeTimerRef.current)
          // 延后到下一帧再计算：同步计算会与提示同一帧提交，用户看不到「分析中」。
          analyzeTimerRef.current = setTimeout(() => {
            analyzeTimerRef.current = null
            const local = diagnoseLaunch(logs, error, exitCode)
            setLaunchReport(local)
            void appendAiAnalysis(local, (patch) => setLaunchReport((prev) => (prev ? { ...prev, ...patch } : prev)))
            setAnalyzingReport(false)
          }, 0)
        }
      }
    })
    return () => {
      if (flushTimer != null) clearTimeout(flushTimer)
      if (analyzeTimerRef.current != null) clearTimeout(analyzeTimerRef.current)
      offDownload()
      offLaunch()
    }
  }, [])

  const installVersion = useCallback(async (id: string, dirId?: string) => {
    setBusy(true)
    setInstallingId(id)
    try {
      await window.api.download.install(id, dirId)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.includes('下载已取消')) {
        setLaunchState('error')
        setLaunchLog([msg])
        // 安装失败与启动失败走同一条分析链路：本地规则先给结论，AI 再补充。
        const local = diagnoseLaunch([msg], msg, undefined)
        setLaunchReport(local)
        void appendAiAnalysis(local, (patch) =>
          setLaunchReport((prev) => (prev ? { ...prev, ...patch } : prev))
        )
      }
    } finally {
      setBusy(false)
      setInstallingId(null)
      setDownloads((prev) => prev.filter((t) => (t.taskId ?? 'main') !== id))
    }
  }, [])

  const cancelDownload = useCallback(() => {
    void window.api.download.cancel()
  }, [])

  /** 只取消单个下载任务（按 taskId），不影响其它并行任务。 */
  const cancelTask = useCallback((taskId: string) => {
    void window.api.download.cancel(taskId)
    // 先在 UI 上即时移除；主进程随后也会补一条 done，两者幂等。
    setDownloads((prev) => prev.filter((t) => (t.taskId ?? 'main') !== taskId))
  }, [])

  const doLaunch = useCallback(
    async (opts: LaunchOptions) => {
      // 无论从哪个界面发起启动，都先跳到「启动游戏」页，让用户看到启动进度与结果。
      requestNavigate('home')
      setBusy(true)
      launchLogRef.current = []
      setLaunchReport(null)
      setAnalyzingReport(false)
      setLaunchLog([])
      setLaunchState('starting')
      setLaunchPid(null)
      setDownloads([])
      try {
        const { pid } = await window.api.launch.start(opts)
        setLaunchPid(pid || null)
        // 进游戏了：让 AI 浮层可以显示（有大厅时联机 HUD 也在这扇窗里）。
        void window.api.ai.setHudActive(true)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        // 用户点了「取消启动」：落成 exited，不当作启动失败（否则会弹一份误报的诊断）。
        if (isCancelMessage(message)) {
          setLaunchState('exited')
          setLaunchLog([message])
          setBusy(false)
          launchActiveRef.current = false
          setLaunchingVersionId(null)
        } else {
          setLaunchState('error')
          setLaunchLog([message])
          setBusy(false)
        }
      } finally {
        // 启动时的补全下载完成后（无论成功、失败还是取消），清理该版本的进度条目，
        // 避免「进度」页 / 控制台在下载结束后仍残留进度条。
        setDownloads((prev) => prev.filter((t) => (t.taskId ?? 'main') !== opts.versionId))
      }
    },
    [requestNavigate]
  )

  const launch = useCallback(
    async (opts: LaunchOptions) => {
      // iOS 没有可执行的 JVM：先给出可读说明，不进入「检查 Java → 启动」流程。
      if (!NATIVE_GAME_SUPPORTED) {
        setPlatformBlocked(true)
        return
      }
      // 启动流程进行中（含进程派发前的准备阶段）：忽略后续触发。
      // 此时界面上的按钮已经换成「取消启动」，这里只兜住键盘 / AI / 快速连续点击等旁路。
      if (launchActiveRef.current) return
      launchActiveRef.current = true
      setLaunchingVersionId(opts.versionId)
      try {
        const check = await window.api.java.check(opts.versionId)
        if (!check.compatible) {
          pendingLaunchRef.current = opts
          setJavaPrompt({ required: check.required })
          return
        }
      } catch {
        /* fall through — the main process will surface any Java error */
      }
      // 启动前自动补齐缺失前置（仅对有 Modrinth 来源的已装模组生效）；失败不阻断启动。
      await autoFillLaunchDependencies(opts.versionId)
      await doLaunch(opts)
    },
    [doLaunch]
  )

  /**
   * AI 工具「启动实例」的落点。
   *
   * 主进程不自己跑启动流程（账号刷新 / Java 选择 / 进度事件都在渲染层），
   * 只发一条 `ai:launchRequest`，这里按「用户点启动」完全一样的路径发起，
   * 于是 AI 启动与手动启动的行为、界面反馈天然一致。
   */
  useEffect(() => {
    return window.api.ai.onLaunchRequest((versionId) => {
      if (!selectedAccount) return
      void launch({
        versionId,
        accountId: selectedAccount.id,
        gameDir: activeGameDir(settings),
        memoryMb: settings.memoryMb
      })
    })
  }, [launch, selectedAccount, settings])

  const installJavaAndLaunch = useCallback(async () => {
    const prompt = javaPrompt
    const opts = pendingLaunchRef.current
    if (!prompt || !opts) return
    // iOS 装不了也跑不了 Java：收起引导并改为平台说明，避免把后端边界当安装失败展示。
    if (!NATIVE_GAME_SUPPORTED) {
      pendingLaunchRef.current = null
      setJavaPrompt(null)
      setPlatformBlocked(true)
      return
    }
    setJavaPrompt(null)
    pendingLaunchRef.current = null
    // 这条路径跳过了 `launch`，守卫与实例 id 要在这里补上（准备阶段同样显示「取消启动」）。
    launchActiveRef.current = true
    setLaunchingVersionId(opts.versionId)
    setBusy(true)
    launchLogRef.current = []
    setLaunchReport(null)
    setAnalyzingReport(false)
    setLaunchLog([])
    setLaunchState('starting')
    try {
      const path = await window.api.java.install(prompt.required)
      await doLaunch({ ...opts, javaPath: path })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      launchActiveRef.current = false
      setLaunchingVersionId(null)
      if (isCancelMessage(message)) {
        setLaunchState('exited')
        setLaunchLog([message])
        setBusy(false)
      } else {
        setLaunchState('error')
        setLaunchLog([message])
        setBusy(false)
      }
    }
  }, [javaPrompt, doLaunch])

  const cancelJavaPrompt = useCallback(() => {
    pendingLaunchRef.current = null
    // 用户收起了 Java 引导：本次启动没有继续，释放防连点守卫，按钮回到「启动」。
    launchActiveRef.current = false
    setLaunchingVersionId(null)
    setJavaPrompt(null)
  }, [])

  const dismissPlatformBlocked = useCallback(() => setPlatformBlocked(false), [])

  const stopLaunch = useCallback(() => {
    // 准备阶段点「取消启动」与运行中点「停止游戏」走同一条通道：后端 `launch:stop`
    // 会先撤启动票据并等其收尾，再停进程。等它确认后再释放本地守卫，避免按钮
    // 在取消尚未完成时又变回「启动」而被连点。
    void window.api.launch.stop().then(() => {
      launchActiveRef.current = false
      setLaunchingVersionId(null)
      // 准备阶段被取消：直接回到空闲；运行中的收尾仍由 `exited` 事件负责。
      setLaunchState((prev) =>
        prev === 'starting' || prev === 'downloading' || prev === 'launching' ? 'exited' : prev
      )
      setBusy(false)
    }).catch(() => {
      /* 超时 / 失败保留现状：真实结果仍由 launch:event 决定，不能伪报已停止 */
    })
  }, [])

  const clearLog = useCallback(() => setLaunchLog([]), [])
  const dismissLaunchReport = useCallback(() => setLaunchReport(null), [])
  const beginModpackImport = useCallback((temp: string, probe: ModpackProbe, origin?: ModpackPendingOrigin) => setModpackPending({ temp, probe, origin }), [])
  const clearModpackPending = useCallback(() => setModpackPending(null), [])

  const triggerFly = useCallback((x: number, y: number) => {
    setFlyFrom({ x, y, key: Date.now() })
  }, [])

  const actions = useMemo<RuntimeActions>(
    () => ({
      triggerFly,
      installVersion,
      cancelDownload,
      cancelTask,
      launch,
      stopLaunch,
      clearLog,
      dismissPlatformBlocked,
      installJavaAndLaunch,
      cancelJavaPrompt,
      dismissLaunchReport,
      beginModpackImport,
      clearModpackPending
    }),
    [triggerFly, installVersion, cancelDownload, cancelTask, launch, stopLaunch, clearLog, dismissPlatformBlocked, installJavaAndLaunch, cancelJavaPrompt, dismissLaunchReport, beginModpackImport, clearModpackPending]
  )

  const value = useMemo<RuntimeState>(
    () => ({
      download,
      downloads,
      launchState,
      launchLog,
      launchPid,
      launchReport,
      analyzingReport,
      busy,
      installingId,
      javaPrompt,
      platformBlocked,
      flyFrom,
      modpackPending,
      ...actions
    }),
    [download, downloads, launchState, launchLog, launchPid, launchReport, analyzingReport, busy, installingId, javaPrompt, platformBlocked, flyFrom, modpackPending, actions]
  )

  // 只随启动阶段切换的轻量投影：实例列表订阅它不会吃到 80ms 级下载进度。
  // `busy` 参与判断：仅打开「安装 Java」引导（还没真正开始准备）时仍算空闲，列表保持可点。
  const gate = useMemo<LaunchGate>(
    () => ({
      versionId: launchingVersionId,
      phase: launchingVersionId && busy ? (launchState === 'running' ? 'running' : 'preparing') : null
    }),
    [launchingVersionId, launchState, busy]
  )

  return (
    <LaunchGateContext.Provider value={gate}>
      <RuntimeActionsContext.Provider value={actions}>
        <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>
      </RuntimeActionsContext.Provider>
    </LaunchGateContext.Provider>
  )
}

export function useRuntime(): RuntimeState {
  const ctx = useContext(RuntimeContext)
  if (!ctx) throw new Error('useRuntime must be used within RuntimeProvider')
  return ctx
}

export function useRuntimeActions(): RuntimeActions {
  const ctx = useContext(RuntimeActionsContext)
  if (!ctx) throw new Error('useRuntimeActions must be used within RuntimeProvider')
  return ctx
}
