/**
 * 主题化拖动条（原生 range / 首页内存条 / 滚动条）的源码级回归测试。
 *
 * 防的是这些不会在编译期报错的问题：
 *   1) 新增 range 控件漏挂 .hc-range / --hc-range-fill，退回浏览器默认样式；
 *   2) 首页内存条被改回内联颜色 / 过渡，换皮肤后仍是旧主题色；
 *   3) 某套皮肤漏了拖动条或滚动条规则（看起来像「只修好了一个皮肤」）；
 *   4) 滚动条写回 scrollbar-width: thin，Chromium 会退回系统灰色滚动条；
 *   5) 版本号在 package.json / package-lock / Cargo / tauri.conf 之间漏改。
 *
 * 运行：node scripts/test-theme-sliders.mjs
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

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

function walkTsx(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walkTsx(p, out)
    else if (/\.tsx?$/.test(name)) out.push(p)
  }
  return out
}

const css = read('src/renderer/src/index.css')
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
const SKINS = ['glass', 'mica', 'mac', 'material', 'github', 'winui3', 'winui2', 'minecraft', 'tui', 'ba', 'win10']

console.log('\n原生 range：进度变量与全部入口')
{
  const ui = read('src/renderer/src/components/ui.tsx')
  ok('ui.tsx 导出 rangeStyle', /export function rangeStyle\s*\(/.test(ui))
  ok('rangeStyle 写入 --hc-range-fill', /--hc-range-fill/.test(ui))
  ok('原生手柄光源与轨道使用同一份进度', ui.includes("'--hc-range-ratio': pct / 100") && css.includes('var(--hc-range-ratio, 0)'))
  ok('rangeStyle 夹紧到 0..100', /Math\.max\(0,\s*Math\.min\(100/.test(ui))

  let missing = []
  for (const file of walkTsx(resolve(ROOT, 'src/renderer/src'))) {
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, i) => {
      if (!/type="range"/.test(line)) return
      const ctx = lines.slice(i, i + 14).join('\n')
      if (!/hc-range/.test(ctx) || !/rangeStyle\s*\(/.test(ctx)) {
        missing.push(`${file.slice(ROOT.length + 1)}:${i + 1}`)
      }
    })
  }
  ok('所有 type="range" 都带 hc-range 与 rangeStyle', missing.length === 0, missing.join('\n       '))

  ok('设置页 HUD 透明度滑杆接入主题样式', /className="hc-range w-40"/.test(read('src/renderer/src/pages/settings/rows.tsx')))
  ok('联机设置滑杆保留 mp-range 兼容并接入主题样式', (read('src/renderer/src/components/MultiplayerSettings.tsx').match(/hc-range mp-range/g) || []).length >= 2)
}

console.log('\n首页内存分配条：结构由主题 CSS 接管')
{
  const home = read('src/renderer/src/pages/HomePage.tsx')
  const start = home.indexOf('role="slider"')
  const block = start >= 0 ? home.slice(start, home.indexOf('className="mem-legend"', start)) : ''
  ok('包含 mem-bar 根节点', /className="mem-bar[^"]*"/.test(block))
  ok('包含 track / used / reserved / thumb 四层结构', ['mem-bar-track', 'mem-bar-used', 'mem-bar-reserved', 'mem-bar-thumb'].every((c) => block.includes(c)))
  ok('手柄与预留段末端共用比例，端点保留余量', block.includes('style={barStyle}') &&
    home.includes("'--mem-end': Math.min(100, usedPct + reservedPct) / 100") &&
    css.includes('--mem-position: clamp(0.01, var(--mem-end), 0.99)') &&
    /\.mem-bar-thumb\s*\{[^}]*left: calc\(100% \* var\(--mem-position\)\)/.test(css))
  ok('拖动距离与轨道共用量程，探测失败仍按预留值定位', home.includes('memInfo ? memInfo.total : memMax - 1024') &&
    home.includes('memory - 1024, span') && home.includes('(dx / drag.width) * span'))
  ok('中段按 512 MB 对齐，拖到上下限直接到达端点', home.includes('next >= memMax ? memMax') &&
    home.includes('Math.round(next / 512) * 512') && home.includes("setMemory(1024)"))
  ok('拖动时冻结采样并即时定位，自动和刷新才过渡', home.includes('drag ? drag.info : liveInfo') &&
    block.includes("data-motion={drag ? 'direct' : memMotion}") && css.includes('--mem-time: 0ms') &&
    css.includes("[data-motion='auto'] { --mem-time: 220ms") && css.includes("[data-motion='refresh'] { --mem-time: 250ms"))
  ok('拖动提示限制在轨道两端之间', block.includes('className="mem-tip"') && /\.mem-tip\s*\{[^}]*left: clamp\(/.test(css))
  ok('只接受主指针，取消 / 失去捕获 / 窗口失焦都能收尾', home.includes('!e.isPrimary') && home.includes('e.pointerId !== drag.id') &&
    block.includes('onLostPointerCapture={onBarPointerUp}') && block.includes('onPointerCancel={onBarPointerUp}') && home.includes("removeEventListener('blur', cancel)"))
  ok('已用 / 预留 / 剩余和低内存提示均有三语', ['zh-CN', 'zh-TW', 'en'].every((language) => {
    const locale = JSON.parse(read(`src/renderer/src/i18n/locales/${language}/home.json`))
    return ['memUsed', 'memReserved', 'memRemaining', 'memLow'].every((key) => locale[`home.${key}`] && home.includes(`t('home.${key}'`))
  }))
  ok('不再写内联 background / transition', !/style=\{\{[^}]*background/.test(block) && !/transition:/.test(block))
  ok('保留指针与键盘处理', ['onPointerDown', 'onPointerMove', 'onPointerUp', 'onKeyDown'].every((h) => block.includes(h)))
}

console.log('\n拖动条 CSS：基础 + 12 套皮肤 + 极简 / 动效降级')
{
  ok('基础 hc-range 规则存在', /input\[type='range'\]\.hc-range\s*\{/.test(css))
  ok('基础 mem-bar 规则存在', /^\.mem-bar\s*\{/m.test(css))
  ok('各主题在原生滑杆与内存条之间复用手柄', SKINS.slice(1).every((skin) => css.includes(`[data-skin='${skin}'] :is(.mem-bar, .hc-range)`)))
  ok('桌面 32px / 触屏 44px 命中区，手柄不拦截指针', /\.mem-bar\s*\{[^}]*height: 32px/.test(css) &&
    /@media \(pointer: coarse\)[^{]*\{[^}]*\.mem-bar \{ height: 44px/.test(css) && /\.mem-bar-thumb\s*\{[^}]*pointer-events: none/.test(css))
  ok('高对比度和强制色保留手柄边界与预留段', css.includes('--thumb-border: 3px solid var(--text-primary)') && css.includes('--mem-reserved-bg: Highlight'))
  ok('glass 以基础规则为默认档，另有 frosted 玻璃罩覆写', /\[data-skin='glass'\]\[data-frosted='on'\] input\[type='range'\]\.hc-range\s*\{/.test(css))
  for (const skin of SKINS) {
    if (skin === 'glass') continue
    const range = new RegExp(`\\[data-skin='${skin}'\\] input\\[type='range'\\]\\.hc-range\\s*\\{`).test(css)
    const mem = new RegExp(`\\[data-skin='${skin}'\\] \\.mem-bar\\s*\\{`).test(css)
    ok(`${skin}：原生 range 与 mem-bar 都有主题规则`, range && mem)
  }
  ok('Material expressive 档有加大手柄', /\[data-skin='material'\]\[data-material='expressive'\] input\[type='range'\]\.hc-range\s*\{/.test(css))
  ok('极简模式覆写 range 与 mem-bar', /\[data-skin\]\[data-mode='minimal'\] input\[type='range'\]\.hc-range\s*\{/.test(css) && /\[data-skin\]\[data-mode='minimal'\] \.mem-bar\s*\{/.test(css))
  ok('减少动态效果关闭手柄、分段与提示过渡', /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.mem-bar-thumb[\s\S]*?transition: none/.test(css) &&
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.mem-bar \{[^}]*--mem-time: 0ms;[^}]*transition: none;/.test(css) &&
    /\[data-reduced-motion='true'\][^}]*\.mem-bar \{[^}]*--mem-time: 0ms;/.test(css))
}

console.log('\n滚动条：12 套皮肤 + BA 资源切换条 + 极简模式')
{
  for (const skin of SKINS) {
    const has = (suffix) => new RegExp(`\\[data-skin='${skin}'\\] ::-webkit-scrollbar${suffix}\\s*\\{`).test(css)
    ok(
      `${skin}：轨道 / 滑块 / 悬停 / 拖动 / 尺寸齐全`,
      has('') && has('-track') && has('-thumb') && has('-thumb:hover') && has('-thumb:active')
    )
  }
  ok('glass frosted 有玻璃轨道与滑块', /\[data-skin='glass'\]\[data-frosted='on'\] ::-webkit-scrollbar-track\s*\{/.test(css) && /\[data-skin='glass'\]\[data-frosted='on'\] ::-webkit-scrollbar-thumb\s*\{/.test(css))
  ok('BA 资源切换条横向滚动条有专属样式（高特异性）', [
    "[data-skin='ba'] .ba-student-resource-tabs::-webkit-scrollbar {",
    "[data-skin='ba'] .ba-student-resource-tabs::-webkit-scrollbar-track {",
    "[data-skin='ba'] .ba-student-resource-tabs::-webkit-scrollbar-thumb {",
    "[data-skin='ba'] .ba-student-resource-tabs::-webkit-scrollbar-thumb:hover {"
  ].every((sel) => css.includes(sel)))
  ok('极简模式覆写滚动条', /\[data-skin\]\[data-mode='minimal'\] ::-webkit-scrollbar\s*\{/.test(css) && /\[data-skin\]\[data-mode='minimal'\] ::-webkit-scrollbar-thumb\s*\{/.test(css))
  ok('不写 scrollbar-width: thin（会让 Chromium 退回系统灰色滚动条）', !/scrollbar-width\s*:\s*thin/.test(cssNoComments))
  ok('同一皮肤不保留旧的分散滚动条规则（集中维护）', (css.match(/\[data-skin='github'\] ::-webkit-scrollbar-thumb\s*\{/g) || []).length === 1)
}

console.log('\nPCL2 主题已移除（0.8.8-dev6）')
{
  const rows = read('src/renderer/src/pages/settings/rows.tsx')
  ok('CSS 不再有 pcl2 皮肤规则', !css.includes("[data-skin='pcl2']"))
  ok('设置页主题下拉不再提供 pcl2 选项', !/value:\s*'pcl2'/.test(rows))
  for (const lang of ['zh-CN', 'zh-TW', 'en']) {
    ok(`${lang} 不再保留 settings.row.pcl2 文案`, !read(`src/renderer/src/i18n/locales/${lang}/core.json`).includes('settings.row.pcl2'))
  }
  ok('Rust 校验不再接受 pcl2 皮肤', !/validate_setting[\s\S]*?"experimental" => Some\(&\[[^\]]*pcl2/.test(read('src-tauri/src/storage.rs')))
}

console.log('\n我的世界皮肤：白色羊毛 / 深板岩背景与像素字体')
{
  const mcDir = resolve(ROOT, 'src/renderer/src/assets/minecraft')
  const pngSize = (file) => {
    const buf = readFileSync(resolve(mcDir, file))
    return buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
      : null
  }
  ok('white_wool.png 存在且为 16×16 PNG', pngSize('white_wool.png')?.w === 16 && pngSize('white_wool.png')?.h === 16)
  ok('deepslate.png 存在且为 16×16 PNG', pngSize('deepslate.png')?.w === 16 && pngSize('deepslate.png')?.h === 16)
  const font = readFileSync(resolve(mcDir, 'ark-pixel-12px-proportional-zh_hans.woff2'))
  ok('像素字体 woff2 存在且文件头正确', font.subarray(0, 4).toString('latin1') === 'wOF2' && font.length > 100_000)
  ok('字体 OFL 许可证随素材分发', existsSync(resolve(mcDir, 'OFL.txt')) && /SIL Open Font License/i.test(read('src/renderer/src/assets/minecraft/OFL.txt')))
  ok('素材来源文档记录了纹理与字体来源', /white_wool\.png[\s\S]*deepslate\.png[\s\S]*Ark Pixel Font/.test(read('src/renderer/src/assets/minecraft/SOURCES.md')))
  ok('CSS 声明了 HCMCL Ark Pixel @font-face', /@font-face\s*\{[\s\S]*?font-family:\s*'HCMCL Ark Pixel'[\s\S]*?\.woff2/.test(css))
  ok('Minecraft 皮肤字体使用内置像素字体', /\[data-skin='minecraft'\] body,[\s\S]*?font-family:\s*'HCMCL Ark Pixel'/.test(css))
  ok('浅色背景使用 white_wool.png，深色使用 deepslate.png', /\[data-skin='minecraft'\] \.app-background,[\s\S]*?url\('\.\/assets\/minecraft\/white_wool\.png'\)/.test(css) && /\[data-skin='minecraft'\]\[data-theme='dark'\] \.app-background,[\s\S]*?url\('\.\/assets\/minecraft\/deepslate\.png'\)/.test(css))
  ok('背景启用像素化渲染', /image-rendering:\s*pixelated/.test(css))
}

console.log('\n版本号五处一致')
{
  const pkg = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'))
  const cargoToml = read('src-tauri/Cargo.toml')
  const cargoPkg = (cargoToml.match(/\[package\][\s\S]*?\nversion\s*=\s*"([^"]+)"/) || [])[1]
  const cargoLock = read('src-tauri/Cargo.lock')
  const lockPkg = (cargoLock.match(/name = "hcmcl-tauri"\r?\nversion = "([^"]+)"/) || [])[1]
  const versions = [pkg.version, lock.version, lock.packages?.['']?.version, tauri.version, cargoPkg, lockPkg]
  ok('package / package-lock / tauri.conf / Cargo 版本一致', versions.every((v) => v && v === pkg.version), versions.join(' / '))
  ok('Android versionCode 为整数', Number.isInteger(tauri.bundle?.android?.versionCode))
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`)
process.exit(fail === 0 ? 0 : 1)
