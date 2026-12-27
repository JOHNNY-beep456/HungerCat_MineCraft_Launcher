// ---------------------------------------------------------------------------
// 液态玻璃 / 模糊玻璃：全局鼠标光源。
//
// 在窗口坐标系里只平滑一次光源。控件拿到的是同一光源的局部坐标（可以为负），
// 由圆角遮罩和两层渐变逐像素决定受光量。矩形距离只用于剔除照不到的控件。
//
// 性能约定：
//   · 指针事件只驱动一个 rAF，不在 pointermove 内读取布局
//   · 控件矩形在初始化 / 滚动 / 缩放 / ResizeObserver 触发后统一测量
//   · 只写实际变化的 CSS 变量；静止后停止调度，不修改 backdrop-filter / filter
// ---------------------------------------------------------------------------
import { subscribeCursor } from './cursor'

export const LIGHT_CONTROL_SELECTOR = [
  '.btn',
  '.chip',
  '.mica',
  '.mica-well',
  '.input:not(.select-seamless)',
  '.mp-input',
  '.mp-hotkey',
  '.mem-bar',
  'input.hc-range',
  "button[role='switch']",
  "button[role='checkbox']",
  '.glass',
  '.glass-strong',
  '.glass-soft'
].join(',')

const DEFAULT_RANGE = 180
const SYNC_DELAY_MS = 80
const POSITION_TAU_MS = 18
const FADE_IN_TAU_MS = 40
const FADE_OUT_TAU_MS = 75
const SETTLE_POSITION = 0.15
const SETTLE_STRENGTH = 0.003

/** 只换算坐标，不把光源吸附到某一条边；相邻控件可同时接收到同一束光。 */
export function computeEdgeLight(
  pointerX: number,
  pointerY: number,
  left: number,
  top: number,
  width: number,
  height: number,
  range: number
): { x: number; y: number } | null {
  if (!(width > 0) || !(height > 0) || !(range > 0)) return null
  const x = pointerX - left
  const y = pointerY - top
  const dx = Math.max(-x, x - width)
  const dy = Math.max(-y, y - height)
  // 同时排除光源落在大面板深处、距四边都很远的情形。
  if (Math.abs(Math.max(dx, dy)) >= range) return null
  if (dx > 0 && dy > 0 && dx * dx + dy * dy >= range * range) return null
  return { x, y }
}

function themeAllowsLight(): boolean {
  const root = document.documentElement
  if (root.dataset.mode === 'minimal') return false
  return root.dataset.skin === 'mac' || root.dataset.frosted === 'on'
}

function readRange(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--lg-light-range')
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_RANGE
}

type TargetState = {
  el: HTMLElement
  field: boolean
  needsSize: boolean
  left: number
  top: number
  width: number
  height: number
  visible: boolean
  active: boolean
}

/** 仅比较内联声明，不触发布局或计算样式读取。 */
function setVariable(style: CSSStyleDeclaration, name: string, value: string): void {
  if (style.getPropertyValue(name) !== value) style.setProperty(name, value)
}

function writeLight(el: HTMLElement, x: number, y: number, strength: number): void {
  setVariable(el.style, '--lg-light-x', `${x.toFixed(2)}px`)
  setVariable(el.style, '--lg-light-y', `${y.toFixed(2)}px`)
  setVariable(el.style, '--lg-light-strength', strength.toFixed(3))
}

function clearLight(el: HTMLElement): void {
  el.style.removeProperty('--lg-light-x')
  el.style.removeProperty('--lg-light-y')
  el.style.removeProperty('--lg-light-strength')
}

