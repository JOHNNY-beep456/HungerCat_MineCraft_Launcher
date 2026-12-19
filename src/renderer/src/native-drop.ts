/**
 * 原生文件拖放接入（Tauri 桌面）。
 *
 * Tauri 默认开启 `dragDropEnabled`：Windows 上 OLE 拖放由原生层接管，WebView2 不再派发
 * HTML5 的 dragover / drop —— 页面上原有 `onDrop` + `getPathForFile(File)` 那套根本收不到事件，
 * 从资源管理器拖 mod 到导入区没有反应。原生层改发 `tauri://drag-enter/over/drop/leave`，
 * 载荷里直接有文件绝对路径与窗口内物理坐标；这里把它们按指针位置路由到页面注册的投放区。
 *
 * 各投放区仍保留 DOM `onDragOver/onDrop`，供非 Tauri 的浏览器开发环境使用；Tauri 下以本模块为准。
 */
import { useEffect, useRef, type RefObject } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import type { UnlistenFn } from '@tauri-apps/api/event'

export interface NativeDropTarget {
  /** 投放区元素：命中判定基于它是否包含指针下方的实际元素（天然尊重视口与遮罩层）。 */
  element: () => HTMLElement | null
  /** 拖入命中 / 移出时切换高亮。 */
  onActive: (active: boolean) => void
  /** 落下时给出拖入文件的系统绝对路径。 */
  onDrop: (paths: string[]) => void
}

const targets = new Set<NativeDropTarget>()
let activeTarget: NativeDropTarget | null = null
let unlisten: UnlistenFn | undefined
let starting = false

function setActiveTarget(next: NativeDropTarget | null): void {
  if (activeTarget === next) return
  const previous = activeTarget
  activeTarget = next
  previous?.onActive(false)
  next?.onActive(true)
}

function hitTest(position: { x: number; y: number }): NativeDropTarget | null {
  // 原生事件坐标是窗口内的物理像素；DOM 的 elementFromPoint 用 CSS 像素。
  // 该窗口无系统标题栏，webview 铺满窗口，所以只需按缩放比例换算。
  const scale = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1
  const under = document.elementFromPoint(position.x / scale, position.y / scale)
  if (!under) return null
  for (const target of targets) {
    const element = target.element()
    if (element && (element === under || element.contains(under))) return target
  }
  return null
}

async function ensureListener(): Promise<void> {
  if (starting || unlisten || !isTauri()) return
  starting = true
  try {
    const { getCurrentWebview } = await import('@tauri-apps/api/webview')
    unlisten = await getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'leave') {
        setActiveTarget(null)
        return
      }
      if (payload.type === 'drop') {
        const target = hitTest(payload.position)
        setActiveTarget(null)
        if (!target) return
        const paths = payload.paths.filter((path) => typeof path === 'string' && path.length > 0)
        if (paths.length > 0) target.onDrop(paths)
        return
      }
      setActiveTarget(hitTest(payload.position))
    })
  } catch {
    // 原生拖放监听不可用（权限 / 非桌面）：保留页面里的 DOM 拖放兜底，不抛出未处理拒绝。
  } finally {
    starting = false
  }
}

export function registerNativeDropTarget(target: NativeDropTarget): () => void {
  targets.add(target)
  void ensureListener()
  return () => {
    targets.delete(target)
    if (activeTarget === target) setActiveTarget(null)
  }
}

/** 把组件的投放区元素登记为原生拖放目标；只在 Tauri 宿主内生效。 */
export function useNativeDropTarget(
  ref: RefObject<HTMLElement>,
  handlers: { onActive: (active: boolean) => void; onDrop: (paths: string[]) => void }
): void {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers
  useEffect(() => {
    if (!isTauri()) return
    return registerNativeDropTarget({
      element: () => ref.current,
      onActive: (active) => handlersRef.current.onActive(active),
      onDrop: (paths) => handlersRef.current.onDrop(paths)
    })
  }, [ref])
}
