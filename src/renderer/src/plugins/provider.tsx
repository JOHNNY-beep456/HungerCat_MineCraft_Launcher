import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { InstalledPlugin } from '@shared/types'
import { BUILTIN_PLUGINS, visibleNav, type NavItem } from '../builtin-plugins'
import { isBaRecruitUnlocked, subscribeBaRecruitUnlock } from '../pages/ba-recruit/unlock'
import { useApp } from '../store'

const DESKTOP = window.api.platform !== 'android' && window.api.platform !== 'ios'
const DISABLED = 'hcmcl.plugins.disabledBuiltins'
const ORDER = 'hcmcl.plugins.navOrder'
const HOME = 'hcmcl.plugins.home'

function readIds(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  } catch { return [] }
}

function saveIds(key: string, ids: string[]): void {
  try { localStorage.setItem(key, JSON.stringify(ids)) } catch { /* 只读环境下仅对当前会话生效 */ }
}

export type ExternalPage = NavItem & { plugin: InstalledPlugin; entry: string; order: number; home: boolean }

// 外部页面 ID 始终带插件命名空间。只声明 entry 的简单插件也有可见入口。
function resolvePages(plugins: InstalledPlugin[]): ExternalPage[] {
  const result: ExternalPage[] = []
  for (const plugin of plugins) {
    if (!plugin.enabled) continue
    const { name, contributes, entry } = plugin.manifest
    const pages = contributes?.pages ?? []
    const homes = contributes?.home ?? []
    const prefix = `plugin:${plugin.id}:`
    for (const page of pages) {
      const suffix = page.titleKey === 'page.title' ? page.id : page.titleKey
      result.push({ plugin, id: prefix + page.id, label: pages.length + homes.length > 1 ? `${name} · ${suffix}` : name,
        entry: page.entry, icon: page.icon || 'plugin', order: page.order ?? 500, home: false })
    }
    for (const home of homes) {
      result.push({ plugin, id: prefix + home.id, label: pages.length + homes.length > 1 ? `${name} · ${home.id}` : name,
        entry: home.entry, icon: 'home', order: -(home.priority ?? 100), home: true })
    }
    if (!pages.length && !homes.length) {
      result.push({ plugin, id: prefix + 'main', label: name, entry: entry.page, icon: 'plugin', order: 500, home: false })
    }
  }
  return result.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

function usePluginState() {
  const { settings, ready, t } = useApp()
  const unlocked = useSyncExternalStore(subscribeBaRecruitUnlock, isBaRecruitUnlocked, () => false)
  const [external, setExternal] = useState<InstalledPlugin[]>([])
  const [loading, setLoading] = useState(DESKTOP)
  const [error, setError] = useState<string | null>(null)
  const [disabled, setDisabled] = useState(() => new Set(DESKTOP ? readIds(DISABLED) : []))
  const [order, setOrder] = useState(() => DESKTOP ? readIds(ORDER) : [])
  const [homeId, setHomeId] = useState(() => DESKTOP ? readIds(HOME)[0] : undefined)
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const seq = ++sequence.current
    try {
      const list = await window.api.plugins.list()
      if (seq !== sequence.current) return
      setExternal(list)
      setError(null)
    } catch (cause) {
      if (seq !== sequence.current) return
      setExternal([])
      setError(String(cause))
    } finally { if (seq === sequence.current) setLoading(false) }
  }, [])

  useEffect(() => {
    if (!DESKTOP || !ready) return
    const off = window.api.plugins.onChanged(() => void refresh())
    void refresh()
    return () => { sequence.current++; off() }
  }, [ready, refresh])

  const builtins = useMemo(() => BUILTIN_PLUGINS.filter((item) => item.page !== 'ba-recruit' ||
    (unlocked && settings.experimental === 'ba' && settings.mode !== 'minimal')), [unlocked, settings.experimental, settings.mode])
  const pages = useMemo(() => resolvePages(external), [external])
  const nav = useMemo(() => {
    const items: NavItem[] = visibleNav(settings, unlocked, disabled)
      .filter(({ id }) => DESKTOP || id !== 'plugin-market')
      .map(({ id, titleKey, icon }) => ({ id, label: t(titleKey), icon }))
    if (DESKTOP) {
      items.push(...pages)
      const ranks = new Map(order.map((id, i) => [id, i]))
      items.sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity))
      items.push({ id: '_plugins', label: t('plugins.manager.title'), icon: 'plugin' })
    }
    return items
  }, [settings.mode, settings.enableMultiplayer, settings.aiEnabled, settings.experimental, unlocked, disabled, pages, order, t])

  function setHome(page?: ExternalPage): void {
    // 不将选择继承给同名插件的下一次安装。
    const id = page ? `${page.id}:${page.plugin.revision}` : undefined
    setHomeId(id)
    saveIds(HOME, id ? [id] : [])
  }
  const home = pages.find((page) => page.home && `${page.id}:${page.plugin.revision}` === homeId)

  async function mutate<T>(request: Promise<T>): Promise<T> {
    try { return await request } finally { await refresh() }
  }
  return {
    nav, builtins, external, pages, home, setHome, loading, error, refresh,
    setNavOrder(ids: string[]) { setOrder(ids); saveIds(ORDER, ids) },
    builtinEnabled: (id: string) => !disabled.has(id),
    setBuiltinEnabled(id: string, enabled: boolean) {
      if (!builtins.some((item) => item.id === id && !item.protected)) return
      const next = new Set(disabled)
      if (enabled) next.delete(id)
      else next.add(id)
      setDisabled(next)
      saveIds(DISABLED, [...next])
    },
    installFile: (path: string) => mutate(window.api.plugins.installFile(path)),
    installMarket: (id: string, version: string) => mutate(window.api.plugins.installMarket(id, version)),
    remove: async (plugin: InstalledPlugin) => { await mutate(window.api.plugins.remove(plugin.id, plugin.revision, true)) },
    setEnabled: async (plugin: InstalledPlugin, enabled: boolean, grants: string[] = []) => {
      await mutate(window.api.plugins.setEnabled(plugin.id, plugin.revision, enabled, grants))
    },
    async disableAll() {
      setHome()
      const failures = []
      for (const plugin of external.filter((p) => p.enabled)) {
        try { await window.api.plugins.setEnabled(plugin.id, plugin.revision, false, []) }
        catch { failures.push(plugin.id) }
      }
      await refresh()
      if (failures.length) throw new Error(t('plugins.safe.failed', { ids: failures.join(', ') }))
    }
  }
}

const PluginContext = createContext<ReturnType<typeof usePluginState> | null>(null)

export function PluginProvider({ children }: { children: ReactNode }): JSX.Element {
  return <PluginContext.Provider value={usePluginState()}>{children}</PluginContext.Provider>
}

export function usePlugins() {
  const state = useContext(PluginContext)
  if (!state) throw new Error('插件宿主尚未初始化')
  return state
}

export function usePluginNav(): NavItem[] { return usePlugins().nav }
