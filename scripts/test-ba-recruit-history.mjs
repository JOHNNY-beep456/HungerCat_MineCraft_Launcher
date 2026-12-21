/**
 * BA 招募彩蛋「历史招募」回归测试。
 *
 * 前半段用 esbuild 把真实的 `ba-recruit/storage.ts`（stub 掉立绘模块）打成内存 bundle，
 * 在 Node 里用内存 localStorage 跑数据逻辑：旧快照迁移、追加、签名、资源校验、损坏条目、
 * 30 条上限、字符预算裁剪、清空历史与清空收藏。后半段做源码级断言（三页签、历史卡片、
 * 签名预览、三语文案与 CSS 类），防止 UI 接线或文案漏改。
 *
 * 运行：node scripts/test-ba-recruit-history.mjs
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

class MemoryStorage {
  constructor() { this.map = new Map() }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null }
  setItem(key, value) { this.map.set(String(key), String(value)) }
  removeItem(key) { this.map.delete(String(key)) }
  clear() { this.map.clear() }
  key(index) { return [...this.map.keys()][index] ?? null }
  get length() { return this.map.size }
}

const local = new MemoryStorage()
globalThis.localStorage = local
globalThis.window = { localStorage: local }

const bundled = await build({
  stdin: {
    contents: `
      export * from './storage'
      export { STUDENTS, STUDENT_BY_ID, REWARD_KIND_BY_RARITY } from './data'
    `,
    resolveDir: resolve(ROOT, 'src/renderer/src/pages/ba-recruit'),
    loader: 'ts',
    sourcefile: 'ba-recruit-test-entry.ts'
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'stub-portraits',
      setup(build) {
        build.onResolve({ filter: /^\.\/portraits$/ }, () => ({ path: 'portraits-stub', namespace: 'stub' }))
        build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: `export const PORTRAITS = new Proxy({}, { get: (_, key) => 'stub:' + String(key) })`,
          loader: 'js'
        }))
      }
    }
  ]
})
const module = { exports: {} }
new Function('module', 'exports', 'require', bundled.outputFiles[0].text)(module, module.exports, () => {
  throw new Error('unexpected require in storage bundle')
})
const st = module.exports
const { emptyRecruitState, loadRecruitState, saveRecruitState, applyRecruitResults, clearRecruitHistory } = st
const students = st.STUDENTS
const blue = students.find((s) => s.rarity === 'blue')
const gold = students.find((s) => s.rarity === 'gold')
const rainbow = students.find((s) => s.rarity === 'rainbow')
const student = { blue, gold, rainbow }

function resource(slug, rarity, source = 'modrinth') {
  const kind = st.REWARD_KIND_BY_RARITY[rarity]
  return {
    key: `${source}:${slug}`,
    kind,
    source,
    slug,
    name: `Resource ${slug}`,
    description: `Description for ${slug}`,
    pageUrl: source === 'modrinth' ? `https://modrinth.com/${kind}/${slug}` : `https://www.curseforge.com/minecraft/${kind}/${slug}`
  }
}

function singleDraw(rarity, slug, at, signature = 'data:image/png;base64,AAAA') {
  const s = student[rarity]
  return {
    results: [{ studentId: s.id, rarity: s.rarity }],
    resources: [resource(slug, rarity)],
    signature,
    at
  }
}

console.log('\n历史招募数据逻辑（真实 storage.ts bundle）')
{
  local.clear()
  const empty = loadRecruitState()
  ok('空存储返回空状态且含 history: []', empty.history.length === 0 && Object.keys(empty.students).length === 0)

  const s1 = singleDraw('blue', 'pack-a', 1000)
  const one = applyRecruitResults(empty, s1.results, s1.resources, s1.signature, s1.at)
  ok('单发后历史追加 1 条，字段完整', one.history.length === 1 && one.history[0].count === 1 && one.history[0].at === 1000 &&
    one.history[0].signature === s1.signature && one.history[0].results[0].resource.slug === 'pack-a' && Boolean(one.history[0].id))
  ok('学生收藏与 lastResults 同步更新', one.students[blue.id].count === 1 && one.lastResults[0].resource.slug === 'pack-a' && one.lastSignedAt === 1000)

  // 十连：结果数 10，含多种稀有度
  const tenResults = []
  const tenResources = []
  for (let i = 0; i < 10; i += 1) {
    const rarity = i === 0 ? 'rainbow' : i < 4 ? 'gold' : 'blue'
    const s = student[rarity]
    tenResults.push({ studentId: s.id, rarity: s.rarity })
    tenResources.push(resource(`ten-${i}`, rarity, i % 2 === 0 ? 'curseforge' : 'modrinth'))
  }
  const two = applyRecruitResults(one, tenResults, tenResources, 'data:image/png;base64,BBBB', 2000)
  ok('十连后历史追加第 2 条（旧→新）', two.history.length === 2 && two.history[0].at === 1000 && two.history[1].at === 2000)
  ok('十连历史 count=10 且含 10 条结果与对应资源 kind', two.history[1].count === 10 && two.history[1].results.length === 10 &&
    two.history[1].results.every((r) => r.resource.kind === st.REWARD_KIND_BY_RARITY[r.rarity]))
  ok('十连签名独立保存，lastSignature 更新', two.history[1].signature === 'data:image/png;base64,BBBB' && two.lastSignature === 'data:image/png;base64,BBBB')

  saveRecruitState(two)
  const reloaded = loadRecruitState()
  ok('刷新后从 localStorage 读回 2 条历史', reloaded.history.length === 2 && reloaded.history[1].signature === 'data:image/png;base64,BBBB' &&
    reloaded.history[1].results.length === 10)
}

console.log('\n旧快照迁移与显式清空历史')
{
  local.clear()
  const base = applyRecruitResults(emptyRecruitState(), [{ studentId: gold.id, rarity: 'gold' }], [resource('legacy-mod', 'gold')], 'data:image/png;base64,LEGACY', 3000)
  const legacy = JSON.parse(JSON.stringify(base))
  delete legacy.history
  local.setItem(st.RECRUIT_STORAGE_KEY, JSON.stringify(legacy))
  const loaded = loadRecruitState()
  ok('无 history 字段的旧 v1 快照自动补 1 条历史', loaded.history.length === 1 && loaded.history[0].at === 3000 &&
    loaded.history[0].count === 1 && loaded.history[0].signature === 'data:image/png;base64,LEGACY' && loaded.history[0].results[0].resource.slug === 'legacy-mod')
  ok('迁移不重复（再次读取仍为 1 条）', loadRecruitState().history.length === 1)

  const cleared = clearRecruitHistory(loaded)
  saveRecruitState(cleared)
  const reloadedCleared = loadRecruitState()
  ok('清空历史只清 history，学生收藏 / lastResults / 签名保留', reloadedCleared.history.length === 0 &&
    reloadedCleared.students[gold.id].count === 1 && reloadedCleared.lastResults.length === 1 && reloadedCleared.lastSignature === 'data:image/png;base64,LEGACY')
  ok('显式 history: [] 不会被旧快照迁移逻辑复活', reloadedCleared.history.length === 0)
}

console.log('\n损坏条目、上限与字符预算')
{
  local.clear()
  const good = applyRecruitResults(emptyRecruitState(), [{ studentId: blue.id, rarity: 'blue' }], [resource('ok-pack', 'blue')], 'data:image/png;base64,QQQQ', 4000)
  const snapshot = JSON.parse(JSON.stringify(good))
  snapshot.history.push(
    null,
    { id: '', at: 5000, count: 1, signature: null, results: good.history[0].results },
    { id: 'dup-id', at: 6000, count: 1, signature: 'javascript:evil', results: good.history[0].results },
    { id: 'dup-id', at: 7000, count: 1, signature: null, results: good.history[0].results },
    { id: 'wrong-kind', at: 8000, count: 1, signature: null, results: [{ studentId: blue.id, rarity: 'blue', resource: resource('wrong', 'gold') }] },
    { id: 'no-results', at: 9000, count: 10, signature: null, results: [] }
  )
  local.setItem(st.RECRUIT_STORAGE_KEY, JSON.stringify(snapshot))
  const cleaned = loadRecruitState()
  ok('损坏条目逐条跳过，非法签名变 null，重复 id 只留第一条', cleaned.history.length === 2 &&
    cleaned.history[0].id.startsWith('recruit-4000-') && cleaned.history[1].id === 'dup-id' && cleaned.history[1].signature === null)

  let capped = emptyRecruitState()
  for (let i = 0; i < 35; i += 1) {
    const d = singleDraw('blue', `cap-${i}`, 10_000 + i * 1000)
    capped = applyRecruitResults(capped, d.results, d.resources, d.signature, d.at)
  }
  ok('历史最多保留最新 30 条', capped.history.length === st.MAX_HISTORY_ENTRIES && capped.history[0].at === 15_000 &&
    capped.history[capped.history.length - 1].at === 44_000)
  ok('历史条目 id 唯一', new Set(capped.history.map((e) => e.id)).size === capped.history.length)

  let budget = emptyRecruitState()
  const hugeSignature = `data:image/png;base64,${'A'.repeat(900_000)}`
  for (let i = 0; i < 6; i += 1) {
    const d = singleDraw('gold', `big-${i}`, 60_000 + i * 1000, hugeSignature)
    budget = applyRecruitResults(budget, d.results, d.resources, d.signature, d.at)
  }
  ok('超过字符预算时从最旧记录开始裁剪，最新记录保留', budget.history.length >= 1 && budget.history.length < 6 &&
    budget.history[budget.history.length - 1].at === 65_000 && JSON.stringify(budget).length <= 3_000_000)
}

console.log('\nUI 接线与三语文案（源码断言）')
{
  const page = read('src/renderer/src/pages/BaRecruitPage.tsx')
  ok('Tab 包含 history 且页签使用 tab.history 文案', /type Tab = 'recruit' \| 'students' \| 'history'/.test(page) && /value: 'history'/.test(page) && /ba\.recruit\.tab\.history/.test(page))
  ok('当前结果与历史共用 RecruitResultCard', /function RecruitResultCard\(/.test(page) && (page.match(/<RecruitResultCard/g) || []).length >= 2)
  ok('历史视图 / 历史卡片 / 分页加载 / 清空历史均存在', ['RecruitHistoryView', 'HistorySessionCard', 'HISTORY_PAGE_SIZE', 'ba.recruit.history.loadMore', 'clearRecruitHistory'].every((s) => page.includes(s)))
  ok('历史结果卡可展开资源详情与原页外链', /ba\.recruit\.history\.showDetail/.test(page) && /ba\.recruit\.history\.hideDetail/.test(page) && /openExternal\(item\.resource\.pageUrl!\)/.test(page))
  ok('签名缩略图可点击预览，Esc / 关闭按钮 / 点击遮罩可关闭', /previewSignature/.test(page) && /event\.key === 'Escape'/.test(page) && /ba-signature-preview-overlay/.test(page) && /ba\.recruit\.history\.closePreview/.test(page))
  ok('历史只在签名成功 + 资源真实抽取成功后才写入（applyRecruitResults 位于 fetch 之后）', /await fetchRecruitResources\(results\)[\s\S]*?applyRecruitResults\(stateRef\.current, results, resources, signature, now\)/.test(page))
  ok('资源抽取失败分支不写历史', /catch \(err\) \{[\s\S]*?setDrawError\(message\)/.test(page) && !/catch \(err\) \{[\s\S]{0,400}applyRecruitResults/.test(page))
  ok('清空收藏仍重置全部并关闭签名预览', /emptyRecruitState\(\)/.test(page) && /setPreviewSignature\(null\)/.test(page))

  const keys = [
    'ba.recruit.tab.history',
    'ba.recruit.history.emptyTitle',
    'ba.recruit.history.emptyDesc',
    'ba.recruit.history.sessions',
    'ba.recruit.history.clear',
    'ba.recruit.history.clearConfirm',
    'ba.recruit.history.viewSignature',
    'ba.recruit.history.signaturePreview',
    'ba.recruit.history.closePreview',
    'ba.recruit.history.showDetail',
    'ba.recruit.history.hideDetail',
    'ba.recruit.history.loadMore'
  ]
  for (const lang of ['zh-CN', 'zh-TW', 'en']) {
    const dict = JSON.parse(read(`src/renderer/src/i18n/locales/${lang}/ba.json`))
    ok(`${lang} 新增历史招募文案齐全`, keys.every((k) => typeof dict[k] === 'string' && dict[k].length > 0))
    ok(`${lang} 清空收藏确认文案提到历史`, /历史|歷史|history/i.test(dict['ba.recruit.students.resetConfirm']))
  }

  const css = read('src/renderer/src/index.css')
  ok('历史招募与签名预览样式存在', ['.ba-history-card', '.ba-history-head', '.ba-history-badge', '.ba-recruit-history-list',
    '.ba-result-detail-wrap', '.ba-result-detail-toggle', '.ba-detail-caret', '.ba-signature-preview-dialog', '.ba-signature-preview-frame'].every((sel) => css.includes(sel)))
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`)
process.exit(fail === 0 ? 0 : 1)