export function startLiquidGlassLight(glow: HTMLElement): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}

  const targets = new Map<HTMLElement, TargetState>()
  const needsFieldSize = !CSS.supports('background-clip', 'border-area')
  let range = readRange()
  let pointerX = 0
  let pointerY = 0
  let lightX = 0
  let lightY = 0
  let strength = 0
  let hasPointer = false
  let frameId = 0
  let lastFrameAt = 0
  let syncTimer: number | null = null
  let syncDirty = true
  let measureDirty = true
  let disposed = false

  const resizeObserver =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          if (disposed) return
          measureDirty = true
          if (hasPointer) scheduleFrame()
        })
      : null

  function resetTarget(state: TargetState): void {
    if (!state.active) return
    state.active = false
    clearLight(state.el)
    if (state.needsSize) {
      state.el.style.removeProperty('--lg-field-width')
      state.el.style.removeProperty('--lg-field-height')
    }
  }

  function clearActiveImmediate(): void {
    if (frameId) {
      window.cancelAnimationFrame(frameId)
      frameId = 0
    }
    lastFrameAt = 0
    strength = 0
    clearLight(glow)
    for (const state of targets.values()) resetTarget(state)
  }

  function syncTargets(): void {
    if (disposed) return
    const next = new Set<HTMLElement>()
    document.querySelectorAll<HTMLElement>(LIGHT_CONTROL_SELECTOR).forEach((el) => {
      if (el.isConnected && !el.closest(':disabled, [aria-disabled="true"]')) next.add(el)
    })

    for (const [el, state] of targets) {
      if (next.has(el) && el.isConnected) continue
      resetTarget(state)
      resizeObserver?.unobserve(el)
      targets.delete(el)
    }

    for (const el of next) {
      if (targets.has(el)) continue
      const field = el.matches('input, textarea')
      targets.set(el, {
        el,
        field,
        // 滑杆只量固定的外框，移动手柄的局部坐标由 CSS 按当前比例换算。
        needsSize: (field && needsFieldSize) || el.matches('.mem-bar, input.hc-range'),
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        visible: false,
        active: false
      })
      resizeObserver?.observe(el)
    }
    measureDirty = true
  }

  function measureTargets(): void {
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const margin = range

    for (const state of targets.values()) {
      if (!state.el.isConnected) {
        state.visible = false
        continue
      }
      const rect = state.el.getBoundingClientRect()
      // 绝对定位的镜边从内边距盒开始；原生输入框背景从边框盒开始。
      state.left = rect.left + (state.field ? 0 : state.el.clientLeft)
      state.top = rect.top + (state.field ? 0 : state.el.clientTop)
      state.width = rect.width
      state.height = rect.height
      state.visible =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right >= -margin &&
        rect.left <= viewportWidth + margin &&
        rect.bottom >= -margin &&
        rect.top <= viewportHeight + margin
    }
  }

  function paintLight(): void {
    writeLight(glow, lightX, lightY, strength)
    for (const state of targets.values()) {
      const light = state.visible && computeEdgeLight(
        lightX,
        lightY,
        state.left,
        state.top,
        state.width,
        state.height,
        range
      )
      if (!light) {
        resetTarget(state)
        continue
      }
      state.active = true
      writeLight(state.el, light.x, light.y, strength)
      if (state.needsSize) {
        setVariable(state.el.style, '--lg-field-width', `${state.width}px`)
        setVariable(state.el.style, '--lg-field-height', `${state.height}px`)
      }
    }
  }

  function frame(now: number): void {
    frameId = 0
    if (disposed) return
    if (!themeAllowsLight()) {
      clearActiveImmediate()
      return
    }
    if (syncDirty) {
      syncDirty = false
      syncTargets()
    }
    if (measureDirty) {
      measureDirty = false
      measureTargets()
    }
    const dt = lastFrameAt > 0 ? Math.min(50, Math.max(4, now - lastFrameAt)) : 16.7
    lastFrameAt = now
    const positionEase = 1 - Math.exp(-dt / POSITION_TAU_MS)
    lightX += (pointerX - lightX) * positionEase
    lightY += (pointerY - lightY) * positionEase
    const target = hasPointer ? 1 : 0
    const tau = hasPointer ? FADE_IN_TAU_MS : FADE_OUT_TAU_MS
    strength += (target - strength) * (1 - Math.exp(-dt / tau))
    if (Math.abs(pointerX - lightX) <= SETTLE_POSITION) lightX = pointerX
    if (Math.abs(pointerY - lightY) <= SETTLE_POSITION) lightY = pointerY
    if (Math.abs(target - strength) <= SETTLE_STRENGTH) strength = target
    if (strength === 0) {
      clearActiveImmediate()
      return
    }
    paintLight()
    if (lightX !== pointerX || lightY !== pointerY || strength !== target) scheduleFrame()
    else lastFrameAt = 0
  }

  function scheduleFrame(): void {
    if (disposed || frameId) return
    frameId = window.requestAnimationFrame(frame)
  }

  function scheduleTargetSync(): void {
    if (disposed || syncTimer !== null) return
    syncTimer = window.setTimeout(() => {
      syncTimer = null
      if (disposed) return
      syncDirty = true
      if (hasPointer) scheduleFrame()
    }, SYNC_DELAY_MS)
  }

  function moveLight(x: number, y: number): void {
    if (!themeAllowsLight() || document.hidden || !Number.isFinite(x) || !Number.isFinite(y)) return
    if (!hasPointer || strength === 0) {
      hasPointer = true
      // 首帧前的多个事件只取最后一次；再次进入时避免从另一侧扫过整窗。
      lightX = x
      lightY = y
    }
    pointerX = x
    pointerY = y
    scheduleFrame()
  }

  function onPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'touch') moveLight(event.clientX, event.clientY)
  }

  function onPointerOut(event: PointerEvent): void {
    if (event.pointerType === 'touch' || event.relatedTarget !== null) return
    if (!hasPointer) return
    hasPointer = false
    scheduleFrame()
  }

  function onHardStop(): void {
    hasPointer = false
    clearActiveImmediate()
  }

  function onViewportChange(): void {
    range = readRange()
    measureDirty = true
    if (hasPointer) scheduleFrame()
  }

  function onScroll(): void {
    measureDirty = true
    if (hasPointer) scheduleFrame()
  }

  function onVisibilityChange(): void {
    if (document.hidden) onHardStop()
  }

  const unsubscribeCursor = subscribeCursor(moveLight)

  const mutationObserver =
    typeof MutationObserver === 'function'
      ? new MutationObserver(() => scheduleTargetSync())
      : null

  window.addEventListener('pointermove', onPointerMove, { passive: true })
  document.addEventListener('pointerout', onPointerOut, { passive: true })
  window.addEventListener('pointercancel', onHardStop, { passive: true })
  window.addEventListener('blur', onHardStop)
  window.addEventListener('resize', onViewportChange, { passive: true })
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  document.addEventListener('visibilitychange', onVisibilityChange)
  mutationObserver?.observe(document.body ?? document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'disabled', 'aria-disabled']
  })

  return () => {
    disposed = true
    clearActiveImmediate()
    if (syncTimer !== null) window.clearTimeout(syncTimer)
    resizeObserver?.disconnect()
    mutationObserver?.disconnect()
    unsubscribeCursor()
    window.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerout', onPointerOut)
    window.removeEventListener('pointercancel', onHardStop)
    window.removeEventListener('blur', onHardStop)
    window.removeEventListener('resize', onViewportChange)
    document.removeEventListener('scroll', onScroll, true)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    targets.clear()
  }
}
