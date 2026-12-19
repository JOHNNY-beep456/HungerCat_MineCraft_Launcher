import { useApp } from '../store'

/**
 * TUI 主题在窗口最底下固定的一行提示符：
 *   `PS C:\Users\名字>` 加一个闪烁的方块光标，名字取当前登录的账号，未登录时为 `user`。
 *
 * 它是**可点击的**：点一下进入纯命令行模式（CommandConsole 覆盖内容区），
 * 在命令行里输入 `help` / `/?` 看命令指南、`gui` 返回正常的 TUI 界面。
 *
 * 外壳是纵向 flex 容器，本组件作为最后一个子项占一行，内容区自动让出这部分高度。
 * 移动端与极简模式不渲染（极简下皮肤被强制回默认，TUI 观感本就不生效）。
 */
export function TerminalDock({ onOpenConsole }: { onOpenConsole: () => void }): JSX.Element | null {
  const { settings, selectedAccount, t } = useApp()
  if (settings.experimental !== 'tui') return null
  const user = selectedAccount?.name?.trim() || 'user'
  const label = t('terminal.dockTitle')
  return (
    <button
      type="button"
      className="terminal-dock no-drag flex h-7 w-full shrink-0 items-center whitespace-nowrap px-3 text-left text-[13px]"
      title={label}
      aria-label={label}
      onClick={onOpenConsole}
    >
      <span className="tui-prompt-path">PS C:\Users\{user}&gt;</span>
      <span className="tui-cursor" />
    </button>
  )
}
