// 可信宿主侧能力分发：插件只能调用 manifest 声明过的能力，
// 且每个能力都映射到既有强类型 API；不暴露 window.api 或通用 invoke。
import type { PluginManifest } from '@hcmcl/plugin-manifest'

export type CapabilityContext = {
  revision: string
  local: boolean
  selectAccount: (id: string) => Promise<void>
  launch?: () => Promise<void>
  stop?: () => void
  toast?: (message: string) => void
}

const CAPABILITY_PERMISSION: Record<string, string> = {
  'accounts.list': 'accounts:read',
  'accounts.select': 'accounts:write',
  'versions.list': 'versions:read',
  'versions.install': 'versions:install',
  'runtime.launch': 'versions:launch',
  'runtime.stop': 'versions:launch',
  'system.info': 'system:read',
  'ui.toast': 'ui:toast',
  'ui.openExternal': 'ui:openExternal',
  'storage.get': 'storage:own',
  'storage.set': 'storage:own',
  'storage.remove': 'storage:own'
}

export function capabilityPermission(capability: string): string | null {
  return Object.hasOwn(CAPABILITY_PERMISSION, capability) ? CAPABILITY_PERMISSION[capability] : null
}

export function isDeclared(manifest: PluginManifest, permission: string): boolean {
  const declared = manifest.permissions ?? []
  if (declared.includes(permission as never)) return true
  const origin = permission.startsWith('net:origins:') ? permission.slice('net:origins:'.length) : ''
  return origin !== '' && (manifest.network?.origins ?? []).includes(origin)
}

export function canCall(manifest: PluginManifest, capability: string): boolean {
  const permission = capabilityPermission(capability)
  return permission !== null && isDeclared(manifest, permission)
}

function text(value: unknown, max = 512): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= max && !value.includes('\0') ? value : null
}

function sanitizeAccount(account: Record<string, unknown>): Record<string, unknown> {
  return {
    id: account.id,
    name: account.name,
    skinUrl: account.skinUrl,
    capeUrl: account.capeUrl,
    skinModel: account.skinModel,
    offline: account.offline === true,
    siteName: account.siteName
  }
}

export async function dispatchCapability(
  manifest: PluginManifest,
  pluginId: string,
  capability: string,
  args: unknown,
  context: CapabilityContext
): Promise<unknown> {
  if (!canCall(manifest, capability) || (context.local && ['versions.install', 'ui.openExternal'].includes(capability))) {
    console.warn('插件能力请求被拒绝', pluginId, capability.slice(0, 64))
    throw new Error('capability denied')
  }
  const value = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>
  switch (capability) {
    case 'accounts.list': {
      const accounts = await window.api.accounts.list()
      return accounts.map((account) => sanitizeAccount(account as unknown as Record<string, unknown>))
    }
    case 'accounts.select': {
      const id = text(value.id, 128)
      if (!id) throw new Error('accounts.select requires id')
      await context.selectAccount(id)
      return null
    }
    case 'versions.list': {
      const versions = await window.api.installed.listAll()
      return versions.map((version) => ({
        id: version.id,
        name: version.id,
        loader: version.loader ?? null,
        loaderVersion: null,
        type: version.versionType
      }))
    }
    case 'versions.install': {
      const id = text(value.id, 128)
      if (!id) throw new Error('versions.install requires id')
      const dirId = text(value.dirId, 128) ?? undefined
      return window.api.download.install(id, dirId)
    }
    case 'runtime.launch': {
      if (!context.launch) throw new Error('runtime.launch is unavailable in this host')
      await context.launch()
      return null
    }
    case 'runtime.stop': {
      if (!context.stop) throw new Error('runtime.stop is unavailable in this host')
      context.stop()
      return null
    }
    case 'system.info': {
      const memory = await window.api.system.memory()
      return { platform: window.api.platform, launcherVersion: await window.api.getVersion(), memory }
    }
    case 'ui.toast': {
      const message = text(value.message, 512)
      if (!message) throw new Error('ui.toast requires message')
      context.toast?.(message)
      return null
    }
    case 'ui.openExternal': {
      const url = text(value.url, 2048)
      if (!url || new URL(url).protocol !== 'https:') throw new Error('ui.openExternal only allows https')
      await window.api.shell.openExternal(url)
      return null
    }
    case 'storage.get': {
      const key = text(value.key, 128)
      if (!key) throw new Error('storage.get requires key')
      return window.api.plugins.storeGet(pluginId, context.revision, key)
    }
    case 'storage.set': {
      const key = text(value.key, 128)
      if (!key) throw new Error('storage.set requires key')
      await window.api.plugins.storeSet(pluginId, context.revision, key, value.value ?? null)
      return null
    }
    case 'storage.remove': {
      const key = text(value.key, 128)
      if (!key) throw new Error('storage.remove requires key')
      await window.api.plugins.storeRemove(pluginId, context.revision, key)
      return null
    }
    default:
      throw new Error(`unknown capability: ${capability}`)
  }
}
