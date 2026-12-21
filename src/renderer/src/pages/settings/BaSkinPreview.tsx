/**
 * 设置页里 BA 主题（蔚蓝档案）的预览卡片：并排展示浅色「晴空」与深色「夏莱夜色」
 * 两套迷你界面，带阿罗娜 Q 版和光环装饰，让用户在下拉选择后立刻看到效果。
 */
import { useApp } from '../../store'
import aronaChibi from '../../assets/ba/arona-chibi.webp'
import shiroko from '../../assets/ba/shiroko.webp'

export function BaSkinPreview(): JSX.Element {
  const { t } = useApp()

  const cards = [
    { key: 'sky', className: 'ba-preview-card ba-preview-card--sky', label: t('settings.ba.sky') },
    { key: 'night', className: 'ba-preview-card ba-preview-card--night', label: t('settings.ba.night') }
  ]

  return (
    <div className="ba-preview">
      <div className="ba-preview-grid">
        {cards.map((card) => (
          <div key={card.key} className={card.className}>
            <div className="ba-preview-window" aria-hidden="true">
              <div className="ba-preview-bar">
                <span />
                <span />
                <span />
              </div>
              <div className="ba-preview-body">
                <div className="ba-preview-side">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="ba-preview-main">
                  <strong>{card.label}</strong>
                  <span className="ba-preview-line" />
                  <span className="ba-preview-line short" />
                  <span className="ba-preview-btn" />
                </div>
              </div>
            </div>
            <img
              className={`ba-preview-chara ba-preview-chara--${card.key}`}
              src={card.key === 'night' ? shiroko : aronaChibi}
              alt=""
              aria-hidden="true"
              draggable={false}
            />
          </div>
        ))}
      </div>
      <p className="caption">{t('settings.ba.previewHint')}</p>
    </div>
  )
}
