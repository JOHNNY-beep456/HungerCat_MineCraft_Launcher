import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { isTauri } from '@tauri-apps/api/core'
import type { AgreementStatus, Announcement, HomepageUpdate, LauncherSettings, MinecraftAccount, UpdateInfo, VersionDir } from '@shared/types'
import { customBackgroundCss, defaultSettings, isFixedDarkSkin, skinTakesOver } from '@shared/settings'
import { useWallpaperUrl, detectWallpaperTone } from './wallpaper'
import { runWhenIdle } from './startup'
import { selectPendingAnnouncements, seenPatch } from './announcement'
import { createTranslator, isLocale, prepareLocale, type Locale, type TFunction } from './i18n'
import { setBackendLanguage } from '@shared/backend-text'

/**
 * 「当前设置」是否已满足协议要求（用于实时判断同意弹窗是否还需要显示）。
 *
 * 判定口径与主进程 agreementStatus 保持一致：
 *   · 有协议版本 → 记录的版本指纹相同即视为已同意；
 *   · 无版本（本地模式 / 服务端未公布）→ 记录过同意时间即可。
 * 另兼容一种情况：玩家在协议正文加载完成前就点了同意（此时版本指纹只能记空串），
 * 之后核对结果回来不应让弹窗「复活」，故「同意过但没记版本」也算已同意。
 */
function agreementSatisfied(s: LauncherSettings | null, st: AgreementStatus | null): boolean {
  if (!s) return false
  if (st?.version) {
    return s.agreementAcceptedVersion === st.version || (s.agreementAcceptedAt > 0 && !s.agreementAcceptedVersion)
  }
  return s.agreementAcceptedAt > 0
}

/**
 * 自定义主页运行时被安全策略拦截时的全屏提示。
 *
 * 由主页宿主在命中「删除 / 修改文件、格式化、伪装代码」时抛出，渲染在最外层，
 * 覆盖整个启动器界面（含 Win10 桌面模式）。
 */
export interface SecurityAlert {
  /** 被拦截并封锁的脚本标识。 */
  homepageId: string
  /** 命中的危险行为（一句话）。 */
  reason: string
  /** 更详细的上下文：哪个元素 / 哪条指令。 */
  detail: string
}

