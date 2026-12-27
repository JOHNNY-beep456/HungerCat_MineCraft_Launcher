/**
 * 液态玻璃 / 模糊玻璃鼠标光源回归：
 * 1) 用 esbuild 打包真实光源管理器，在内存中推进动画帧，检查坐标、缓动与清理；
 * 2) 源码级断言主题范围、降级条件、双层镜边与原生输入框裁剪。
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
const win = new EventTarget()
const doc = new EventTarget()
const frames = new Map()
let serial = 0, now = 0, layouts = 0, writes = 0
Object.assign(win, {
  innerWidth: 1024, innerHeight: 768,
  requestAnimationFrame(cb) { frames.set(++serial, cb); return serial },
  cancelAnimationFrame(id) { frames.delete(id) }
})
function control(left, field = false, disabled = false) {
  const values = new Map()
  return {
    isConnected: true, clientLeft: 1, clientTop: 1, left,
    matches: () => field, closest: () => disabled,
    getBoundingClientRect() {
      layouts++
      return { left: this.left, top: 100, right: this.left + 100, bottom: 132, width: 100, height: 32 }
    },
    style: {
      getPropertyValue: (key) => values.get(key) ?? '',
      setProperty(key, value) { writes++; values.set(key, value) },
      removeProperty: (key) => values.delete(key)
    },
    read: (name) => parseFloat(values.get(`--lg-light-${name}`)), values
  }
}
const field = control(10, true), button = control(120), disabled = control(50, false, true), glow = control(0)
doc.documentElement = { dataset: { skin: 'mac' } }
doc.querySelectorAll = () => [field, button, disabled]
new Function('module', 'exports', 'window', 'document', 'getComputedStyle', 'CSS', bundled.outputFiles[0].text)(
  module, module.exports, win, doc, () => ({ getPropertyValue: () => '170px' }), { supports: () => false }
)
const { computeEdgeLight, LIGHT_CONTROL_SELECTOR, startLiquidGlassLight } = module.exports

const above = computeEdgeLight(40, 15.9, 0, 0, 100, 32, 170)
const below = computeEdgeLight(40, 16.1, 0, 0, 100, 32, 170)
ok('跨中线只移动实际距离，光源不吸附到边缘', above?.y === 15.9 && below?.y === 16.1)
const outside = computeEdgeLight(110, -5, 0, 0, 100, 32, 170)
ok('圆角附近保留框外光源的实际坐标', outside?.x === 110 && outside?.y === -5)
ok('排除面板深处及影响半径外的斜角', !computeEdgeLight(300, 300, 0, 0, 600, 600, 170) && !computeEdgeLight(-140, -120, 0, 0, 100, 32, 170))
const far = computeEdgeLight(1000, 1000, 0, 0, 100, 100, 150)
ok('超出影响范围返回 null', far === null)
const zero = computeEdgeLight(10, 10, 0, 0, 0, 100, 150)
ok('零尺寸控件不产生高光', zero === null)

function step(dt = 16.7) {
  now += dt
  const batch = [...frames.values()]
  frames.clear()
  for (const cb of batch) cb(now)
}
function settle() {
  for (let i = 0; frames.size && i < 60; i++) step()
}
function move(clientX, clientY, pointerType = 'mouse') {
  win.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType, clientX, clientY }))
}
const stop = startLiquidGlassLight(glow)
move(100, 110, 'touch')
ok('触控不触发光源', frames.size === 0)
move(110, 105)
move(115, 106)
ok('每帧只排一次，事件内不测量布局', frames.size === 1 && layouts === 0)
step()
ok('首次直接对齐光源，光晕和控件按 40ms 时间常数同步淡入', glow.read('x') === 115 && glow.read('strength') === field.read('strength') && Math.abs(field.read('strength') - (1 - Math.exp(-16.7 / 40))) < 0.001)
settle()
ok('相邻控件局部坐标还原为同一个窗口光源，含边框偏移', field.read('x') === 105 && button.read('x') === -6 && button.read('y') === 5 && field.read('y') === 6)
ok('禁用控件不写样式，旧 WebView 输入框提供裁剪尺寸', disabled.values.size === 0 && field.values.get('--lg-field-height') === '32px')
ok('静止后停止调度', !frames.size && glow.read('strength') === 1)
const previousWrites = writes
move(115, 106)
step()
ok('相同坐标不重复写入、不反复测量', writes === previousWrites && layouts === 2 && !frames.size)
move(115, 130)
step()
const mid = field.read('y')
ok('光源按 18ms 时间常数跟随，所有控件与环境光坐标同步', Math.abs(mid - (30 - 24 * Math.exp(-16.7 / 18))) < 0.01 && Math.abs(mid + 100 - glow.read('y')) < 0.01 && Math.abs(mid - button.read('y') - 1) < 0.01)
move(115, 106)
step()
ok('中途反向从当前值继续，不回弹', field.read('y') < mid && field.read('y') > 6)
settle()
field.left += 12
doc.dispatchEvent(new Event('scroll'))
step()
ok('滚动后重测且立即对齐窗口光源', field.read('x') === 93 && glow.read('x') === 115)
doc.dispatchEvent(Object.assign(new Event('pointerout'), { relatedTarget: null }))
step()
for (let i = 0; i < 5; i++) step((225 - 16.7) / 5)
ok('离开约 225ms 后边缘与光晕同步降到 5%', Math.abs(glow.read('strength') - 0.05) < 0.001 && button.read('strength') === glow.read('strength'))
settle()
ok('淡出后清理全部内联变量并停止调度', !frames.size && !glow.values.size && !field.values.size && !button.values.size)
move(50, 110)
step()
win.dispatchEvent(new Event('blur'))
ok('失焦立即停帧并清理', !frames.size && !field.values.size && !glow.values.size)
stop()
move(60, 120)
ok('卸载后移除监听', !frames.size)

const slider = control(10)
slider.matches = (selector) => selector.includes('.mem-bar')
doc.querySelectorAll = () => [slider]
const stopSlider = startLiquidGlassLight(glow)
move(50, 116)
settle()
ok('光源测量固定轨道，供移动手柄换算局部坐标', LIGHT_CONTROL_SELECTOR.includes('input.hc-range') &&
  LIGHT_CONTROL_SELECTOR.includes('.mem-bar') && !LIGHT_CONTROL_SELECTOR.includes('.mem-bar-thumb') &&
  slider.values.get('--lg-field-width') === '100px' && slider.values.get('--lg-field-height') === '32px')
stopSlider()
ok('光源关闭时清除滑杆尺寸和坐标', slider.values.size === 0)

ok('控件选择器包含按钮 / 标签 / 输入 / 分段 / 快捷键', ['.btn', '.chip', '.mica', '.mica-well', '.input', '.mp-input', '.mp-hotkey'].every((s) => LIGHT_CONTROL_SELECTOR.includes(s)))
ok('控件选择器包含开关与复选框', LIGHT_CONTROL_SELECTOR.includes("button[role='switch']") && LIGHT_CONTROL_SELECTOR.includes("button[role='checkbox']"))
ok('选择器包含大块玻璃容器', ['.glass', '.glass-strong', '.glass-soft'].every((s) => LIGHT_CONTROL_SELECTOR.includes(s)))
ok('无缝下拉不参与边缘反光', LIGHT_CONTROL_SELECTOR.includes('.input:not(.select-seamless)'))

const component = read('src/renderer/src/components/LiquidGlassLight.tsx')
const app = read('src/renderer/src/App.tsx')
ok('组件同时启用液态玻璃与模糊玻璃', app.includes("settings.experimental === 'mac'") && app.includes("settings.experimental === 'frosted'"))
ok('组件排除极简 / 减少动效 / 系统降级', component.includes("settings.mode !== 'minimal'") && component.includes('settings.reducedMotion') && component.includes('prefers-reduced-motion: reduce') && component.includes('prefers-reduced-transparency: reduce') && component.includes('prefers-contrast: more'))
ok('玻璃主题只挂载一个光源，其他皮肤仍用原光晕', app.includes('glassLight ? <LiquidGlassLight /> : <CursorGlow />') && component.includes('supportsGlass'))

const logic = read('src/renderer/src/liquid-glass-light.ts')
ok('指针逻辑使用单 rAF 并复用 iframe 坐标总线', logic.includes('requestAnimationFrame') && logic.includes('subscribeCursor') && logic.includes('pointermove'))
ok('窗口离开 / 失焦 / 隐藏时清理', logic.includes("addEventListener('blur'") && logic.includes('visibilitychange') && logic.includes('pointercancel'))
ok('动态控件监听与矩形缓存', logic.includes('MutationObserver') && logic.includes('ResizeObserver') && logic.includes('getBoundingClientRect'))
ok('不触碰 backdrop-filter / filter', !/\.style\.(?:backdropFilter|filter)\b|setProperty\(['"](?:backdrop-filter|filter)/.test(logic))

const css = read('src/renderer/src/index.css')
const sectionStart = css.indexOf('液态玻璃 / 模糊玻璃：控件边缘跟随鼠标光源')
const section = sectionStart >= 0 ? css.slice(sectionStart, css.indexOf('启动面板「游戏版本」行', sectionStart)) : ''
ok('CSS 存在动态光源段', section.length > 100)
ok('CSS 同时限定 mac / frosted 且排除极简', section.includes("[data-skin='mac']") && section.includes("[data-frosted='on']") && section.includes('[data-mode=\'minimal\']'))
ok('CSS 使用 1px 遮罩环', section.includes('mask-composite: exclude') && section.includes('padding: 1px'))
ok('定位选择器作用于控件自身，保留 Tailwind 绝对定位', section.includes("):not(input, textarea, select, [class~='absolute'], [class~='fixed'], [class~='sticky'])"))
ok('CSS 覆盖原生输入框与开关 / 复选框', section.includes('input.input:not(.select-seamless)') && section.includes("button[role='switch']") && section.includes("button[role='checkbox']"))
ok('CSS 大块玻璃容器使用独立 ::after 反光层', section.includes(':is(.glass, .glass-strong, .glass-soft)::after') && section.includes('padding: 1px') && section.includes('mask-composite: exclude'))
ok('CSS 包含减少动效 / 降低透明度 / 高对比 / 无 backdrop-filter 降级', section.includes('@media (prefers-reduced-motion: reduce)') && section.includes('prefers-reduced-transparency: reduce') && section.includes('prefers-contrast: more') && section.includes('@supports not'))
ok('两层径向反射都使用同一光源', (section.match(/at var\(--lg-light-center\)/g) ?? []).length >= 2 && section.includes('background-image: var(--lg-reflection)'))
ok('原生框只画边框，旧版回退到 1px 四边', section.includes('background-clip: border-area, border-area, border-box') && section.includes('background-size: 100% 1px, 1px 100%'))
ok('控件与面板分级，嵌套镜边减弱', ['0.85', '0.75', '0.65', '0.55', '0.70', '0.50'].every((value) => section.includes(`--lg-light-gain: ${value}`)) && section.includes('--lg-light-depth: 0.65'))
ok('液态玻璃与模糊玻璃参数已分别登记', css.includes('--lg-light-range: 170px') && css.includes('--lg-light-range: 210px') && css.includes('--lg-light-radius: 32px') && css.includes('--lg-light-radius: 52px') && css.includes('--lg-light-soft-radius: 115px') && css.includes('--lg-light-soft-radius: 160px') && css.includes('--lg-light-alpha: 0.78') && css.includes('--lg-light-alpha: 0.46'))

console.log(`\n结果：${pass} 通过 / ${fail} 失败`)
process.exit(fail === 0 ? 0 : 1)
