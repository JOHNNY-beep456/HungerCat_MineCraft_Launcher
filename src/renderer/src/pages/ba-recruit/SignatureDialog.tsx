import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { useApp } from '../../store'
import { Button } from '../../components/ui'

const PAD_WIDTH = 640
const PAD_HEIGHT = 200
const INK_COLOR = '#17335f'

/**
 * 招募签名弹窗：必须在签名板上写下至少一笔才能确认招募。
 *
 * 签名板使用 Pointer Events（鼠标 / 触屏 / 触控笔通用），签完后由
 * `canvas.toDataURL('image/png')` 交给页面保存到本地收藏。
 */
export function SignatureDialog({
  count,
  onCancel,
  onConfirm
}: {
  count: 1 | 10
  onCancel: () => void
  /** 返回签名 PNG 的 data URL。 */
  onConfirm: (signature: string) => void
}): JSX.Element {
  const { t } = useApp()
  // 签名前不展示任何学生立绘：右侧只放一张未揭晓的卡背，签完并完成招募后才揭晓。
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const [hasInk, setHasInk] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3.4
    ctx.strokeStyle = INK_COLOR
    ctx.fillStyle = INK_COLOR
  }, [])

  const pointOf = (event: ReactPointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    const sx = rect.width > 0 ? canvas.width / rect.width : 1
    const sy = rect.height > 0 ? canvas.height / rect.height : 1
    return {
      x: Math.min(canvas.width, Math.max(0, (event.clientX - rect.left) * sx)),
      y: Math.min(canvas.height, Math.max(0, (event.clientY - rect.top) * sy))
    }
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const canvas = event.currentTarget
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    event.preventDefault()
    try {
      canvas.setPointerCapture(event.pointerId)
    } catch {
      /* 某些合成事件没有可捕获的 pointerId，忽略即可 */
    }
    const point = pointOf(event)
    drawingRef.current = true
    lastPointRef.current = point
    ctx.beginPath()
    ctx.moveTo(point.x, point.y)
    ctx.lineTo(point.x + 0.01, point.y)
    ctx.stroke()
    setHasInk(true)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (!drawingRef.current) return
    const last = lastPointRef.current
    const ctx = event.currentTarget.getContext('2d')
    if (!last || !ctx) return
    event.preventDefault()
    const next = pointOf(event)
    ctx.beginPath()
    ctx.moveTo(last.x, last.y)
    ctx.quadraticCurveTo(last.x, last.y, (last.x + next.x) / 2, (last.y + next.y) / 2)
    ctx.lineTo(next.x, next.y)
    ctx.stroke()
    lastPointRef.current = next
  }

  const endStroke = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    drawingRef.current = false
    lastPointRef.current = null
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      /* 同上 */
    }
  }

  const clear = (): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
    drawingRef.current = false
    lastPointRef.current = null
    setHasInk(false)
  }

  const confirm = (): void => {
    const canvas = canvasRef.current
    if (!hasInk || !canvas) return
    const data = canvas.toDataURL('image/png')
    if (!data.startsWith('data:image/')) return
    onConfirm(data)
  }

  return createPortal(
    <div
      className="ba-signature-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('ba.recruit.signature.title')}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <motion.div
        className="ba-signature-dialog"
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', bounce: 0.16, duration: 0.38 }}
      >
        <div className="ba-signature-strip" aria-hidden="true" />
        <div className="ba-signature-head">
          <div className="min-w-0">
            <span className="ba-recruit-eyebrow">SCHALE · SIGNATURE</span>
            <h2 className="title">{t('ba.recruit.signature.title')}</h2>
            <p className="caption">
              {count === 10 ? t('ba.recruit.signature.subtitleTen') : t('ba.recruit.signature.subtitleSingle')}
            </p>
          </div>
          <div className="ba-signature-head-side">
            <span className="ba-recruit-count-badge">
              {count === 10 ? t('ba.recruit.ten') : t('ba.recruit.single')}
            </span>
            <div className="ba-signature-veil" aria-hidden="true">
              <span className="ba-signature-veil-halo" />
              <span className="ba-signature-veil-mark">?</span>
              <span className="ba-signature-veil-label">{t('ba.recruit.signature.revealHint')}</span>
            </div>
          </div>
        </div>

        <div className="ba-signature-pad">
          <canvas
            ref={canvasRef}
            width={PAD_WIDTH}
            height={PAD_HEIGHT}
            role="img"
            aria-label={t('ba.recruit.signature.padLabel')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
          />
          {!hasInk && <span className="ba-signature-placeholder">{t('ba.recruit.signature.placeholder')}</span>}
          <span className="ba-signature-line" aria-hidden="true" />
        </div>

        <div className="ba-signature-meta">
          <span style={{ color: hasInk ? undefined : 'var(--fill-danger, #ff5a72)' }}>
            {hasInk ? t('ba.recruit.signature.hint') : t('ba.recruit.signature.required')}
          </span>
          <button type="button" className="ba-signature-clear" onClick={clear} disabled={!hasInk}>
            {t('ba.recruit.signature.clear')}
          </button>
        </div>

        <div className="ba-signature-foot">
          <Button variant="secondary" onClick={onCancel}>
            {t('ba.recruit.signature.cancel')}
          </Button>
          <Button variant="primary" onClick={confirm} disabled={!hasInk}>
            {t('ba.recruit.signature.confirm')}
          </Button>
        </div>
        <p className="ba-signature-note">{t('ba.recruit.signature.note')}</p>
      </motion.div>
    </div>,
    document.body
  )
}