interface AppState {
  ready: boolean
  settings: LauncherSettings
  /** 当前界面语言（由 settings.language 解析而来）。 */
  locale: Locale
  /** 翻译函数：按当前语言取词，缺失回落简体中文。 */
  t: TFunction
  accounts: MinecraftAccount[]
  selectedAccount: MinecraftAccount | null
  theme: 'light' | 'dark'
  /**
   * 界面**实际呈现**的明暗（生效值）。
   *
   * 与 theme 的区别：theme 是「外观 → 主题」的全局设置；GitHub（Primer）皮肤的
   * 配色子主题**独立于**明暗设置，可以在「主题 = 浅色」下选 Dark / Dark dimmed /
   * Dark High Contrast。所以凡是「按明暗决定画什么」的逻辑都该读这个，而不是 theme ——
   * 否则会出现「启动器深色、内容浅色」的割裂（自定义主页就踩过这个坑：
   * 它的配色完全由 theme.get().mode 决定）。
   */
  effectiveTheme: 'light' | 'dark'
  /** 主页脚本被运行时拦截时的全屏提示；null 表示没有。 */
  securityAlert: SecurityAlert | null
  raiseSecurityAlert: (alert: SecurityAlert) => void
  clearSecurityAlert: () => void
  /** 自实现资源管理器当前打开的目录；null 表示窗口未打开。 */
  fileManagerPath: string | null
  /**
   * 每次「打开」都自增的序号。
   *
   * 只靠 fileManagerPath 不够：桌面模式下用户可能先把窗口最小化、再点同一个入口，
   * 此时路径没变，React 会跳过重渲染，外层收不到「又要打开」这件事，表现就是
   * 「点了没反应 / 打不开」。用序号保证每次调用都能真正驱动外层。
   */
  fileManagerSeq: number
  openFileManager: (path: string) => void
  closeFileManager: () => void
  reloadSettings: () => Promise<void>
  updateSettings: (p: Partial<LauncherSettings>) => Promise<void>
  /** 全局页面跳转请求（含自增 seq）；由最外层 Shell / Win10 桌面消费。 */
  navRequest: { page: string; seq: number } | null
  /** 请求切到指定页面。 */
  requestNavigate: (page: string) => void
  /**
   * 已安装主页脚本的「可更新」列表（每次进入启动器自动检查后填充）。
   * 由主进程比对服务端最新哈希得出；自动检查关闭时保持为空数组。
   */
  homepageUpdates: HomepageUpdate[]
  /** 重新检查主页更新并刷新列表（设置页开关、主页页手动刷新用）。 */
  refreshHomepageUpdates: () => Promise<void>
  /**
   * 启动时自动检查到的新版本启动器信息；非 null 时由外层弹出更新提示。
   * 自动检查关闭 / 无更新 / 服务端不可达时为 null。
   */
  launcherUpdateNotice: UpdateInfo | null
  dismissLauncherUpdateNotice: () => void
  /**
   * 主页安全检测是否由原生（Rust）内核承担：true=原生、false=回退 TS、null=尚未探测。
   * 为 false 时由外层在顶部显示非侵入式提示。
   */
  homepageSecurityNative: boolean | null
  /**
   * 是否需要（重新）同意协议：首次使用，或服务端协议内容发生变化。
   * 由启动时的协议版本核对（agreementStatus）决定；核对完成前按「从未同意」判断。
   */
  needAgreement: boolean
  /** 协议版本核对结果（含正文与版本指纹）；null 表示尚未完成核对。 */
  agreementStatus: AgreementStatus | null
  /** 本次启动要展示的公告（已按展示范围与时机筛选、排序）；空数组表示无。 */
  announcements: Announcement[]
  /** 关闭公告弹窗：把已展示的公告记入 announcementSeen 并清空待展示列表。 */
  dismissAnnouncements: () => Promise<void>
  reloadAccounts: () => Promise<void>
  selectAccount: (id: string) => Promise<void>
  removeAccount: (id: string) => Promise<void>
  /**
   * GitHub（Primer）配色子主题的**临时预览档**（如 'dark-hc'）；null 表示不预览。
   *
   * 设置页的配色预览卡在鼠标悬停 / 键盘聚焦时写入这里，整个界面立即切到那一档，
   * 移开即恢复为 settings.githubStyle。预览只改 DOM 属性、不写设置，
   * 因此不会把用户「只是看一眼」变成真的改了配置。
   */
  githubPreview: string | null
  setGithubPreview: (v: string | null) => void
}

const AppContext = createContext<AppState | null>(null)
const WallpaperContext = createContext('')

