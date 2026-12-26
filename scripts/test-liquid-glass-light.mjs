/**
 * 液态玻璃 / 模糊玻璃鼠标光源回归：
 * 1) 用 esbuild 打包真实 liquid-glass-light.ts 并测试边缘热点几何 / 衰减；
 * 2) 源码级断言主题范围、降级条件、CSS 遮罩环与原生输入框 / 开关 / 复选框覆盖。
 *
 * 运行：node scripts/test-liquid-glass-light.mjs
 */
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8')

let pass = 0
let fail = 0
function ok(label, condition, detail) {
  if (condition) {
    pass++
    console.log(`  ok   ${label}`)
  } else {
    fail++
    console.log(`  FAIL ${label}${detail === undefined ? '' : `\n       ${detail}`}`)
  }
}

const bundled = await build({
  entryPoints: [resolve(ROOT, 'src/renderer/src/liquid-glass-light.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  logLevel: 'silent'
})
const module = { exports: {} }
new Function('module', 'exports', bundled.outputFiles[0].text)(module, module.exports)
const { computeEdgeLight, LIGHT_CONTROL_SELECTOR } = module.exports

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps

const insideLeft = computeEdgeLight(8, 50, 0, 0, 100, 100, 150)
ok('控件内指针投到最近边缘且强度接近 1', insideLeft && insideLeft.x === 0 && insideLeft.y === 50 && near(insideLeft.distance, 8) && insideLeft.strength > 0.85)
const insideBottom = computeEdgeLight(50, 96, 0, 0, 100, 100, 150)
ok('控件内靠下边缘投到下方边缘', insideBottom && near(insideBottom.x, 50) && near(insideBottom.y, 100))
const outsideCorner = computeEdgeLight(120, 120, 0, 0, 100, 100, 150)
ok('控件外斜角投到最近角点', outsideCorner && near(outsideCorner.x, 100) && near(outsideCorner.y, 100) && near(outsideCorner.distance, Math.hypot(20, 20)))
const far = computeEdgeLight(1000, 1000, 0, 0, 100, 100, 150)
ok('超出影响范围返回 null', far === null)
const zero = computeEdgeLight(10, 10, 0, 0, 0, 100, 150)
ok('零尺寸控件不产生高光', zero === null)

ok('控件选择器包含按钮 / 标签 / 输入 / 分段 / 快捷键', ['.btn', '.chip', '.mica', '.mica-well', '.input', '.mp-input', '.mp-hotkey'].every((s) => LIGHT_CONTROL_SELECTOR.includes(s)))
ok('控件选择器包含开关与复选框', LIGHT_CONTROL_SELECTOR.includes("button[role='switch']") && LIGHT_CONTROL_SELECTOR.includes("button[role='checkbox']"))
ok('选择器包含大块玻璃容器', ['.glass', '.glass-strong', '.glass-soft'].every((s) => LIGHT_CONTROL_SELECTOR.includes(s)))
ok('无缝下拉不参与边缘反光', LIGHT_CONTROL_SELECTOR.includes('.input:not(.select-seamless)'))

const component = read('src/renderer/src/components/LiquidGlassLight.tsx')
ok('组件同时启用液态玻璃与模糊玻璃', component.includes("settings.experimental === 'mac'") && component.includes("settings.experimental === 'frosted'"))
ok('组件排除极简 / 减少动效 / 系统降级', component.includes("settings.mode !== 'minimal'") && component.includes('settings.reducedMotion') && component.includes('prefers-reduced-motion: reduce') && component.includes('prefers-reduced-transparency: reduce') && component.includes('prefers-contrast: more'))
ok('App 挂载光源组件', read('src/renderer/src/App.tsx').includes('<LiquidGlassLight />'))

const logic = read('src/renderer/src/liquid-glass-light.ts')
ok('指针逻辑使用单 rAF 并复用 iframe 坐标总线', logic.includes('requestAnimationFrame') && logic.includes('subscribeCursor') && logic.includes('pointermove'))
ok('窗口离开 / 失焦 / 隐藏时清理', logic.includes("addEventListener('blur'") && logic.includes('visibilitychange') && logic.includes('pointercancel'))
ok('光斑位置与强度使用缓动并在离开时淡出', logic.includes('POSITION_TAU_MS') && logic.includes('STRENGTH_TAU_MS') && logic.includes('Math.exp') && logic.includes('animateTargets'))
ok('动态控件监听与矩形缓存', logic.includes('MutationObserver') && logic.includes('ResizeObserver') && logic.includes('getBoundingClientRect'))
ok('不触碰 backdrop-filter / filter', !/\.style\.(?:backdropFilter|filter)\b|setProperty\(['"](?:backdrop-filter|filter)/.test(logic))

const css = read('src/renderer/src/index.css')
const sectionStart = css.indexOf('液态玻璃 / 模糊玻璃：控件边缘跟随鼠标光源')
const section = sectionStart >= 0 ? css.slice(sectionStart, css.indexOf('启动面板「游戏版本」行', sectionStart)) : ''
ok('CSS 存在动态光源段', section.length > 100)
ok('CSS 同时限定 mac / frosted 且排除极简', section.includes("[data-skin='mac']") && section.includes("[data-frosted='on']") && section.includes('[data-mode=\'minimal\']'))
ok('CSS 使用 1px 遮罩环', section.includes('mask-composite: exclude') && section.includes('padding: 1px'))
ok('CSS 保留 Tailwind absolute 控件定位', section.includes("[class~='absolute']"))
ok('CSS 覆盖原生输入框与开关 / 复选框', section.includes('input.input:not(.select-seamless)') && section.includes("button[role='switch']") && section.includes("button[role='checkbox']"))
ok('CSS 大块玻璃容器使用独立 ::after 反光层', section.includes(':is(.glass, .glass-strong, .glass-soft)::after') && section.includes('padding: 1px') && section.includes('mask-composite: exclude'))
ok('CSS 包含减少动效 / 降低透明度 / 高对比 / 无 backdrop-filter 降级', section.includes('@media (prefers-reduced-motion: reduce)') && section.includes('prefers-reduced-transparency: reduce') && section.includes('prefers-contrast: more') && section.includes('@supports not'))
ok('液态玻璃与模糊玻璃参数已分别登记', css.includes('--lg-light-range: 170px') && css.includes('--lg-light-range: 210px') && css.includes('--lg-light-radius: 150px') && css.includes('--lg-light-radius: 190px') && css.includes('--lg-light-alpha: 0.94') && css.includes('--lg-light-alpha: 0.58'))

console.log(`\n结果：${pass} 通过 / ${fail} 失败`)
process.exit(fail === 0 ? 0 : 1)
