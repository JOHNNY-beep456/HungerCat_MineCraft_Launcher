import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { activeGameDir, useApp } from '../store'
import { useRuntimeActions } from '../runtime'
import type { PageId } from './Sidebar'
import { usePluginNav } from '../plugins/provider'

/**
 * TUI 主题的「纯命令行」模式：点击窗口底部的提示符行后覆盖整个内容区（保留顶部标签栏，
 * 仍可拖动 / 关闭窗口）。所有操作只走命令：
 *   · `help` / `/?` 打印命令指南
 *   · `gui` 退出命令行、回到正常的 TUI 界面
 *   · `page` / `versions` / `launch` / `clear` 为常用操作
 * 移动端与极简模式没有底部提示符，不会进入这里。
 */

/** 命令行的一行输出：输入回显 / 普通输出 / 错误 / 顶部提示。 */
type LineKind = 'input' | 'output' | 'error' | 'hint'
interface Line {
  id: number
  kind: LineKind
  text: string
}

/** 输入历史条数上限，避免长时间使用后无限增长。 */
const HISTORY_LIMIT = 100
const COMMANDS = ['help', 'get-help', 'gui', 'exit', 'clear', 'clear-host', 'cls', 'page', 'versions', 'get-childitem', 'ls', 'launch']

export function CommandConsole({
  onExit,
  onNavigate
}: {
  onExit: () => void
  onNavigate: (page: PageId) => void
}): JSX.Element {
  const { t, settings, selectedAccount } = useApp()
  const { launch } = useRuntimeActions()
  const nav = usePluginNav()
  const prompt = `PS ${activeGameDir(settings)}>`
  const [lines, setLines] = useState<Line[]>(() => [{ id: 0, kind: 'hint', text: t('terminal.hint') }])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const nextId = useRef(1)
  const history = useRef<string[]>([])
  const historyIndex = useRef(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // 新输出出现时滚到底部；用 scrollTop 而不是 scrollIntoView，避免连带滚动外层。
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines])

  const append = useCallback((kind: LineKind, texts: string | string[]): void => {
    const list = Array.isArray(texts) ? texts : [texts]
    if (list.length === 0) return
    setLines((prev) => [
      ...prev,
      ...list.map((text) => ({ id: nextId.current++, kind, text }))
    ])
  }, [])

  const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err))

  const submit = async (): Promise<void> => {
    if (busy) return
    const raw = input.trim()
    // 空行只换一行提示符，不留历史。
    if (!raw) {
      setInput('')
      return
    }
    setInput('')
    history.current = [...history.current.slice(-(HISTORY_LIMIT - 1)), raw]
    historyIndex.current = -1
    append('input', raw)
    const [head, ...rest] = raw.split(/\s+/)
    const command = head.toLowerCase()
    const arg = raw.slice(head.length).trim()
    const pages = nav.map((item) => item.id).join(' / ')

    switch (command) {
      case 'help':
      case 'get-help':
      case '/?':
        append('output', [
          t('terminal.help.title'),
          `  ${t('terminal.help.help')}`,
          `  ${t('terminal.help.gui')}`,
          `  ${t('terminal.help.page')}`,
          `  ${t('terminal.help.versions')}`,
          `  ${t('terminal.help.launch')}`,
          `  ${t('terminal.help.clear')}`
        ])
        return
      case 'gui':
      case 'exit':
        onExit()
        return
      case 'clear':
      case 'clear-host':
      case 'cls':
        setLines([])
        return
      case 'page': {
        if (!arg) {
          append('output', t('terminal.page.list', { pages }))
          return
        }
        if (!nav.some((item) => item.id === arg)) {
          append('error', t('terminal.page.invalid', { page: arg, pages }))
          return
        }
        onNavigate(arg as PageId)
        append('output', t('terminal.page.switched', { page: arg }))
        return
      }
      case 'versions':
      case 'get-childitem':
      case 'ls': {
        setBusy(true)
        try {
          const list = await window.api.installed.list()
          if (list.length === 0) {
            append('output', t('terminal.versions.none'))
          } else {
            append(
              'output',
              list.map((v) => {
                const loader = v.loader ?? t('ins.vanilla')
                const mc = v.mcVersion || '?'
                return `- ${v.id}  [${loader}]  MC ${mc}`
              })
            )
          }
        } catch (err) {
          append('error', t('terminal.failed', { msg: errorText(err) }))
        } finally {
          setBusy(false)
        }
        return
      }
      case 'launch': {
        if (rest.length === 0) {
          append('error', t('terminal.launch.usage'))
          return
        }
        if (!selectedAccount) {
          append('error', t('terminal.launch.noAccount'))
          return
        }
        setBusy(true)
        try {
          const list = await window.api.installed.list()
          const version =
            list.find((v) => v.id === arg) ??
            list.find((v) => v.id.toLowerCase() === arg.toLowerCase())
          if (!version) {
            append('error', t('terminal.launch.missing', { version: arg }))
            return
          }
          append('output', t('terminal.launch.ok', { version: version.id }))
          // launch 与页面上的「启动」按钮同一条链路（Java 检查 / 依赖补齐 / 启动日志）。
          void launch({
            versionId: version.id,
            accountId: selectedAccount.id,
            gameDir: activeGameDir(settings),
            memoryMb: settings.memoryMb
          })
        } catch (err) {
          append('error', t('terminal.failed', { msg: errorText(err) }))
        } finally {
          setBusy(false)
        }
        return
      }
      default:
        append('error', t('terminal.unknown', { cmd: head }))
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void submit()
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (history.current.length === 0) return
      const next =
        historyIndex.current < 0
          ? history.current.length - 1
          : Math.max(0, historyIndex.current - 1)
      historyIndex.current = next
      setInput(history.current[next])
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (historyIndex.current < 0) return
      const next = historyIndex.current + 1
      if (next >= history.current.length) {
        historyIndex.current = -1
        setInput('')
      } else {
        historyIndex.current = next
        setInput(history.current[next])
      }
      return
    }
    // PowerShell 常用快捷键：Ctrl+C 清除当前命令行（不会伪称停止已启动的游戏）。
    if (event.key.toLowerCase() === 'c' && event.ctrlKey) {
      event.preventDefault()
      setInput('')
      historyIndex.current = -1
      return
    }
    // Ctrl+L 清屏，与 PowerShell / 常见终端一致。
    if (event.key.toLowerCase() === 'l' && event.ctrlKey) {
      event.preventDefault()
      setLines([])
      return
    }
    // Tab 补全内置命令 / 页面名；只补全当前 token，不抢占输入框的焦点。
    if (event.key === 'Tab') {
      event.preventDefault()
      const value = inputRef.current?.value ?? input
      const match = /(^|\s)([^\s]*)$/.exec(value)
      if (!match) return
      const prefix = match[2]!.toLowerCase()
      const command = value.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
      const candidates = command === 'page' || command === 'set-location'
        ? nav.map((item) => item.id)
        : COMMANDS
      const found = candidates.filter((item) => item.toLowerCase().startsWith(prefix))
      if (found.length === 1) setInput(value.slice(0, value.length - prefix.length) + found[0])
      else if (found.length > 1) append('output', found.join('  '))
    }
  }

  return (
    <div
      className="tui-console fixed inset-x-0 bottom-0 top-12 z-[60] flex flex-col"
      onClick={() => {
        // 点击空白处聚焦输入；拖选文本时不抢焦点（保留复制能力）。
        if (!window.getSelection()?.toString()) inputRef.current?.focus()
      }}
    >
      <div
        ref={scrollRef}
        className="tui-console-output min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words px-4 py-3"
      >
        {lines.map((line) => (
          <div
            key={line.id}
            className={
              line.kind === 'error'
                ? 'tui-console-error'
                : line.kind === 'hint'
                  ? 'tui-console-hint'
                  : undefined
            }
          >
            {line.kind === 'input' ? (
              <>
                <span className="tui-console-echo-prompt">{prompt}</span> {line.text}
              </>
            ) : (
              line.text
            )}
          </div>
        ))}
      </div>
      <div className="tui-console-inputrow flex shrink-0 items-center px-4">
        <span className="tui-console-prompt shrink-0">{prompt}</span>
        <input
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          disabled={busy}
          onKeyDownCapture={(event) => {
            // PSReadLine 风格：按住 Shift+Enter 换行不适用单行命令，Enter 始终提交。
            if (event.key === 'Escape') {
              event.preventDefault()
              setInput('')
              historyIndex.current = -1
            }
          }}
          className="tui-console-input"
          autoFocus
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-label={t('terminal.inputLabel')}
        />
      </div>
    </div>
  )
}
