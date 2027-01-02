import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { effectiveNavPosition } from '@shared/settings'
import { AppProvider, useApp } from './store'
import { RuntimeProvider, useRuntime } from './runtime'
import { TitleBar } from './components/TitleBar'
import { Sidebar, TopNav, type PageId } from './components/Sidebar'
import { PluginProvider, usePluginNav } from './plugins/provider'
import { JavaPrompt } from './components/JavaPrompt'
import { PlatformBlockedNotice } from './components/PlatformBlockedNotice'
import { HomepageSession } from './components/HomepageSession'
import { FlyDot } from './components/FlyDot'
import { AgreementModal } from './components/AgreementModal'
import { AnnouncementModal } from './components/AnnouncementModal'
import { OnboardingModal } from './components/OnboardingModal'
import { ModpackImportDialog } from './components/ModpackImportDialog'
import { SecurityBlockedOverlay } from './components/SecurityBlockedOverlay'
import { SecurityEngineNotice } from './components/SecurityEngineNotice'
import { CursorGlow } from './components/CursorGlow'
import { DownloadOrb, ModpackImportFailures } from './components/DownloadOrb'
import { MultiplayerSession } from './components/MultiplayerSession'
import { AiToolPrompt } from './components/AiToolPrompt'
import { Button, Icon, Markdown, ProgressBar } from './components/ui'
import { renderPage, LazyFileManager, LazyInstanceManagePage, PageFallback, type ResourcePreset } from './pages/router'
import { markBootReady } from './startup'

// 主题和工具只在对应入口首次出现时加载；局部等待不能卸载首页、下载监听或安全提示。
const Win10Desktop = lazy(() => import('./components/Win10Desktop').then((m) => ({ default: m.Win10Desktop })))
const TerminalDock = lazy(() => import('./components/TerminalDock').then((m) => ({ default: m.TerminalDock })))
const CommandConsole = lazy(() => import('./components/CommandConsole').then((m) => ({ default: m.CommandConsole })))
const BaThemeDecor = lazy(() => import('./components/BaThemeDecor').then((m) => ({ default: m.BaThemeDecor })))
const LiquidGlassLight = lazy(() => import('./components/LiquidGlassLight').then((m) => ({ default: m.LiquidGlassLight })))

