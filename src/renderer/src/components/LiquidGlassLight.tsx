import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { startLiquidGlassLight } from '../liquid-glass-light'

const REDUCED_QUERIES = [
  '(prefers-reduced-motion: reduce)',
  '(prefers-reduced-transparency: reduce)',
  '(prefers-contrast: more)'
]

function systemAllowsLight(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return REDUCED_QUERIES.every((query) => !window.matchMedia(query).matches)
}

/**
 * 液态玻璃 / 模糊玻璃的鼠标光源。
 *
 * 只在相应主题 + 非极简 + 未关闭动效 + 系统未要求降级时启动；控件样式由
 * index.css 的 mac / frosted 段负责，这里不渲染任何 DOM。
 */
export function LiquidGlassLight(): null {
  const { settings } = useApp()
  const [systemAllowed, setSystemAllowed] = useState(systemAllowsLight)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const queries = REDUCED_QUERIES.map((query) => window.matchMedia(query))
    const update = (): void => setSystemAllowed(queries.every((query) => !query.matches))
    update()
    for (const query of queries) {
      if (typeof query.addEventListener === 'function') query.addEventListener('change', update)
      else query.addListener(update)
    }
    return () => {
      for (const query of queries) {
        if (typeof query.removeEventListener === 'function') query.removeEventListener('change', update)
        else query.removeListener(update)
      }
    }
  }, [])

  const themed = settings.experimental === 'mac' || settings.experimental === 'frosted'
  const enabled = themed && settings.mode !== 'minimal' && !settings.reducedMotion && systemAllowed

  useEffect(() => {
    if (!enabled) return
    return startLiquidGlassLight()
  }, [enabled, settings.experimental])

  return null
}
