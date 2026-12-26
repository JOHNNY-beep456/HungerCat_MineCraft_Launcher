// ---------------------------------------------------------------------------
// 液态玻璃 / 模糊玻璃：全局鼠标光源。
//
// 鼠标作为窗口内的光源，每个控件只关心自己最近的边缘热点。指针移到一个
// 控件附近或跨过输入框中线时，边缘热点位置与强度通过时间插值平滑逼近目标，
// 避免光斑在最近边缘之间瞬间跳变；离开后先淡出再移除样式。
//
// 性能约定：
//   · 指针事件只驱动一个 rAF，不在 pointermove 内读取布局
//   · 控件矩形在初始化 / 滚动 / 缩放 / ResizeObserver 触发后统一测量
//   · 只有正在发光或正在淡出的控件才会写入 CSS 变量
//   · 不修改 backdrop-filter / filter，不创建逐帧动画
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
  "button[role='switch']",
  "button[role='checkbox']",
  '.glass',
  '.glass-strong',
  '.glass-soft'
].join(',')

const DEFAULT_RANGE = 180
const MIN_STRENGTH = 0.01
const SYNC_DELAY_MS = 80
/** 热点位置的时间常数（ms）：越小越跟手，越大越柔和 */
const POSITION_TAU_MS = 70
/** 强度淡入 / 淡出的时间常数（ms） */
const STRENGTH_TAU_MS = 90
const SETTLE_POSITION = 0.15
const SETTLE_STRENGTH = 0.003

export type EdgeLightPoint = {
  /** 控件局部坐标中的边缘热点 */
  x: number
  y: number
  strength: number
  /** 指针到最近边缘 / 矩形的距离，px */
  distance: number
}

/**
 * 计算控件边缘离指针最近的热点。
 *
 * 指针在控件内时投到最近的矩形边；在控件外时取矩形上离指针最近的点。
 * 距离越远，强度按 smoothstep 衰减；超过 range 返回 null。
 */
export function computeEdgeLight(
  pointerX: number,
  pointerY: number,
  left: number,
  top: number,
  width: number,
  height: number,
  range: number
): EdgeLightPoint | null {
  if (!(width > 0) || !(height > 0) || !(range > 0)) return null

  const right = left + width
  const bottom = top + height
  const insideX = pointerX >= left && pointerX <= right
  const insideY = pointerY >= top && pointerY <= bottom

  let edgeX: number
  let edgeY: number
  let distance: number

  if (insideX && insideY) {
    const dl = pointerX - left
    const dr = right - pointerX
    const dt = pointerY - top
    const db = bottom - pointerY
    distance = Math.min(dl, dr, dt, db)
    if (distance === dl) {
      edgeX = left
      edgeY = pointerY
    } else if (distance === dr) {
      edgeX = right
      edgeY = pointerY
    } else if (distance === dt) {
      edgeX = pointerX
      edgeY = top
    } else {
      edgeX = pointerX
      edgeY = bottom
    }
  } else {
    edgeX = Math.min(Math.max(pointerX, left), right)
    edgeY = Math.min(Math.max(pointerY, top), bottom)
    distance = Math.hypot(pointerX - edgeX, pointerY - edgeY)
  }

  if (distance >= range) return null
  const t = 1 - distance / range
  const strength = t * t * (3 - 2 * t)
  if (strength < MIN_STRENGTH) return null

  return { x: edgeX - left, y: edgeY - top, strength, distance }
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
  left: number
  top: number
  width: number
  height: number
  visible: boolean
  active: boolean
  /** 当前渲染值（插值后） */
  x: number
  y: number
  strength: number
  /** 本帧目标值（由指针位置计算） */
  targetX: number
  targetY: number
  targetStrength: number
}