/** 设置预览复用已经显示的壁纸；只在皮肤接管背景时单独读取，离开设置页即释放。 */
export function useWallpaperPreview(settings: LauncherSettings): string {
  const active = useContext(WallpaperContext)
  const preview = useWallpaperUrl(skinTakesOver(settings).background ? settings.backgroundImage : '')
  return active || preview
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function systemTheme(): 'light' | 'dark' {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

/**
 * 订阅系统明暗模式：用户在系统里切换浅色/深色时实时更新，
 * 使「跟随系统」能立即切换，而不是只在设置变化时读一次。
 */
function useSystemTheme(): 'light' | 'dark' {
  const [sys, setSys] = useState<'light' | 'dark'>(systemTheme)
  useEffect(() => {
    const mq = window.matchMedia(DARK_QUERY)
    const onChange = (): void => setSys(mq.matches ? 'dark' : 'light')
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return sys
}

export function AppProvider({ children, scope = 'main' }: { children: ReactNode; scope?: 'main' | 'mini' }): JSX.Element {
  // 迷你窗只使用外观和语言；不重复加载账号或运行主窗口的启动检查。
  const mini = scope === 'mini'
  const [settings, setSettings] = useState<LauncherSettings | null>(null)
  const [accounts, setAccounts] = useState<MinecraftAccount[]>([])
  const [selectedAccount, setSelectedAccount] = useState<MinecraftAccount | null>(null)
  const [securityAlert, setSecurityAlert] = useState<SecurityAlert | null>(null)
  const [fileManagerPath, setFileManagerPath] = useState<string | null>(null)
  const [fileManagerSeq, setFileManagerSeq] = useState(0)
  const [githubPreview, setGithubPreview] = useState<string | null>(null)
  /**
   * 全局页面跳转请求：任意组件（如启动流程）可请求切到某个页面，由最外层 Shell /
   * Win10 桌面消费。用自增 seq 保证「请求同一页面多次」也能触发一次导航。
   */
  const [navRequest, setNavRequest] = useState<{ page: string; seq: number } | null>(null)
  const [homepageUpdates, setHomepageUpdates] = useState<HomepageUpdate[]>([])
  const [launcherUpdateNotice, setLauncherUpdateNotice] = useState<UpdateInfo | null>(null)
  /**
   * 主页安全检测是否由原生（Rust）内核承担：true=原生、false=回退 TS、null=尚未探测。
   * 为 false 时顶部给出非侵入式提示（缺原生产物 / 旧版原生库 / 加载失败）。
   */
  const [homepageSecurityNative, setHomepageSecurityNative] = useState<boolean | null>(null)
  /** 协议版本核对结果；null 表示尚未完成核对。 */
  const [agreementStatus, setAgreementStatus] = useState<AgreementStatus | null>(null)
  /** 本次启动要展示的公告。 */
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  // 启动自动检查只跑一次：React 严格模式下 effect 会重复触发，用 ref 兜底。
  const startupCheckStarted = useRef(false)
  // 公告拉取只跑一次（同上，避免严格模式重复请求）。
  const announcementStarted = useRef(false)
  // 首次启动的硬件检测只跑一次：React 严格模式下 effect 会重复触发，用 ref 兜底。
  const hardwareProbeStarted = useRef(false)
  // 主页安全检测引擎探测只跑一次（同上，避免严格模式重复请求）。
  const securityEngineProbeStarted = useRef(false)
  /**
   * 壁纸整体色调（实验性「背景自适应明暗」用）：'light' / 'dark'；未设壁纸、采样失败
   * 或功能关闭时为 null（此时仍由 theme 决定明暗）。
   */
  const [wallpaperTone, setWallpaperTone] = useState<'light' | 'dark' | null>(null)

  const sysTheme = useSystemTheme()
  const theme = useMemo<'light' | 'dark'>(() => {
    if (!settings) return 'dark'
    // 固定深色的皮肤（TUI / 命令行）没有浅色档：明暗设置与壁纸色调都不参与。
    if (isFixedDarkSkin(settings.experimental)) return 'dark'
    // 实验性：开启且已成功采样到壁纸色调时，明暗以壁纸为准。
    if (settings.autoThemeFromWallpaper && wallpaperTone) return wallpaperTone
    return settings.theme === 'system' ? sysTheme : settings.theme
  }, [settings, sysTheme, wallpaperTone])

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme
  }, [theme])

  // 界面语言：由设置驱动，非法值回落简体中文；同步 <html lang> 供无障碍 / 字体选择使用。
  const locale = useMemo<Locale>(
    () => (isLocale(settings?.language) ? settings.language : 'zh-CN'),
    [settings?.language]
  )
  const t = useMemo<TFunction>(() => createTranslator(locale), [locale])
  useEffect(() => {
    document.documentElement.lang = locale
    // 后端文案是「简体 / 繁體 / English」三语并列串，桥接层按这里的语言取段。
    setBackendLanguage(locale)
  }, [locale])

  useEffect(() => {
    const root = document.documentElement
    root.dataset['reducedMotion'] = settings?.reducedMotion ? 'true' : 'false'
  }, [settings?.reducedMotion])

  // 运行模式 → DOM 标记：minimal 直接映射为 data-mode='minimal'，其余（normal / local）不写 data-mode。
  useEffect(() => {
    const root = document.documentElement
    const mode = settings?.mode ?? 'normal'
    root.dataset['mode'] = mode === 'minimal' ? 'minimal' : ''
  }, [settings?.mode])

  // 窗口可见性：最小化 / 被完全遮挡时标记 data-window-hidden，
  // 供 CSS 暂停装饰动画、供页面暂停轮询（重新可见立即恢复）。
  useEffect(() => {
    const root = document.documentElement
    const sync = (): void => {
      root.dataset['windowHidden'] = document.visibilityState === 'hidden' ? 'true' : 'false'
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  // 界面皮肤：由 CSS 侧 [data-skin='…'] 接管材质令牌与控件复位。
  // 注意「实验项 → 皮肤」不是同名映射：默认（off）呈现的是「原毛玻璃」观感，
  // 它对应 CSS 里的 [data-skin='glass']；实验项 mica 才对应基础的 3D 云母（无覆盖规则）。
  // mac = iOS 液态玻璃、material = Material Design 3 风格、github = GitHub（Primer）风格、
  // win10 = Win10 桌面、tui = 命令行（TUI）主题（固定深色，见 @shared/settings 的 FIXED_DARK_SKINS），
  // 均按原值透传到 data-skin。
  //
  // 模糊玻璃复用 glass 皮肤，以 data-frosted 区分表面材质；背景与 mac 完全共用。
  // 极简模式暂时回落默认皮肤，不修改用户保存的主题；绘制前同步标记。
  useLayoutEffect(() => {
    const exp = settings?.experimental ?? 'off'
    const effective = settings?.mode === 'minimal' ? 'off' : exp
    const skin = effective === 'off' || effective === 'frosted' ? 'glass' : effective
    document.documentElement.dataset['skin'] = skin
    document.documentElement.dataset['frosted'] = effective === 'frosted' ? 'on' : 'off'
    // M3 风格类型：只有 Material Design 3 皮肤会读它，其它皮肤下留着也无副作用
    // （CSS 里所有 [data-material=…] 规则都限定在 [data-skin='material'] 下）。
    document.documentElement.dataset['material'] = settings?.materialStyle ?? 'you'
    // GitHub 配色选择器当前选中的原始值（含 system），供设置页高亮用；
    // 实际生效的那一档写在 data-gh-theme 上。
    document.documentElement.dataset['github'] = settings?.githubStyle ?? 'system'
  }, [settings?.experimental, settings?.mode, settings?.materialStyle, settings?.githubStyle])

  /**
   * GitHub（Primer）实际生效的配色档。
   *
   * 取值优先级：预览档（悬停预览）> 设置项。`system` 在这里解析成具体的
   * light / dark（跟随外观里的主题设置）；其余子主题一律按自己那一档，与 Primer
   * 「子主题独立于明暗设置」的做法一致。
   *
   * 解析只做一次，写 DOM 与算「生效明暗」两处共用 —— 两者一旦各算一遍就可能
   * 走偏，出现「界面是深色、却按浅色算」的割裂。
   */
  const ghScheme = useMemo(() => {
    const style = githubPreview ?? settings?.githubStyle ?? 'system'
    return style === 'system' ? (theme === 'dark' ? 'dark' : 'light') : style
  }, [githubPreview, settings?.githubStyle, theme])

  /**
   * 五套令牌各自挂在 [data-gh-theme='…'] 下，所以预览与应用写的是**同一个属性**，
   * 不需要任何额外的预览专用 CSS。
   */
  useEffect(() => {
    document.documentElement.dataset['ghTheme'] = ghScheme
  }, [ghScheme])

  /**
   * 界面**实际呈现**的明暗。与 theme（外观 → 主题的全局设置）可能不同：
   * GitHub（Primer）皮肤的配色子主题独立于明暗设置，用户完全可以在「主题 = 浅色」
   * 下选 Dark / Dark dimmed / Dark High Contrast。此时界面 CSS 令牌全是深色，
   * 若下游仍按 theme 判断明暗，就会出现「深色启动器 + 浅色内容」的割裂。
   */
  const effectiveTheme: 'light' | 'dark' = useMemo(() => {
    if (settings?.experimental !== 'github') return theme
    return ghScheme === 'light' || ghScheme === 'light-hc' ? 'light' : 'dark'
  }, [settings?.experimental, ghScheme, theme])

  // 用 useLayoutEffect：背景预设决定光斑配色（--blob-*-c0/c1），烘焙贴图必须在
  // 绘制前就能读到正确的变量值；同时避免切换预设时出现一帧旧配色。
  useLayoutEffect(() => {
    const root = document.documentElement
    // 主题色写成 --accent-user（种子），由样式表里的 --fill-primary: var(--accent-user, …)
    // 转成真正上色的那个令牌。
    // 这里**不能**继续直接写 --fill-primary：内联样式的优先级高于任何样式表，
    // 一旦内联，皮肤就再也改不动它 —— GitHub（Primer）皮肤的 accent.emphasis
    // 就永远上不了主按钮。拆成「种子 + 皮肤可覆盖」两级后，M3 的调色板
    // （它正是从 --fill-primary 取种子）行为不变，GitHub 却能接管。
    root.style.setProperty('--accent-user', settings?.accentColor ?? '#0a84ff')
    root.dataset['bg'] = settings?.background ?? 'midnight'
    /*
     * 自定义背景色：与主题色同样的「种子 + 样式表」两级写法 —— 这里只写
     * `--custom-bg` 与 `data-custom-bg`，由样式表决定挂到 `.app-background` 上。
     * 不直接写 element.style.background：`.app-background` 由 React 渲染，
     * 内联样式会盖掉皮肤/极简模式/壁纸的规则，切回预设时也难收回。
     *
     * 这里同样不能绕过 `customBackgroundBlockedBy`：皮肤接管背景、设了壁纸、
     * 极简模式下即使开着开关也不下发，否则会在「自定义壁纸」上凭空盖一层渐变。
     */
    const customBg = settings ? customBackgroundCss(settings) : null
    if (customBg) {
      root.style.setProperty('--custom-bg', customBg)
      root.dataset['customBg'] = 'on'
    } else {
      root.style.removeProperty('--custom-bg')
      root.dataset['customBg'] = 'off'
    }
  }, [
    settings?.accentColor,
    settings?.background,
    settings?.customBackgroundEnabled,
    settings?.customBackgroundCount,
    settings?.customBackgroundDirection,
    settings?.customBackgroundColors,
    settings?.experimental,
    settings?.backgroundImage,
    settings?.mode
  ])

  // 皮肤接管背景时不读壁纸；小窗永远不请求主窗口的私有文件。
  const wallpaperUrl = useWallpaperUrl(!mini && settings && !skinTakesOver(settings).background
    ? settings.backgroundImage : '')
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset['wallpaper'] = wallpaperUrl ? 'on' : 'off'
    if (wallpaperUrl) root.style.setProperty('--wallpaper-image', `url("${wallpaperUrl}")`)
    return () => {
      root.dataset['wallpaper'] = 'off'
      root.style.removeProperty('--wallpaper-image')
    }
  }, [wallpaperUrl])

  useEffect(() => {
    if (!wallpaperUrl || !settings?.autoThemeFromWallpaper) {
      setWallpaperTone(null)
      return
    }
    let alive = true
    void detectWallpaperTone(wallpaperUrl).then((tone) => {
      if (alive) setWallpaperTone(tone)
    })
    return () => { alive = false }
  }, [wallpaperUrl, settings?.autoThemeFromWallpaper])

  // 语言文件异步返回时，只接纳最新的设置快照，避免连续切换语言时旧结果覆盖新值。
  const settingsRevision = useRef(0)
  const applySettings = useCallback(async (next: LauncherSettings) => {
    const revision = ++settingsRevision.current
    await prepareLocale(next.language)
    if (revision === settingsRevision.current) setSettings(next)
  }, [])

  const reloadSettings = useCallback(async () => {
    const next = await window.api.settings.get()
    // Tauri 小窗只收到外观字段；其余值沿用共享默认值，不读取账号或其他业务数据。
    await applySettings(mini ? { ...defaultSettings(), ...next } : next)
  }, [mini, applySettings])

  const updateSettings = useCallback(async (p: Partial<LauncherSettings>) => {
    await applySettings(await window.api.settings.set(p))
  }, [applySettings])

  const reloadAccounts = useCallback(async () => {
    const [list, selected] = await Promise.all([
      window.api.accounts.list(),
      window.api.accounts.selected()
    ])
    setAccounts(list)
    setSelectedAccount(selected)
  }, [])

  const selectAccount = useCallback(async (id: string) => {
    const a = await window.api.accounts.select(id)
    if (a) setSelectedAccount(a)
  }, [])

  const removeAccount = useCallback(async (id: string) => {
    // 用主进程一并返回的账号列表与选中项更新状态：不再单独发 selected() 重新读盘，
    // 避免「异步落盘尚未完成 → 读到删除前的旧文件 → 左下角仍显示被删用户」的竞态。
    const { accounts: list, selected } = await window.api.accounts.remove(id)
    setAccounts(list)
    setSelectedAccount(selected)
  }, [])

  const raiseSecurityAlert = useCallback((alert: SecurityAlert) => {
    setSecurityAlert(alert)
  }, [])

  const clearSecurityAlert = useCallback(() => {
    setSecurityAlert(null)
  }, [])

  // 自实现资源管理器：只保存「当前要看的目录」，窗口本身由外层渲染。
  //
  // 传空目录（例如尚未设置游戏目录时的「打开游戏目录」）时退到「常用位置」的第一项
  // ——主进程的 places 把游戏目录排在最前、未设置时是「下载」，所以这里一定拿得到一个
  // 真实存在的目录，入口不会静默失效。同时自增序号，让「同一目录再次打开」也能触发
  // 外层（还原被最小化的窗口）。
  const openFileManager = useCallback((path: string) => {
    const show = (dir: string): void => {
      setFileManagerPath(dir)
      setFileManagerSeq((n) => n + 1)
    }
    const direct = (path ?? '').trim()
    if (direct) {
      show(direct)
      return
    }
    void window.api.files
      .places()
      .then((ps) => {
        const fallback = (ps[0]?.path ?? '').trim()
        if (fallback) show(fallback)
      })
      .catch(() => undefined)
  }, [])

  const closeFileManager = useCallback(() => {
    setFileManagerPath(null)
  }, [])

  useEffect(() => {
    if (mini) {
      void reloadSettings().catch((error: unknown) => console.warn('读取迷你窗外观失败：', error))
    } else {
      void Promise.all([reloadSettings(), reloadAccounts()])
    }
  }, [mini, reloadSettings, reloadAccounts])

  /**
   * 首次启动的硬件检测：探测 CPU 年代 / 是否虚拟机 / 内存总量。结果只落到 hardwareChecked（只跑一次），
   * 不再据此自动切换运行模式。探测（os.cpus()）与随后的设置写盘都偏重，延后到首屏空闲后再做，
   * 压低启动瞬时占用。
   */
  useEffect(() => {
    if (mini || !settings || settings.hardwareChecked || hardwareProbeStarted.current) return
    hardwareProbeStarted.current = true
    return runWhenIdle(() => {
      void (async () => {
        try {
          await window.api.system.hardware()
          await updateSettings({ hardwareChecked: true })
        } catch {
          // 探测失败不阻塞启动：仅标记已检测，避免每次启动重试。
          await updateSettings({ hardwareChecked: true })
        }
      })()
    })
  }, [mini, settings, updateSettings])

  /** 请求切到指定页面（由最外层 Shell / Win10 桌面消费；不依赖具体路由实现）。 */
  const requestNavigate = useCallback((page: string) => {
    setNavRequest((prev) => ({ page, seq: (prev?.seq ?? 0) + 1 }))
  }, [])

  /** 重新检查主页更新（服务端不可达时静默保持原列表）。 */
  const refreshHomepageUpdates = useCallback(async () => {
    try {
      setHomepageUpdates(await window.api.homepage.checkUpdates())
    } catch {
      /* 网络失败不打断界面，保留上一次结果 */
    }
  }, [])

  const dismissLauncherUpdateNotice = useCallback(() => setLauncherUpdateNotice(null), [])

  /**
   * 每次进入启动器（设置就绪后）自动检查：
   *   1. 启动器自身更新 → 有新版则弹提示（可在设置关闭，默认开启）；
   *   2. 已安装的联网校验主页更新 → 填充「可更新」栏（可在设置关闭，默认开启）。
   * 两项都只在「设置首次就绪」时跑一次，且跳过本地模式（本地模式不联网）。
   * 均非首屏必需，延后到首屏空闲后再发起：既降低启动瞬时占用，也避免过早 fork 网络进程。
   */
  useEffect(() => {
    if (mini || !settings || startupCheckStarted.current) return
    if (settings.mode === 'local') return
    startupCheckStarted.current = true
    return runWhenIdle(() => {
      if (settings.autoCheckHomepageUpdate) void refreshHomepageUpdates()
      // 重要版本要「无论是否开启自动更新」都推送，所以这里始终检查一次更新；
      // 普通版本仍只在开启自动更新时提示。
      void window.api.update
        .check()
        .then((r) => {
          if (!r.latest) return
          // 重要版本：服务端标记为重要、且「启动器主版本号 <= 重要版本主版本号」时才推送
          // （不把旧的重要版本推给已升级到更新主版本的用户）；版本号完全一致则无需推送。
          if (r.latestIsImportant && r.importantApplies && r.latest.version !== r.currentVersion) {
            setLauncherUpdateNotice(r.latest)
            return
          }
          // 普通版本：仅在开启自动更新、且服务端最新不是测试版时提示。
          if (settings.autoCheckLauncherUpdate && r.hasUpdate && !r.latestIsPrerelease) {
            setLauncherUpdateNotice(r.latest)
          }
        })
        .catch(() => undefined)
    })
  }, [mini, settings, refreshHomepageUpdates])

  /**
   * 启动时（设置就绪后）核对协议版本并拉取公告，各跑一次：
   *   1. 协议版本核对 → 决定是否需要（重新）同意；
   *   2. 公告拉取 → 按「展示范围 + 时机」筛选出本次要弹出的公告。
   * 本地模式不联网：协议仅按「从未同意」判断，公告直接跳过。
   * 延后到首屏空闲后再发起：协议弹窗本就在首帧之后才需要，公告同理，延后不影响功能。
   */
  useEffect(() => {
    if (mini || !settings || announcementStarted.current) return
    announcementStarted.current = true
    return runWhenIdle(() => {
      void window.api.about
        .agreementStatus()
        .then(setAgreementStatus)
        .catch(() =>
          setAgreementStatus({ version: '', needsConsent: !settings.agreementAcceptedAt, content: null })
        )
      if (settings.mode === 'local') return
      void window.api.about
        .announcements()
        .then((list) =>
          setAnnouncements(
            selectPendingAnnouncements(list, {
              display: settings.announcementDisplay,
              seen: settings.announcementSeen ?? {}
            })
          )
        )
        .catch(() => undefined)
    })
  }, [mini, settings])

  /**
   * Electron 主页有原生检测与 TS 回退，设置就绪后延至空闲时探测一次。
   * Tauri 的主页检测服务尚未接通；其探测失败不代表已启用 Electron 的 TS 回退。
   */
  useEffect(() => {
    if (mini || !settings || isTauri() || securityEngineProbeStarted.current) return
    securityEngineProbeStarted.current = true
    return runWhenIdle(() => {
      void window.api.homepage
        .securityEngine()
        .then((r) => setHomepageSecurityNative(r.native === true))
        .catch(() => setHomepageSecurityNative(false))
    })
  }, [mini, settings])

  /** 关闭公告弹窗：把本次展示的公告记入 seen（避免「发布后首次开启」重复弹出）并清空列表。 */
  const dismissAnnouncements = useCallback(async () => {
    const patch = seenPatch(announcements)
    setAnnouncements([])
    if (Object.keys(patch).length === 0) return
    await updateSettings({ announcementSeen: { ...(settings?.announcementSeen ?? {}), ...patch } })
  }, [announcements, settings, updateSettings])

  const value = useMemo<AppState>(
    () => ({
      ready: settings !== null,
      locale,
      t,
      settings: settings ?? defaultSettings(),
      accounts,
      selectedAccount,
      theme,
      effectiveTheme,
      securityAlert,
      raiseSecurityAlert,
      clearSecurityAlert,
      fileManagerPath,
      fileManagerSeq,
      openFileManager,
      closeFileManager,
      reloadSettings,
      updateSettings,
      navRequest,
      requestNavigate,
      homepageUpdates,
      refreshHomepageUpdates,
      launcherUpdateNotice,
      dismissLauncherUpdateNotice,
      homepageSecurityNative,
      // 协议核对完成前，按「从未同意过」判断（新用户立即弹窗；老用户核对完成前不弹）。
      // 核对完成后必须再叠加一次「按当前设置实时判断」：agreementStatus 是核对那一刻的
      // 快照，玩家点「同意」只更新了设置、快照不会变，只按快照判断会让弹窗永远关不掉
      //（核对结果返回之前点能关、之后点关不掉 —— 即「有概率无法同意」）。
      needAgreement: agreementStatus
        ? agreementStatus.needsConsent && !agreementSatisfied(settings, agreementStatus)
        : !settings?.agreementAcceptedAt,
      agreementStatus,
      announcements,
      dismissAnnouncements,
      reloadAccounts,
      selectAccount,
      removeAccount,
      githubPreview,
      setGithubPreview
    }),
    [settings, locale, t, accounts, selectedAccount, theme, effectiveTheme, securityAlert, raiseSecurityAlert, clearSecurityAlert, fileManagerPath, fileManagerSeq, openFileManager, closeFileManager, reloadSettings, updateSettings, navRequest, requestNavigate, homepageUpdates, refreshHomepageUpdates, launcherUpdateNotice, dismissLauncherUpdateNotice, homepageSecurityNative, agreementStatus, announcements, dismissAnnouncements, reloadAccounts, selectAccount, removeAccount, githubPreview]
  )

  return (
    <AppContext.Provider value={value}>
      <WallpaperContext.Provider value={wallpaperUrl}>{children}</WallpaperContext.Provider>
    </AppContext.Provider>
  )
}

export function useApp(): AppState {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

/** 汇总全部版本目录：默认目录（gameDir）恒在首位，别名固定为「默认」（与主进程语义一致）。 */
export function allVersionDirs(s: LauncherSettings): VersionDir[] {
  return [
    // 便携版的 gameDir 是相对写法（./.minecraft），这里统一用解析后的绝对路径
    { id: 'default', alias: '默认', path: s.gameDirAbs ?? s.gameDir, isDefault: true },
    ...(s.versionDirs ?? [])
  ]
}

/** 当前生效的版本目录（选中项失效时回退默认目录）。 */
export function activeVersionDir(s: LauncherSettings): VersionDir {
  const dirs = allVersionDirs(s)
  return dirs.find((d) => d.id === s.selectedVersionDirId) ?? dirs[0]
}

/** 当前生效的版本列表根目录路径：启动时传给主进程，保证实例落在当前版本目录里。 */
export function activeGameDir(s: LauncherSettings): string {
  return activeVersionDir(s).path
}

/** 版本目录展示名：优先别名；默认目录无别名时用「默认」，其余回退目录名。 */
export function versionDirLabel(d: VersionDir): string {
  if (d.alias) return d.alias
  if (d.isDefault) return '默认'
  const p = (d.path ?? '').replace(/[\\/]+$/, '')
  const seg = p.split(/[\\/]/).pop() ?? ''
  return seg || p || '未命名目录'
}

/** 仅供展示用的轮询：隐藏时撤销定时器，重新显示时立即刷新一次。
 * scope 为空时停用，切换对象时作废旧请求。已有首屏数据的页面可跳过首次读取。
 */
export function useAdaptivePolling(
  fn: (current: () => boolean) => void | Promise<void>,
  baseMs: number,
  scope: boolean | string = true,
  initial: 'idle' | 'interval' = 'idle'
): void {
  const saved = useRef(fn)
  saved.current = fn
  useEffect(() => {
    if (!scope) return
    let timer: number | undefined
    let cancelIdle: (() => void) | undefined
    let generation = 0
    let pending = false
    const stop = (): void => {
      generation++
      pending = false
      cancelIdle?.()
      cancelIdle = undefined
      if (timer !== undefined) window.clearInterval(timer)
      timer = undefined
    }
    const refresh = (): void => {
      if (document.hidden || timer === undefined || pending) return
      const ticket = ++generation
      const request = saved.current(() => ticket === generation && !document.hidden)
      if (request) {
        pending = true
        void request.catch(() => undefined).finally(() => {
          if (ticket === generation) pending = false
        })
      }
    }
    const sync = (): void => {
      if (document.hidden) return stop()
      if (timer !== undefined) return
      timer = window.setInterval(refresh, baseMs)
      if (generation !== 0) refresh()
      else if (initial === 'idle') cancelIdle = runWhenIdle(refresh)
    }
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      document.removeEventListener('visibilitychange', sync)
      stop()
    }
  }, [baseMs, scope, initial])
}
