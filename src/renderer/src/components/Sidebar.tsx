import { motion } from 'motion/react'
import { useSyncExternalStore } from 'react'
import { Icon, Avatar } from './ui'
import { useApp } from '../store'
import { useRuntime } from '../runtime'
import { useHomepageProbe } from '../pages/customhome/probe'
import { isBaRecruitUnlocked, subscribeBaRecruitUnlock } from '../pages/ba-recruit/unlock'

export type PageId =
  | 'home'
  | 'homepage'
  | 'resources'
  | 'instances'
  | 'multiplayer'
  | 'chat'
  | 'downloads'
  | 'accounts'
  | 'settings'
  | 'feedback'
  | 'about'
  /** BA 主题抽卡页：彩蛋永久解锁后仅在 BA 主题下显示。 */
  | 'ba-recruit'

/** 侧栏条目；实验性 Win10 桌面也用它生成桌面图标与开始菜单。
 *  label 仅作兜底，界面显示统一走 `t(\`nav.${id}\`)`。 */
export const NAV: Array<{ id: PageId; label: string; icon: string }> = [
  { id: 'home', label: '启动游戏', icon: 'home' },
  { id: 'homepage', label: '主页', icon: 'palette' },
  { id: 'resources', label: '资源下载', icon: 'cube' },
  { id: 'instances', label: '实例', icon: 'box' },
  { id: 'multiplayer', label: '联机', icon: 'globe' },
  { id: 'chat', label: '对话', icon: 'message' },
  { id: 'downloads', label: '进度', icon: 'download' },
  { id: 'accounts', label: '账号', icon: 'user' },
  { id: 'settings', label: '设置', icon: 'settings' },
  { id: 'feedback', label: '反馈', icon: 'message' },
  { id: 'about', label: '关于', icon: 'info' },
  { id: 'ba-recruit', label: '抽卡', icon: 'box' }
]

/**
 * 按当前设置过滤出实际可见的导航项。
 *
 * 两处必须用同一份规则（侧栏 + 实验性 Win10 桌面），否则会出现
 * 「侧栏里没有联机、桌面上却有图标」的不一致。
 *   - 本地模式：隐藏依赖联网的「资源下载 / 进度 / 关于」；
 *   - 联机：实验性功能，默认隐藏，仅在设置里主动开启后才出现。
 */
export function visibleNav(
  settings: { mode: string; enableMultiplayer: boolean; aiEnabled: boolean; experimental?: string },
  baRecruitUnlocked = isBaRecruitUnlocked()
): typeof NAV {
  return NAV.filter((n) => {
    if (
      n.id === 'ba-recruit' &&
      (settings.experimental !== 'ba' || settings.mode === 'minimal' || !baRecruitUnlocked)
    ) return false
    if (settings.mode === 'local' && (n.id === 'resources' || n.id === 'downloads' || n.id === 'about' || n.id === 'chat')) {
      return false
    }
    if (n.id === 'multiplayer' && !settings.enableMultiplayer) return false
    if (n.id === 'chat' && !settings.aiEnabled) return false
    return true
  })
}

/** 某个页面当前是否可见（供路由兜底：不可见时退回主页）。 */
export function isPageVisible(
  settings: { mode: string; enableMultiplayer: boolean; aiEnabled: boolean; experimental?: string },
  page: PageId
): boolean {
  return visibleNav(settings).some((n) => n.id === page)
}