export function startLiquidGlassLight(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}

  const targets = new Map<HTMLElement, TargetState>()
  let range = readRange()
  let pointerX = 0
  let pointerY = 0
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

  function clearTarget(el: HTMLElement): void {
    el.style.removeProperty('--lg-light-x')
    el.style.removeProperty('--lg-light-y')
    el.style.removeProperty('--lg-light-strength')
  }

  function writeTarget(state: TargetState): void {
    const style = state.el.style
    style.setProperty('--lg-light-x', `${state.x.toFixed(2)}px`)
    style.setProperty('--lg-light-y', `${state.y.toFixed(2)}px`)
    style.setProperty('--lg-light-strength', state.strength.toFixed(3))
  }

  function resetTarget(state: TargetState): void {
    state.active = false
    state.x = 0
    state.y = 0
    state.strength = 0
    state.targetX = 0
    state.targetY = 0
    state.targetStrength = 0
    clearTarget(state.el)
  }

  function clearActiveImmediate(): void {
    if (frameId) {
      window.cancelAnimationFrame(frameId)
      frameId = 0
    }
    lastFrameAt = 0
    for (const state of targets.values()) resetTarget(state)
  }

  function syncTargets(): void {
    if (disposed) return
    const next = new Set<HTMLElement>()
    document.querySelectorAll<HTMLElement>(LIGHT_CONTROL_SELECTOR).forEach((el) => {
      if (el.isConnected) next.add(el)
    })

    for (const [el, state] of targets) {
      if (next.has(el) && el.isConnected) continue
      resetTarget(state)
      resizeObserver?.unobserve(el)
      targets.delete(el)
    }

    for (const el of next) {
      if (targets.has(el)) continue
      targets.set(el, {
        el,
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        visible: false,
        active: false,
        x: 0,
        y: 0,
        strength: 0,
        targetX: 0,
        targetY: 0,
        targetStrength: 0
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
      state.left = rect.left
      state.top = rect.top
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

  function updateDesiredTargets(): void {
    for (const state of targets.values()) state.targetStrength = 0
    if (!hasPointer) return

    for (const state of targets.values()) {
      if (!state.visible) continue
      const light = computeEdgeLight(
        pointerX,
        pointerY,
        state.left,
        state.top,
        state.width,
        state.height,
        range
      )
      if (!light) continue
      state.targetX = light.x
      state.targetY = light.y
      state.targetStrength = light.strength
    }
  }

  /**
   * 用指数缓动逼近目标值。跨过输入框中线导致最近边缘从一侧切换到另一侧时，
   * 光斑会沿控件内部平滑移动而不是瞬移；离开时强度淡出后再移除内联变量。
   */
  function animateTargets(dt: number): boolean {
    const positionEase = 1 - Math.exp(-dt / POSITION_TAU_MS)
    const strengthEase = 1 - Math.exp(-dt / STRENGTH_TAU_MS)
    let animating = false

    for (const state of targets.values()) {
      const wantsLight = state.targetStrength > 0
      if (!state.active && !wantsLight) continue
      if (!state.active && wantsLight) {
        state.active = true
        state.x = state.targetX
        state.y = state.targetY
        state.strength = 0
      }

      state.x += (state.targetX - state.x) * positionEase
      state.y += (state.targetY - state.y) * positionEase
      state.strength += (state.targetStrength - state.strength) * strengthEase

      const positionDone =
        Math.abs(state.targetX - state.x) <= SETTLE_POSITION &&
        Math.abs(state.targetY - state.y) <= SETTLE_POSITION
      const strengthDone = Math.abs(state.targetStrength - state.strength) <= SETTLE_STRENGTH

      if (positionDone && strengthDone) {
        state.x = state.targetX
        state.y = state.targetY
        state.strength = state.targetStrength
        if (!wantsLight) {
          resetTarget(state)
          continue
        }
        writeTarget(state)
        continue
      }

      writeTarget(state)
      animating = true
    }
    return animating
  }

  function frame(): void {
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
    updateDesiredTargets()

    const now = performance.now()
    const dt = lastFrameAt > 0 ? Math.min(50, Math.max(4, now - lastFrameAt)) : 16.7
    lastFrameAt = now
    if (animateTargets(dt)) scheduleFrame()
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

  function onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch') return
    if (!themeAllowsLight()) return
    if (!hasPointer) {
      hasPointer = true
      range = readRange()
    }
    pointerX = event.clientX
    pointerY = event.clientY
    scheduleFrame()
  }

  function onPointerOut(event: PointerEvent): void {
    if (event.relatedTarget !== null) return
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
    if (!hasPointer) return
    measureDirty = true
    scheduleFrame()
  }

  function onVisibilityChange(): void {
    if (document.hidden) onHardStop()
  }

  const unsubscribeCursor = subscribeCursor((x, y) => {
    if (!themeAllowsLight()) return
    if (!hasPointer) {
      hasPointer = true
      range = readRange()
    }
    pointerX = x
    pointerY = y
    scheduleFrame()
  })

  const mutationObserver =
    typeof MutationObserver === 'function'
      ? new MutationObserver(() => scheduleTargetSync())
      : null

  syncTargets()
  measureDirty = true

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
    if (frameId) window.cancelAnimationFrame(frameId)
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
    for (const state of targets.values()) clearTarget(state.el)
    targets.clear()
  }
}
