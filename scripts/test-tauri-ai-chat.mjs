/**
 * AI 主窗对话页的离线回归：直接执行真实导航显隐函数，并检查路由与既有 AI 桥接线。
 * 不替代真实 React/WebView、网络对话或原生悬浮球验收。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

let passed = 0
let failed = 0
async function test(label, run) {
  try { await run(); passed++; console.log(`  ok   ${label}`) }
  catch (error) { failed++; console.error(`  FAIL ${label}: ${error.stack ?? error.message}`) }
}
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

await test('对话导航仅在 AI 开启且非本地模式时显示', () => {
  const navigation = read('src/renderer/src/builtin-plugins/index.ts')
  const { outputText, reportDiagnostics } = ts.transpileModule(navigation, {
    fileName: 'index.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  assert.ok(!(reportDiagnostics ?? []).some((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error))
  const module = { exports: {} }
  vm.runInNewContext(outputText, { module, exports: module.exports, isBaRecruitUnlocked: () => false })
  const ids = (settings, unlocked = false) => Array.from(
    module.exports.visibleNav({ mode: 'normal', enableMultiplayer: false, ...settings }, unlocked),
    (item) => item.id
  )
  assert.ok(!ids({ aiEnabled: false }).includes('chat'))
  assert.ok(ids({ aiEnabled: true }).includes('chat'))
  assert.ok(!ids({ aiEnabled: true, mode: 'local' }).includes('chat'))
  assert.equal(module.exports.isPageVisible({ mode: 'normal', enableMultiplayer: false, aiEnabled: true }, 'chat'), true)
  assert.equal(module.exports.isPageVisible({ mode: 'normal', enableMultiplayer: false, aiEnabled: false }, 'chat'), false)
  assert.equal(module.exports.isPageVisible({ mode: 'normal', enableMultiplayer: false, aiEnabled: true }, 'chat', false, new Set(['hcmcl.ai-chat'])), false)
  assert.ok(!ids({ aiEnabled: true, experimental: 'ba' }).includes('ba-recruit'))
  assert.ok(ids({ aiEnabled: true, experimental: 'ba' }, true).includes('ba-recruit'))
  assert.ok(!ids({ aiEnabled: true, experimental: 'tui' }, true).includes('ba-recruit'))
  assert.ok(!module.exports.visibleNav({ mode: 'minimal', enableMultiplayer: false, aiEnabled: true, experimental: 'ba' }, true).some((item) => item.id === 'ba-recruit'))
})

await test('BA 抽卡解锁标记持久保存并通知导航刷新', () => {
  const source = read('src/renderer/src/pages/ba-recruit/unlock.ts')
  const { outputText, reportDiagnostics } = ts.transpileModule(source, {
    fileName: 'unlock.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  assert.ok(!(reportDiagnostics ?? []).some((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error))
  const values = new Map()
  const listeners = new Map()
  const window = {
    addEventListener: (name, callback) => listeners.set(name, [...(listeners.get(name) ?? []), callback]),
    removeEventListener: (name, callback) => listeners.set(name, (listeners.get(name) ?? []).filter((item) => item !== callback)),
    dispatchEvent: (event) => { for (const callback of listeners.get(event.type) ?? []) callback(event); return true }
  }
  const module = { exports: {} }
  vm.runInNewContext(outputText, {
    module,
    exports: module.exports,
    localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    window,
    Event
  })
  assert.equal(module.exports.isBaRecruitUnlocked(), false)
  let changes = 0
  const unsubscribe = module.exports.subscribeBaRecruitUnlock(() => changes++)
  module.exports.unlockBaRecruit()
  assert.equal(module.exports.isBaRecruitUnlocked(), true)
  assert.equal(changes, 1)
  for (const callback of listeners.get('storage') ?? []) callback(new Event('storage'))
  assert.equal(changes, 2)
  unsubscribe()
  assert.ok(!(listeners.get('hcmcl:ba-recruit-unlock-changed') ?? []).length)
  assert.ok(!(listeners.get('storage') ?? []).length)
})

await test('对话路由有 AI 开关兜底并复用既有聊天、取消和重置桥', () => {
  const router = read('src/renderer/src/builtin-plugins/routes.tsx')
  assert.match(router, /case 'chat':\s*\/\/[^\n]*\s*if \(!aiEnabled\) return <HomeRoute \/>\s*return <AiChatPage \/>/u)
  const page = read('src/renderer/src/pages/AiChatPage.tsx')
  for (const call of ['window.api.ai.chat(', 'window.api.ai.cancel()', 'window.api.ai.reset()']) assert.ok(page.includes(call), `缺少 ${call}`)
  for (const locale of ['zh-CN', 'zh-TW', 'en']) {
    const core = JSON.parse(read(`src/renderer/src/i18n/locales/${locale}/core.json`))
    assert.equal(typeof core['nav.chat'], 'string')
    assert.ok(core['nav.chat'].length > 0)
    assert.equal(typeof core['nav.ba-recruit'], 'string')
    assert.ok(core['nav.ba-recruit'].length > 0)
  }
})

console.log(`结果：${passed} 通过 / ${failed} 失败`)
if (failed) process.exitCode = 1
