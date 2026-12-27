// 主版内置插件注册表。页面工厂仍由 pages/router 按需加载，首页走原有首屏路径。
export type PageId = string
export type NavItem = { id: PageId; label: string; icon: string }

function builtin(id: string, icon: string, protectedPage = false, name = id) {
  return { id: `hcmcl.${name}`, page: id, icon, titleKey: `nav.${id}`, protected: protectedPage }
}

export const BUILTIN_PLUGINS = [
  builtin('home', 'home', true),
  builtin('homepage', 'palette'),
  builtin('resources', 'cube'),
  builtin('instances', 'box'),
  builtin('multiplayer', 'globe'),
  builtin('chat', 'message', false, 'ai-chat'),
  builtin('downloads', 'download'),
  builtin('accounts', 'user'),
  builtin('plugin-market', 'pluginStore'),
  builtin('settings', 'settings', true),
  builtin('feedback', 'message'),
  builtin('about', 'info'),
  builtin('ba-recruit', 'box')
]

type Visibility = { mode: string; enableMultiplayer: boolean; aiEnabled: boolean; experimental?: string }

export function visibleNav(settings: Visibility, baRecruitUnlocked = false, disabled = new Set<string>()) {
  return BUILTIN_PLUGINS.filter((plugin) => {
    const id = plugin.page
    if (!plugin.protected && disabled.has(plugin.id)) return false
    if (id === 'ba-recruit' && (settings.experimental !== 'ba' || settings.mode === 'minimal' || !baRecruitUnlocked)) return false
    if (settings.mode === 'local' && ['resources', 'downloads', 'about', 'chat', 'plugin-market'].includes(id)) return false
    if (id === 'multiplayer' && !settings.enableMultiplayer) return false
    if (id === 'chat' && !settings.aiEnabled) return false
    return true
  }).map(({ page: id, titleKey, icon }) => ({ id, titleKey, icon }))
}

export function isPageVisible(settings: Visibility, page: PageId, unlocked = false, disabled = new Set<string>()): boolean {
  return visibleNav(settings, unlocked, disabled).some((item) => item.id === page)
}