export function Sidebar({
  active,
  onNavigate,
  side = 'left'
}: {
  active: PageId
  onNavigate: (p: PageId) => void
  /** 竖栏贴哪一边：左侧是默认布局，右侧时把外边距镜像过去。 */
  side?: 'left' | 'right'
}): JSX.Element {
  const { accounts, selectedAccount, settings, homepageUpdates, t } = useApp()
  const { downloads } = useRuntime()
  const probe = useHomepageProbe()
  const baRecruitUnlocked = useSyncExternalStore(subscribeBaRecruitUnlock, isBaRecruitUnlocked, () => false)
  const nav = visibleNav(settings, baRecruitUnlocked)
  // 主页联网核对不再弹窗：图标闪烁就是状态——闪=正在核对，持续闪=需要用户处理。
  const homePulsing = !!settings.homepageId && (probe.phase === 'checking' || probe.phase === 'attention')
  const homeTitle =
    !homePulsing ? undefined : probe.phase === 'checking' ? t('ch.checking') : t('ch.needsConfirm')

  return (
    <aside className={`app-sidebar flex h-full flex-col gap-3 p-4 ${side === 'left' ? 'pr-1' : 'pl-1'}`}>
      <nav className="glass-strong flex-1 rounded-[26px] p-2.5">
        <div className="flex flex-col gap-1">
          {nav.map((item) => {
            const isActive = active === item.id
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={item.id === 'home' ? homeTitle : undefined}
                className="relative flex items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-left no-drag"
                style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active"
                    className="mica absolute inset-0 rounded-[16px]"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <span
                  className="relative z-10"
                  style={item.id === 'home' && homePulsing ? { color: 'var(--fill-primary)' } : undefined}
                >
                  <Icon name={item.icon} size={19} className={item.id === 'home' && homePulsing ? 'nav-blink' : undefined} />
                </span>
                <span className="relative z-10 text-[14px] font-medium">{t(`nav.${item.id}`)}</span>
                {item.id === 'downloads' && downloads.length > 0 && (
                  <span
                    className="relative z-10 ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white"
                    style={{ background: 'var(--fill-primary)' }}
                  >
                    {downloads.length}
                  </span>
                )}
                {item.id === 'homepage' && homepageUpdates.length > 0 && (
                  <span
                    className="relative z-10 ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white"
                    style={{ background: 'var(--fill-primary)' }}
                  >
                    {homepageUpdates.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </nav>

      {settings.mode !== 'normal' && (
        <div className="glass-soft flex items-center gap-2 rounded-xl px-3 py-2">
          <Icon name="info" size={14} className="opacity-60" />
          <span className="text-[12px] font-medium opacity-80">{modeLabel(settings.mode, t)}</span>
        </div>
      )}

      <button
        onClick={() => onNavigate('accounts')}
        className="glass-strong flex items-center gap-2.5 rounded-[22px] p-2.5 no-drag transition-transform active:scale-[0.97]"
      >
        <Avatar name={selectedAccount?.name} uuid={selectedAccount?.id} skinUrl={selectedAccount?.skinUrl} authType={selectedAccount?.authType} yggdrasilServer={selectedAccount?.yggdrasilServer} offline={selectedAccount?.offline} size={38} />
        <div className="min-w-0 flex-1 text-left">
          <div className="truncate text-[13px] font-semibold leading-tight">
            {selectedAccount?.name ?? t('sidebar.notLoggedIn')}
          </div>
          <div className="caption">{t('sidebar.accountCount', { n: accounts.length })}</div>
        </div>
      </button>
    </aside>
  )
}

/** 运行模式徽标的文案（侧栏 / 顶栏共用）。 */
function modeLabel(mode: string, t: (k: string) => string): string {
  if (mode === 'local') return t('sidebar.localMode')
  return t('sidebar.minimalMode')
}

/**
 * 横向导航栏（导航栏位置 = 上 / 下）：把竖栏换成一条「圆弧长条」（全圆角胶囊）横向导航。
 * 条目过多时横向滚动；右侧固定放运行模式徽标与账号入口，不随滚动移动。
 */
export function TopNav({
  active,
  onNavigate,
  side = 'top'
}: {
  active: PageId
  onNavigate: (p: PageId) => void
  /** 贴上边还是下边：决定内外边距朝向，避免下方导航栏贴着窗口底边。 */
  side?: 'top' | 'bottom'
}): JSX.Element {
  const { accounts, selectedAccount, settings, homepageUpdates, t } = useApp()
  const { downloads } = useRuntime()
  const probe = useHomepageProbe()
  const baRecruitUnlocked = useSyncExternalStore(subscribeBaRecruitUnlock, isBaRecruitUnlocked, () => false)
  const nav = visibleNav(settings, baRecruitUnlocked)
  const homePulsing = !!settings.homepageId && (probe.phase === 'checking' || probe.phase === 'attention')
  const homeTitle =
    !homePulsing ? undefined : probe.phase === 'checking' ? t('ch.checking') : t('ch.needsConfirm')

  return (
    <div className={`app-topnav shrink-0 px-4 ${side === 'top' ? 'pb-1 pt-3' : 'pb-3 pt-1'}`}>
      <nav className="glass-strong flex items-center gap-2 rounded-full p-2">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {nav.map((item) => {
            const isActive = active === item.id
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={item.id === 'home' ? homeTitle : undefined}
                className="relative flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 no-drag"
                style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-top"
                    className="mica absolute inset-0 rounded-full"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <span
                  className="relative z-10"
                  style={item.id === 'home' && homePulsing ? { color: 'var(--fill-primary)' } : undefined}
                >
                  <Icon name={item.icon} size={18} className={item.id === 'home' && homePulsing ? 'nav-blink' : undefined} />
                </span>
                <span className="relative z-10 whitespace-nowrap text-[13px] font-medium">
                  {t(`nav.${item.id}`)}
                </span>
                {item.id === 'downloads' && downloads.length > 0 && (
                  <span
                    className="relative z-10 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white"
                    style={{ background: 'var(--fill-primary)' }}
                  >
                    {downloads.length}
                  </span>
                )}
                {item.id === 'homepage' && homepageUpdates.length > 0 && (
                  <span
                    className="relative z-10 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white"
                    style={{ background: 'var(--fill-primary)' }}
                  >
                    {homepageUpdates.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {settings.mode !== 'normal' && (
          <div className="glass-soft flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5">
            <Icon name="info" size={13} className="opacity-60" />
            <span className="whitespace-nowrap text-[12px] font-medium opacity-80">
              {modeLabel(settings.mode, t)}
            </span>
          </div>
        )}

        <button
          onClick={() => onNavigate('accounts')}
          className="flex shrink-0 items-center gap-2 rounded-full px-2 py-1 no-drag transition-transform active:scale-[0.97]"
        >
          <Avatar name={selectedAccount?.name} uuid={selectedAccount?.id} skinUrl={selectedAccount?.skinUrl} authType={selectedAccount?.authType} yggdrasilServer={selectedAccount?.yggdrasilServer} offline={selectedAccount?.offline} size={30} />
          <span className="max-w-[120px] truncate text-[13px] font-semibold">
            {selectedAccount?.name ?? t('sidebar.notLoggedIn')}
          </span>
        </button>
      </nav>
    </div>
  )
}
