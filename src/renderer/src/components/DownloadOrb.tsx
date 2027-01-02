import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { DownloadProgress } from '@shared/types'
import { resolveBackendValue } from '@shared/backend-text'
import { useRuntime } from '../runtime'
import { useApp } from '../store'
import { formatSpeed } from './ui'
import type { PageId } from './Sidebar'

/**
 * 全局右下角常驻的下载浮球：对所有进行中任务（phase !== 'done'）汇总总进度与实时速度。
 * 下载完成后移除进度浮球；整合包失败原因会留在全局提示中，直到用户关闭。
 *
 * 材质 / 圆角 / 投影全部交给 `.glass-strong`：它本来就按皮肤走（Minecraft 是直角 +
 * 硬投影、WinUI 8px、M3 层级色、液态玻璃是玻璃珠）。之前这里写死了 `rounded-full`
 * 和一圈 `--fill-primary` 光晕，等于把皮肤的材质覆盖掉，九套皮肤下浮球长得一模一样。
 *
 * 进度环用 conic-gradient + 遮罩画在「边框那一圈」上，`border-radius: inherit` 让它
 * 跟着容器走 —— 圆角皮肤是圆环，直角皮肤就是直角环。SVG 圆环做不到这一点。
 *
 * z-index 取 130：高于页面级遮罩（自定义主页安全闸门 z-120、设置弹窗 z-115 等），
 * 这样「启动游戏」页在自定义主页闸门之下时浮球依然可见；仍低于安全封锁遮罩（z-200）。
 */
export function DownloadOrb({ onNavigate }: { onNavigate: (p: PageId) => void }): JSX.Element {
  const { downloads } = useRuntime()
  const { t } = useApp()
  // done 的进度会被 runtime 即时移除，这里再过滤一次以兜底瞬时空窗。
  const active = downloads.filter((d) => d.phase !== 'done')
  // 汇总所有进行中任务的字节。**必须夹紧到 0–100**：
  // 主进程上报的字节口径一旦有偏差（例如分母漏计已存在文件），这里会算出
  // 133273% 这种溢出值 —— 显示层不该相信上游数据一定自洽。
  const totalCurrent = active.reduce((s, d) => s + (d.currentBytes || 0), 0)
  const totalTotal = active.reduce((s, d) => s + (d.totalBytes || 0), 0)
  const rawPercent = totalTotal > 0 ? (totalCurrent / totalTotal) * 100 : 0
  // 仍在下载时封顶 99：字节比四舍五入到 100 会让「还差最后几 MB」看起来像卡死在 100%。
  const percent = Math.max(0, Math.min(99, Math.round(rawPercent)))
  const speed = active.reduce((s, d) => s + (d.speed || 0), 0)

  return (
      <AnimatePresence>
        {active.length > 0 && (
          <motion.button
            key="download-orb"
            onClick={() => onNavigate('downloads')}
            className="download-orb glass-strong no-drag fixed right-5 bottom-6 z-[130] flex h-16 w-16 cursor-pointer items-center justify-center"
            initial={{ opacity: 0, scale: 0.6, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6, y: 16 }}
            transition={{ type: 'spring', bounce: 0.18, duration: 0.45 }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.95 }}
            aria-label={t('orb.viewProgress')}
            title={t('orb.viewProgress')}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                borderRadius: 'inherit',
                background: `conic-gradient(from -90deg, var(--fill-primary) ${percent * 3.6}deg, var(--divider) 0)`,
                /* 只保留 3px 的「边框那一圈」，中间挖空露出玻璃底 */
                padding: 3,
                mask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                maskComposite: 'exclude',
                WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                WebkitMaskComposite: 'xor'
              }}
            />
            <span className="relative flex flex-col items-center leading-none">
              <span className="text-[14px] font-bold">{percent}%</span>
              <span className="mt-1 text-[9px] opacity-75">{formatSpeed(speed)}</span>
            </span>
            {/* 多于一个并行任务时在右上角显示数量角标，提示是「多个板块」而非单任务。 */}
            {active.length > 1 && (
              <span
                className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                style={{ background: 'var(--fill-danger)' }}
              >
                {active.length}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
  )
}

/** Win10 桌面使用自己的下载入口；提示在两种外壳切换、实例页卸载后仍可用。 */
export function ModpackImportFailures(): JSX.Element | null {
  const { t } = useApp()
  const [failures, setFailures] = useState<DownloadProgress[]>([])
  useEffect(() => window.api.modpack.onProgress((progress) => {
    if (progress.phase !== 'done' || !progress.error) return
    setFailures((previous) => [progress, ...previous.filter((item) => item.taskId !== progress.taskId)].slice(0, 3))
  }), [])
  if (failures.length === 0) return null
  return (
    <div className="no-drag fixed right-5 bottom-24 z-[131] flex max-h-[48vh] w-[min(25rem,calc(100vw-2.5rem))] flex-col gap-2 overflow-y-auto">
      <AnimatePresence>
        {failures.map((failure) => {
          const message = resolveBackendValue(failure.error)
          return (
            <motion.div
              key={failure.taskId ?? failure.error}
              role="alert"
              aria-live="assertive"
              className="glass-strong flex min-w-0 shrink-0 items-start gap-3 rounded-2xl p-4 shadow-xl"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: 'spring', bounce: 0.12, duration: 0.3 }}
            >
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: 'var(--fill-danger)' }}>!</span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold">{t('orb.modpackFailed')}</div>
                <div className="mt-1 max-h-28 select-text overflow-y-auto break-words whitespace-pre-wrap text-[12px] opacity-80" title={message}>{message}</div>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-lg px-2 py-1 text-[12px] opacity-70 hover:opacity-100"
                aria-label={t('orb.dismissFailure')}
                title={t('orb.dismissFailure')}
                onClick={() => setFailures((previous) => previous.filter((item) => item.taskId !== failure.taskId))}
              >
                ×
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
