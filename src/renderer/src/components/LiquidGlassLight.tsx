import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store'
import { startLiquidGlassLight } from '../liquid-glass-light'

const REDUCED_QUERIES = [
  '(prefers-reduced-motion: reduce)',
  '(prefers-reduced-transparency: reduce)',
  '(prefers-contrast: more)'
]

const supportsGlass = typeof CSS !== 'undefined' && (
  CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')
)

/**
 * 液态玻璃 / 模糊玻璃的鼠标光源。
 *
 * App 按主题挂载。环境光晕与边缘反射共用同一个指针订阅和淡出进度。
 */
export function LiquidGlassLight(): JSX.Element | null {
  const { settings } = useApp()
  const glow = useRef<HTMLDivElement>(null)
  const [systemAllowed, setSystemAllowed] = useState(() => supportsGlass && (
    typeof window.matchMedia !== 'function' || REDUCED_QUERIES.every((query) => !window.matchMedia(query).matches)
  ))

  useEffect(() => {
    if (!supportsGlass || typeof window.matchMedia !== 'function') return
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

  const enabled = settings.mode !== 'minimal' && !settings.reducedMotion && systemAllowed

  useEffect(() => {
    if (!enabled || !glow.current) return
    return startLiquidGlassLight(glow.current)
  }, [enabled, settings.experimental])

  return enabled ? <div ref={glow} className="cursor-glow lg-cursor-glow" aria-hidden /> : null
}
