import type { ReactNode } from 'react'
import { Icon } from '../../components/ui'

/** 设置页各板块共用的「板块」外壳：玻璃卡片 + 图标标题 + 纵向内容间距。 */
export function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }): JSX.Element {
  return (
    <div className="glass rounded-[26px] p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon name={icon} size={17} className="opacity-70" />
        {/* 字号阶梯：页标题 28px（.display）→ 板块标题 17px → 行标签 13px → 说明 12px（.caption）。
            原先这里用 .title（20px），与 13px 的行标签差得太多，整页读起来层级断层。 */}
        <span className="text-[17px] font-semibold leading-tight tracking-[-0.01em]">{title}</span>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  )
}

/** 设置页各板块共用的「一行设置」：左侧标签 + 右侧控件。 */
export function Row({
  label,
  desc,
  children,
  className
}: {
  label: string
  /** 可选的副说明（小字，显示在标签下方）。用于「该行为何被皮肤锁定」这类解释。 */
  desc?: string
  children: ReactNode
  className?: string
}): JSX.Element {
  return (
    <div className={`flex items-center justify-between gap-4 ${className ?? ''}`}>
      <div className="min-w-0">
        {/* 行标签固定 13px，与右侧 32px / 13px 的盒状控件同档，行内重心一致 */}
        <span className="block text-[13px] leading-5 opacity-80">{label}</span>
        {desc && <div className="caption mt-0.5 opacity-70">{desc}</div>}
      </div>
      {children}
    </div>
  )
}

/**
 * 板块内的**子标题**：把一组相关的设置项圈成一块，与板块根级条目区分开。
 *
 * 用于「一个板块里装着两件不同的事」的场合（如「开发者选项」下的「开发模式」与
 * 「调试」）：没有子标题时，这些行会直接吊在板块根上，读起来像是平级的独立配置项，
 * 分不清哪些属于同一组。
 *
 * 层级靠三件事表达，而不只靠字重：上方留白（与上一组拉开）、一条细分隔线、
 * 以及比正文更小的字号 + 更亮的字色。
 */
export function SubHeading({ title }: { title: string }): JSX.Element {
  return (
    <div className="flex items-center gap-2 pt-1">
      <span className="text-[14px] font-semibold opacity-90">{title}</span>
      <span className="h-px flex-1" style={{ background: 'var(--fill-secondary-hover)' }} />
    </div>
  )
}
