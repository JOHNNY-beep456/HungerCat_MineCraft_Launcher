/**
 * BA 主题（蔚蓝档案）的全局背景装饰层。
 *
 * 渲染在 `.app-background` 内（z-index:-1，位于所有内容之后），只含渐变网格与光环线稿；
 * 不拦截任何鼠标事件。极简模式下由 App 直接跳过渲染。
 * 角色立绘为官方素材，版权与来源见 `../assets/ba/SOURCES.md`。
 */
export function BaThemeDecor({ home }: { home: boolean }): JSX.Element {
  return (
    <div className={`ba-decor${home ? ' ba-decor--home' : ''}`} aria-hidden="true">
      <div className="ba-decor-pattern" />
      <div className="ba-decor-stripes" />
      <div className="ba-decor-beam" />

      {/* 阿罗娜的双矩形光环（薄荷绿） */}
      <svg className="ba-decor-halo ba-decor-halo--arona" viewBox="0 0 240 170" fill="none">
        <rect
          x="30"
          y="58"
          width="102"
          height="74"
          rx="16"
          transform="rotate(-13 30 58)"
          stroke="currentColor"
          strokeWidth="9"
        />
        <rect
          x="116"
          y="34"
          width="102"
          height="74"
          rx="16"
          transform="rotate(11 116 34)"
          stroke="currentColor"
          strokeWidth="9"
        />
      </svg>

      {/* 白子的准星光环（青色） */}
      <svg className="ba-decor-halo ba-decor-halo--shiroko" viewBox="0 0 220 220" fill="none">
        <circle cx="110" cy="110" r="66" stroke="currentColor" strokeWidth="9" />
        <circle cx="110" cy="110" r="32" stroke="currentColor" strokeWidth="6" opacity=".7" />
        <path
          d="M110 12v34M110 174v34M12 110h34M174 110h34"
          stroke="currentColor"
          strokeWidth="9"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