function Shell(): JSX.Element {
  const { settings, ready, t, reloadAccounts, reloadSettings, securityAlert, clearSecurityAlert, fileManagerPath, closeFileManager, launcherUpdateNotice, dismissLauncherUpdateNotice, needAgreement, announcements, dismissAnnouncements, navRequest } = useApp()
  const { launchReport, analyzingReport, dismissLaunchReport } = useRuntime()
  const [page, setPage] = useState<PageId>('home')
  const nav = usePluginNav()
  const visible = nav.some((item) => item.id === page)
  const [managingId, setManagingId] = useState<string | null>(null)
  const [tokenExpiredError, setTokenExpiredError] = useState<string | null>(null)
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [resourcePreset, setResourcePreset] = useState<ResourcePreset>(null)
  // 「发现新版本」弹窗内「下载并安装」的进度与结果（直接在弹窗内完成下载 / 运行安装）。
  const [updPhase, setUpdPhase] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle')
  const [updPercent, setUpdPercent] = useState(0)
  const [updError, setUpdError] = useState('')

  // 首次同意协议后自动弹出新手引导（仅一次；之后通过双击左上角图标再次唤起）。
  useEffect(() => {
    if (!needAgreement && !settings.onboardingDone) setOnboardingOpen(true)
  }, [needAgreement, settings.onboardingDone])

  /**
   * 设置就绪 = 启动装配阶段结束：告诉载入骨架「可以开始判定何时撤掉了」。
   *
   * 必须放在 Shell（`HomepageSession` 的祖先）里：React 的 effect 是**子先父后**，
   * 所以这一步执行时，子组件登记的启动检查（主页核对等）已经在册，不会出现
   * 「父组件先判定为空 → 骨架撤掉 → 检查才开始」的竞态。反过来放在 provider 层就不成立。
   */
  useEffect(() => {
    if (ready) markBootReady()
  }, [ready])

  const navigate = (p: PageId): void => {
    setManagingId(null)
    setPage(p)
  }

  // 更新下载进度：仅在弹窗内发起下载时用于显示进度条。
  useEffect(
    () =>
      window.api.update.onProgress((p) => {
        if (p.phase === 'done') {
          setUpdPhase('done')
          setUpdPercent(100)
        } else {
          setUpdPhase('downloading')
          setUpdPercent(p.percent ?? 0)
        }
      }),
    []
  )

  // 弹窗出现 / 变更时重置进度状态。
  useEffect(() => {
    setUpdPhase('idle')
    setUpdPercent(0)
    setUpdError('')
  }, [launcherUpdateNotice])

  /** 在弹窗内直接下载并安装：可运行的文件（exe / zip / dmg / AppImage）→ 下载并运行；有文件名 → 下载；否则 → 浏览器打开链接。 */
  const installUpdate = async (): Promise<void> => {
    const info = launcherUpdateNotice
    if (!info) return
    const runnable = /\.(exe|zip|dmg|appimage)(\?|#|$)/i.test(info.url)
    const hasFile = !!(info.filename && info.filename.trim())
    if (!runnable && !hasFile) {
      try {
        await window.api.shell.openExternal(info.url)
        dismissLauncherUpdateNotice()
      } catch (err) {
        setUpdPhase('error')
        setUpdError(err instanceof Error ? err.message : String(err))
      }
      return
    }
    setUpdPhase('downloading')
    setUpdPercent(0)
    setUpdError('')
    try {
      if (runnable) await window.api.update.downloadAndRun(info)
      else await window.api.update.download(info)
      setUpdPhase('done')
    } catch (err) {
      setUpdPhase('error')
      setUpdError(err instanceof Error ? err.message : String(err))
    }
  }

  // 消费全局导航请求（如启动游戏后自动跳到「启动游戏」页）。
  // 依赖 navRequest.seq：同一页面被请求多次也能触发一次跳转。
  useEffect(() => {
    if (!navRequest) return
    setManagingId(null)
    setPage(navRequest.page as PageId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navRequest?.seq])

  // 引导「安装 26.2 原版」：跳到资源下载的「版本」标签并预填版本号。
  const installVanillaGuide = (): void => {
    setOnboardingOpen(false)
    setResourcePreset({ tab: 'versions', search: '26.2' })
    navigate('resources')
    setTimeout(() => setResourcePreset(null), 0)
  }

  // 启动时检测选中账户令牌：微软 / 第三方账号若已/即将过期则自动刷新，刷新失败弹窗提醒。
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const acc = await window.api.accounts.selected()
        if (!acc || acc.offline) return
        // 与启动流程一致，提前 60 秒即视为过期，主动刷新一次；
        // expiresAt 缺失（老账号）也视为需刷新
        if (typeof acc.expiresAt === 'number' && acc.expiresAt >= Date.now() + 60_000) return
        try {
          await window.api.auth.refresh(acc)
          await reloadAccounts()
        } catch (err) {
          if (alive) setTokenExpiredError(err instanceof Error ? err.message : String(err))
        }
      } catch {
        /* 忽略：取账户失败不影响启动 */
      }
    })()
    return () => {
      alive = false
    }
  }, [reloadAccounts])

  // 页面变为不可见时退回首页（包含本地模式入口、关闭联机 / AI，以及离开 BA 主题）。
  useEffect(() => {
    if (!visible) {
      setManagingId(null)
      setPage('home')
    }
  }, [visible, page])

  // 实验性 Win10 桌面整块替换外壳（侧栏 / 标题栏 / 玻璃背景），
  // 液态玻璃只是皮肤，外壳保持不变。
  // 极简模式下按默认外壳渲染（实验皮肤只是「暂不生效」，设置本身仍保留）。
  const minimal = settings.mode === 'minimal'
  // 移动端（Android / iOS）：没有自定义标题栏、窗口按钮与鼠标指针，外壳固定为
  // 「底部横向导航 + 全屏内容」，不受桌面端「导航栏位置」设置影响。
  const mobile = window.api.platform === 'android' || window.api.platform === 'ios'
  const desktop = !mobile && !minimal && settings.experimental === 'win10'
  const glassLight = settings.experimental === 'mac' || settings.experimental === 'frosted'
  // 其余皮肤在样式表中禁用光晕，同时跳过指针监听和帧回调。
  const showGlow = glassLight || settings.experimental === 'off' || settings.experimental === 'mica'
  // 与设置页共用生效值，保证导航位置的显示与实际布局一致；移动端强制底部导航。
  const navPosition = mobile ? 'bottom' : effectiveNavPosition(settings)

  const [commandConsoleOpen, setCommandConsoleOpen] = useState(false)
  // 离开 TUI 主题或进入极简模式时收起纯命令行，避免切回 TUI 后意外又弹出。
  useEffect(() => {
    if (settings.experimental !== 'tui' || settings.mode === 'minimal') setCommandConsoleOpen(false)
  }, [settings.experimental, settings.mode])

  // 安全拦截：命中危险代码时强制系统全屏（连 Windows 任务栏一起盖住），
  // 关闭提示后由主进程按拦截前记住的状态精确还原（桌面模式的全屏不会被退掉）。
  // 用 ref 记录「是否进过拦截态」：启动时不要在没拦截的情况下动窗口状态。
  const securityAlertWasOn = useRef(false)
  useEffect(() => {
    if (securityAlert) {
      securityAlertWasOn.current = true
      void window.api.window.securityFullscreen(true)
      return
    }
    if (!securityAlertWasOn.current) return
    securityAlertWasOn.current = false
    void window.api.window.securityFullscreen(false)
  }, [securityAlert])

  return (
    <MotionConfig reducedMotion={settings.reducedMotion ? 'always' : 'user'}>
      {/* 外壳直接钉在视口上（fixed inset-0），不用 `h-full` 依赖祖先的高度链。
          踩过的坑：一旦 `#root` 或被注入的任何祖先多出上内边距 / 前置元素（实测 151px），
          `h-full` 的外壳会被整体推下去，而高度仍按 100% 算 —— 结果是顶部一条空白带、
          底部（启动按钮所在的那一截）被裁掉。`.app-background` 是 fixed，会照样铺满，
          所以这条空白带看起来像正常背景，很难第一眼发现。
          fixed 的定位基准是视口，上面的偏移与前置元素都被绕开；窗口尺寸变化照常生效。 */}
      <div className="fixed inset-0">
        <HomepageSession />
        {desktop ? (
          <Suspense fallback={<PageFallback />}><Win10Desktop /></Suspense>
        ) : (
          <>
            {/* 两种玻璃共用背景，材质差异由主题 CSS 表达。 */}
            <div className="app-background" aria-hidden>
              {!minimal && settings.experimental === 'ba' && (
                <Suspense fallback={null}><BaThemeDecor home={page === 'home'} /></Suspense>
              )}
            </div>

            {/* 自定义标题栏只在桌面渲染：移动端用系统状态栏，不提供最小化 / 关闭等窗口操作。 */}
            {!mobile && <TitleBar onLogoDoubleClick={() => setOnboardingOpen(true)} />}

            <div className={`app-body flex h-full flex-col ${mobile ? 'pt-0' : 'pt-12'}`}>
              {/* 导航栏位置（上 / 下 / 左 / 右）：横条与竖栏互斥显示。
                  横向时贴在内容上方或下方，竖向时贴在内容左侧或右侧。 */}
              {navPosition === 'top' && <TopNav active={page} onNavigate={navigate} side="top" />}

              <div className="flex min-h-0 flex-1">
                {navPosition === 'left' && (
                  <div className="w-[224px] shrink-0">
                    <Sidebar active={page} onNavigate={navigate} side="left" />
                  </div>
                )}

                <main
                  className={`min-w-0 flex-1 p-5 ${
                    navPosition === 'left' ? 'pl-2' : navPosition === 'right' ? 'pr-2' : ''
                  }`}
                >
                  {/* 页面 ⇄ 实例管理整页：用 key 切换同一容器内的两态视图，做淡入过渡。
                      只动 opacity：位移/缩放会让整页（含几十张磨砂卡片）每帧重新采样
                      backdrop，实测把切换帧率压到 20~30fps；淡入是纯合成器动画，观感
                      几乎一致又不会卡。这里只做入场（不加 AnimatePresence 退场），
                      避免退场延后新页面挂载。 */}
                  <motion.div
                    key={managingId ? 'manage' : page}
                    className="h-full"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                  >
                    <div className="h-full">
                      {managingId ? (
                        // 实例管理整页同样是懒加载（不经过 renderPage），边界与页面共用一份占位。
                        <Suspense fallback={<PageFallback />}>
                          <LazyInstanceManagePage
                            versionId={managingId}
                            onBack={() => setManagingId(null)}
                            onRename={setManagingId}
                          />
                        </Suspense>
                      ) : (
                        renderPage(visible ? page : 'home', setManagingId, resourcePreset, navigate, settings.enableMultiplayer, settings.aiEnabled)
                      )}
                    </div>
                  </motion.div>
                </main>

                {navPosition === 'right' && (
                  <div className="w-[224px] shrink-0">
                    <Sidebar active={page} onNavigate={navigate} side="right" />
                  </div>
                )}
              </div>

              {navPosition === 'bottom' && <TopNav active={page} onNavigate={navigate} side="bottom" />}

              {/* TUI 主题窗口底部的可点击提示符：点它进入纯命令行模式。 */}
              {!mobile && !minimal && settings.experimental === 'tui' && (
                <Suspense fallback={null}><TerminalDock onOpenConsole={() => setCommandConsoleOpen(true)} /></Suspense>
              )}
            </div>

            {/* 纯命令行模式：覆盖标题栏以下的内容区，`gui` 退出回正常的 TUI 界面。 */}
            {commandConsoleOpen && !mobile && !minimal && settings.experimental === 'tui' && (
              <Suspense fallback={null}>
                <CommandConsole onExit={() => setCommandConsoleOpen(false)} onNavigate={navigate} />
              </Suspense>
            )}

            <DownloadOrb onNavigate={navigate} />
            {/* 两种玻璃的光晕与边缘共用一帧、同一个坐标；其它皮肤保留原光晕。 */}
            {!mobile && !minimal && !settings.reducedMotion && showGlow && (
              <Suspense fallback={null}>{glassLight ? <LiquidGlassLight /> : <CursorGlow />}</Suspense>
            )}
          </>
        )}

        <ModpackImportFailures />
        {/* 主页安全检测未使用原生（Rust）内核时的顶部非侵入式提示（非桌面模式下才显示） */}
        {!desktop && <SecurityEngineNotice />}

        {/* 自实现资源管理器（非桌面模式）：覆盖层，替代系统文件资源管理器。
            桌面模式下由 Win10Desktop 以「窗口」形式承载，这里不重复渲染。 */}
        <AnimatePresence>
          {!desktop && fileManagerPath && (
            <motion.div
              className="fixed inset-0 z-[100] flex items-center justify-center p-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="absolute inset-0" style={{ background: 'var(--scrim)' }} onClick={closeFileManager} />
              <motion.div
                className="glass-strong relative z-10 h-[72vh] w-full max-w-4xl overflow-hidden rounded-[24px]"
                initial={{ scale: 0.97, opacity: 0, y: 14 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.97, opacity: 0, y: 10 }}
                transition={{ type: 'spring', bounce: 0.14, duration: 0.4 }}
              >
                <Suspense fallback={<PageFallback />}>
                  <LazyFileManager initialPath={fileManagerPath} onClose={closeFileManager} />
                </Suspense>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <JavaPrompt />
        {/* 移动端点击启动时的平台说明（桌面不会触发）。 */}
        <PlatformBlockedNotice />
        <FlyDot />
        {/* 联机会话大脑：常驻持有语音引擎与提示音（不渲染界面）。
            挂在 Shell 内是为了在切换页面时通话不断。 */}
        <MultiplayerSession />
        <AnimatePresence>{needAgreement && <AgreementModal />}</AnimatePresence>
        {/* 公告：协议处理完后再弹，避免多个弹窗叠在一起。 */}
        <AnimatePresence>
          {!needAgreement && announcements.length > 0 && (
            <AnnouncementModal announcements={announcements} onClose={() => void dismissAnnouncements()} />
          )}
        </AnimatePresence>
        <OnboardingModal
          open={onboardingOpen}
          onNavigate={navigate}
          onInstallVanilla={installVanillaGuide}
          onFinish={() => setOnboardingOpen(false)}
        />
        {/* 整合包导入确认：挂在 Shell 层，切换页面 / 下载期间离开资源页都不会丢。 */}
        <ModpackImportDialog />
        <AnimatePresence>
          {tokenExpiredError && (
            <motion.div
              className="fixed inset-0 z-[110] flex items-center justify-center p-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="absolute inset-0" style={{ background: 'var(--scrim)' }} />
              <motion.div
                className="glass-strong relative z-10 w-full max-w-md rounded-[28px] p-7"
                initial={{ scale: 0.95, opacity: 0, y: 16 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0, y: 12 }}
                transition={{ type: 'spring', bounce: 0.16, duration: 0.45 }}
              >
                <div className="mb-3 flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-white"
                    style={{ background: 'var(--fill-danger)' }}
                  >
                    <Icon name="user" size={22} />
                  </div>
                  <div>
                    <h2 className="title">{t('shell.tokenExpired.title')}</h2>
                    <p className="caption">{t('shell.tokenExpired.subtitle')}</p>
                  </div>
                </div>
                <p className="caption selectable mb-5">{tokenExpiredError}</p>
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => setTokenExpiredError(null)}>
                    {t('shell.tokenExpired.later')}
                  </Button>
                  <Button
                    variant="primary"
                    className="flex-1"
                    onClick={() => {
                      setTokenExpiredError(null)
                      navigate('accounts')
                    }}
                  >
                    {t('shell.tokenExpired.goLogin')}
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 启动时自动检查到新版本：提示前往「设置 → 更新」查看更新日志并下载。 */}
        <AnimatePresence>
          {launcherUpdateNotice && (
            <motion.div
              className="fixed inset-0 z-[112] flex items-center justify-center p-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="absolute inset-0" style={{ background: 'var(--scrim)' }} onClick={dismissLauncherUpdateNotice} />
              <motion.div
                className="glass-strong relative z-10 w-full max-w-md rounded-[28px] p-7"
                initial={{ scale: 0.95, opacity: 0, y: 16 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0, y: 12 }}
                transition={{ type: 'spring', bounce: 0.16, duration: 0.45 }}
              >
                <div className="mb-3 flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-white"
                    style={{ background: 'var(--fill-primary)' }}
                  >
                    <Icon name="download" size={22} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="title flex items-center gap-2">
                      {t('shell.update.title', { n: launcherUpdateNotice.version })}
                      {launcherUpdateNotice.important && (
                        <span className="chip" style={{ color: 'var(--fill-danger)' }}>
                          {t('shell.update.important')}
                        </span>
                      )}
                    </h2>
                    <p className="caption">
                      {t(launcherUpdateNotice.kind === 'portable' ? 'shell.update.subtitlePortable' : 'shell.update.subtitle')}
                    </p>
                  </div>
                </div>
                {launcherUpdateNotice.notes?.trim() && (
                  <Markdown
                    text={launcherUpdateNotice.notes}
                    breaks
                    className="glass-soft mb-5 max-h-[30vh] overflow-y-auto rounded-2xl p-4 text-[13px] leading-relaxed opacity-80"
                  />
                )}
                {updPhase === 'downloading' ? (
                  <div className="flex flex-col gap-2">
                    <div className="caption">
                      {t('settings.update.downloadingVersion', { v: launcherUpdateNotice.version })}
                    </div>
                    <ProgressBar percent={updPercent} />
                  </div>
                ) : updPhase === 'done' ? (
                  <div className="flex flex-col gap-3">
                    <div className="caption" style={{ color: 'var(--fill-success)' }}>
                      {t(launcherUpdateNotice.kind === 'portable' ? 'shell.update.donePortable' : 'shell.update.done')}
                    </div>
                    <Button className="flex-1" onClick={dismissLauncherUpdateNotice}>
                      {t('shell.update.close')}
                    </Button>
                  </div>
                ) : (
                  <>
                    {updPhase === 'error' && (
                      <div className="mb-3 text-[12px]" style={{ color: 'var(--fill-danger, #e5484d)' }}>
                        {updError}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={dismissLauncherUpdateNotice}>
                        {t('shell.update.later')}
                      </Button>
                      <Button variant="primary" className="flex-1" icon="download" onClick={() => void installUpdate()}>
                        {t(launcherUpdateNotice.kind === 'portable' ? 'shell.update.goUpdatePortable' : 'shell.update.goUpdate')}
                      </Button>
                    </div>
                  </>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 启动失败：非侵入式显示「错误分析中…」，分析完成后弹出可读报告。
            放在 Shell 层，任意页面 / 自定义主页下都能看到，不再只限内置启动页。 */}
        <AnimatePresence>
          {analyzingReport && (
            <motion.div
              className="glass-strong pointer-events-none fixed bottom-5 left-1/2 z-[125] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-[13px]"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ type: 'spring', bounce: 0.18, duration: 0.4 }}
            >
              <span
                className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70"
                aria-hidden
              />
              <span>{t('home.report.analyzing')}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {launchReport && (
            <motion.div
              className="fixed inset-0 z-[130] flex items-center justify-center p-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="absolute inset-0" style={{ background: 'var(--scrim)' }} onClick={dismissLaunchReport} />
              <motion.div
                className="glass-strong relative z-10 flex max-h-[80vh] w-full max-w-lg flex-col rounded-[28px] p-6"
                initial={{ scale: 0.95, opacity: 0, y: 16 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0, y: 12 }}
                transition={{ type: 'spring', bounce: 0.16, duration: 0.45 }}
              >
                <div className="mb-3 flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
                    style={{ background: 'var(--fill-danger)' }}
                  >
                    <Icon name="xmark" size={22} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="title">{t('home.report.title')}</h2>
                    <p className="caption">{launchReport.summary}</p>
                  </div>
                </div>
                {launchReport.advice && (
                  <p className="caption mb-3 rounded-xl px-3 py-2" style={{ background: 'var(--chip-bg)' }}>
                    {launchReport.advice}
                  </p>
                )}
                <div className="mb-1.5 text-[13px] font-semibold">{t('home.report.detail')}</div>
                <pre
                  className="selectable max-h-[40vh] overflow-auto whitespace-pre-wrap break-all rounded-2xl p-3 font-mono text-[12px] leading-relaxed"
                  style={{ background: 'rgba(0,0,0,0.28)', color: 'rgba(255,255,255,0.82)' }}
                >
                  {launchReport.detail}
                </pre>
                <div className="mt-4 flex gap-2">
                  <Button className="flex-1" onClick={dismissLaunchReport}>
                    {t('home.report.close')}
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 自定义主页运行时被安全策略拦截：全屏提示（z 最高，压住桌面模式与其它弹窗） */}
        <AnimatePresence>
          {securityAlert && <SecurityBlockedOverlay alert={securityAlert} onClose={clearSecurityAlert} />}
        </AnimatePresence>

        {/* AI 工具确认：危险操作（删实例 / 删文件）执行前必须由用户点「允许」。
            没有悬浮球时主进程会把确认发给主窗口，否则只在悬浮球里弹。 */}
        <AiToolPrompt />
      </div>
    </MotionConfig>
  )
}

export default function App(): JSX.Element {
  return (
    <AppProvider>
      <RuntimeProvider>
        <PluginProvider><Shell /></PluginProvider>
      </RuntimeProvider>
    </AppProvider>
  )
}
