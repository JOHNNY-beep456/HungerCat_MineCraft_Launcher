import { motion } from 'motion/react'
import { usePluginNav } from '../plugins/provider'
import type { PageId } from '../builtin-plugins'
export type { PageId } from '../builtin-plugins'
import { Icon, Avatar } from './ui'
import { useApp } from '../store'
import { useRuntime } from '../runtime'
import { useHomepageProbe } from '../pages/customhome/probe'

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
  const nav = usePluginNav()
  // 主页联网核对不再弹窗：图标闪烁就是状态——闪=正在核对，持续闪=需要用户处理。
  const homePulsing = !!settings.homepageId && (probe.phase === 'checking' || probe.phase === 'attention')
  const homeTitle =
    !homePulsing ? undefined : probe.phase === 'checking' ? t('ch.checking') : t('ch.needsConfirm')

  return (
    <aside className={`app-sidebar flex h-full flex-col gap-3 p-4 ${side === 'left' ? 'pr-1' : 'pl-1'}`}>
      <nav className="glass-strong min-h-0 flex-1 overflow-y-auto rounded-[26px] p-2.5">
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
                <span className="relative z-10 truncate text-[14px] font-medium" title={item.label}>{item.label}</span>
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
        disabled={!nav.some((item) => item.id === 'accounts')}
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
  const nav = usePluginNav()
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
                  {item.label}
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
          disabled={!nav.some((item) => item.id === 'accounts')}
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
