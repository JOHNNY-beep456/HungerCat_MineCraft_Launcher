import { useApp } from '../store'
import { visibleNav, type PageId } from './Sidebar'

/**
 * 终端类皮肤（TUI / 命令行）在窗口最底下固定的一行：
 *   · TUI：功能键栏，形如 `1启动游戏  2主页  3资源下载 …`，点击即切换页面
 *     （对应 Midnight Commander 底部那条 `1帮助 2菜单 …`）。
 *   · 命令行：一行提示符 `PS C:\Users\名字>` 加一个闪烁的方块光标，
 *     名字取当前登录的账号，未登录时为 `user`。
 *
 * 外壳是纵向 flex 容器，本组件作为最后一个子项占一行，内容区自动让出这部分高度。
 * 移动端与极简模式不渲染（极简下皮肤被强制回默认，终端观感本就不生效）。
 */
export function TerminalDock({ active, onNavigate }: { active: PageId; onNavigate: (p: PageId) => void }): JSX.Element | null {
  const { settings, selectedAccount, t } = useApp()
  if (settings.experimental === 'tui') {
    return (
      <nav className="terminal-dock tui-fnbar no-drag flex h-6 shrink-0 items-center overflow-x-auto px-1" aria-label="terminal-dock">
        {visibleNav(settings).map((item, i) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            aria-current={active === item.id ? 'page' : undefined}
            className="flex h-full shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[12px] no-drag"
          >
            <b className="flex h-[18px] min-w-[18px] items-center justify-center px-1 text-[11px]">{i + 1}</b>
            {t(`nav.${item.id}`)}
          </button>
        ))}
      </nav>
    )
  }
  if (settings.experimental === 'cli') {
    const user = selectedAccount?.name?.trim() || 'user'
    return (
      <div className="terminal-dock no-drag flex h-7 shrink-0 items-center whitespace-nowrap px-3 text-[13px]" aria-hidden>
        <span className="cli-prompt-path">PS C:\Users\{user}&gt;</span>
        <span className="cli-cursor" />
      </div>
    )
  }
  return null
}
