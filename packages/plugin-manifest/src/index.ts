// HCMCL 插件清单。与主版 Rust 宿主同步，兼容 CE API v1。
// 纯数据校验：不依赖 Node / 浏览器 API，便于启动器、服务端与 CLI 复用。

export const PLUGIN_API_VERSION = 1
export const MAX_PACKAGE_BYTES = 20 * 1024 * 1024
export const MAX_ENTRY_BYTES = 20 * 1024 * 1024
export const MAX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024
export const MAX_ARCHIVE_ENTRIES = 2000
export const MAX_PLUGIN_ID = 128
export const MAX_PERMISSIONS = 64

export type Permission =
  | 'accounts:read'
  | 'accounts:write'
  | 'versions:read'
  | 'versions:install'
  | 'versions:launch'
  | 'instances:manage'
  | 'resources:search'
  | 'modpack:import'
  | 'modpack:export'
  | 'files:gameDir'
  | 'files:pick'
  | 'storage:own'
  | 'storage:secret'
  | 'ui:toast'
  | 'ui:openExternal'
  | 'system:read'
  | `net:origins:${string}`

export interface Author {
  name: string
  url?: string
}

export interface PageContribution {
  id: string
  titleKey: string
  icon?: string
  order?: number
  entry: string
  protected?: boolean
}

export interface HomeContribution {
  id: string
  entry: string
  priority?: number
}

export interface SettingsContribution {
  id: string
  titleKey: string
  schema: unknown[]
}

export interface CommandContribution {
  id: string
  titleKey: string
  capability?: string
  args?: unknown
}

export interface ThemeContribution {
  id: string
  name: string
  entry: string
}

export interface Contributions {
  pages?: PageContribution[]
  home?: HomeContribution[]
  settings?: SettingsContribution[]
  commands?: CommandContribution[]
  themes?: ThemeContribution[]
}

export interface PluginManifest {
  schemaVersion: 1
  id: string
  name: string
  version: string
  apiVersion: typeof PLUGIN_API_VERSION
  description: string
  author: Author
  license: string
  repository?: string
  homepage?: string
  engines?: { launcher?: string }
  entry: { type: 'web'; page: string }
  contributes?: Contributions
  permissions?: Permission[]
  network?: { origins?: string[] }
}

export interface ManifestValidation {
  ok: boolean
  errors: string[]
  manifest?: PluginManifest
}

const ID = /^[a-z0-9][a-z0-9.-]{1,126}[a-z0-9]$/
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const PERMISSIONS = new Set<Permission>([
  'accounts:read', 'accounts:write', 'versions:read', 'versions:install', 'versions:launch',
  'instances:manage', 'resources:search', 'modpack:import', 'modpack:export', 'files:gameDir',
  'files:pick', 'storage:own', 'storage:secret', 'ui:toast', 'ui:openExternal', 'system:read'
])
const encoder = new TextEncoder()

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && encoder.encode(value).length <= max && !value.includes('\0')
}

export function validPluginId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_PLUGIN_ID && ID.test(value) && !value.includes('..') &&
    !value.startsWith('hcmcl.') && value !== 'data' && value !== 'registry.json' && validRelativePath(value)
}

export function validSemver(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 64 || !SEMVER.test(value) || value.includes('..')) return false
  const [base, build] = value.split('+')
  const [core, ...pre] = base!.split('-')
  const suffix = pre.join('-')
  return core!.split('.').every((n) => BigInt(n) <= 18446744073709551615n) &&
    !build?.startsWith('.') && !build?.endsWith('.') && !suffix.startsWith('.') && !suffix.endsWith('.') &&
    !suffix.split('.').some((n) => /^0\d+$/.test(n))
}

export function validRelativePath(value: unknown): value is string {
  if (!text(value, 1024) || value.startsWith('/') || value.includes('\\') || value.includes(':')) return false
  const parts = value.split('/')
  return parts.length <= 64 && parts.every((part) => text(part, 255) && !/[ .]$|[<>"|?*#%\p{Cc}]/u.test(part) &&
    !/^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[0-9¹²³])$/i.test(part.split('.')[0]!.trimEnd()))
}

function validEntry(value: unknown): boolean {
  return validRelativePath(value) && /[^/]\.html?$/.test(value)
}

export function validOrigin(value: unknown): value is string {
  if (!text(value, 512) || !value.startsWith('https://')) return false
  try {
    const { hostname, origin } = new URL(value)
    return origin === value && /^[a-z0-9.:\[\]-]+$/.test(hostname) && !hostname.endsWith('.') &&
      hostname !== 'localhost' && !hostname.endsWith('.localhost')
  } catch { return false }
}

export function validPermission(value: unknown): value is Permission {
  if (typeof value !== 'string' || value.length > 512) return false
  if (value.startsWith('net:origins:')) return validOrigin(value.slice('net:origins:'.length))
  return PERMISSIONS.has(value as Permission)
}

function checkContributions(raw: unknown, errors: string[]): Contributions | undefined {
  if (raw === undefined) return undefined
  if (!isObject(raw)) {
    errors.push('contributes must be an object')
    return undefined
  }
  const out: Contributions = {}
  for (const key of ['pages', 'home', 'settings', 'commands', 'themes']) {
    const items = raw[key]
    if (Array.isArray(items) && items.some((item) => !isObject(item))) errors.push(`contributes.${key} contains an invalid item`)
  }
  const ids = new Set<string>()
  const unique = (id: unknown, label: string): id is string => {
    if (!text(id, 128) || !/^[a-z0-9][a-z0-9.-]*$/.test(id)) {
      errors.push(`${label} id is invalid`)
      return false
    }
    if (ids.has(id)) {
      errors.push(`${label} id is duplicated: ${id}`)
      return false
    }
    ids.add(id)
    return true
  }
  if (raw.pages !== undefined) {
    if (!Array.isArray(raw.pages) || raw.pages.length > 64) errors.push('contributes.pages must be an array (max 64)')
    else {
      out.pages = []
      for (const [index, item] of raw.pages.entries()) {
        if (!isObject(item) || !unique(item.id, `pages[${index}]`)) continue
        if (!text(item.titleKey, 128)) errors.push(`pages[${index}].titleKey is invalid`)
        if (!validEntry(item.entry)) errors.push(`pages[${index}].entry must be a relative HTML path`)
        if (item.protected !== undefined && item.protected !== false) errors.push(`pages[${index}] cannot be protected`)
        if (item.order !== undefined && !Number.isSafeInteger(item.order)) errors.push(`pages[${index}].order must be an integer`)
        if (item.icon !== undefined && !text(item.icon, 64)) errors.push(`pages[${index}].icon is invalid`)
        out.pages.push({
          id: item.id as string,
          titleKey: String(item.titleKey ?? ''),
          entry: String(item.entry ?? ''),
          icon: typeof item.icon === 'string' ? item.icon : undefined,
          order: typeof item.order === 'number' ? item.order : undefined,
          protected: item.protected === true
        })
      }
    }
  }
  if (raw.home !== undefined) {
    if (!Array.isArray(raw.home) || raw.home.length > 8) errors.push('contributes.home must be an array (max 8)')
    else {
      out.home = []
      for (const [index, item] of raw.home.entries()) {
        if (!isObject(item) || !unique(item.id, `home[${index}]`)) continue
        if (!validEntry(item.entry)) errors.push(`home[${index}].entry must be a relative HTML path`)
        if (item.priority !== undefined && !Number.isSafeInteger(item.priority)) errors.push(`home[${index}].priority must be an integer`)
        out.home.push({
          id: item.id as string,
          entry: String(item.entry ?? ''),
          priority: typeof item.priority === 'number' ? item.priority : undefined
        })
      }
    }
  }
  if (raw.settings !== undefined) {
    if (!Array.isArray(raw.settings) || raw.settings.length > 32) errors.push('contributes.settings must be an array (max 32)')
    else {
      out.settings = []
      for (const [index, item] of raw.settings.entries()) {
        if (!isObject(item) || !unique(item.id, `settings[${index}]`)) continue
        if (!text(item.titleKey, 128)) errors.push(`settings[${index}].titleKey is invalid`)
        if (!Array.isArray(item.schema) || item.schema.length > 128) errors.push(`settings[${index}].schema must be an array`)
        out.settings.push({ id: item.id as string, titleKey: String(item.titleKey ?? ''), schema: Array.isArray(item.schema) ? item.schema : [] })
      }
    }
  }
  if (raw.commands !== undefined) {
    if (!Array.isArray(raw.commands) || raw.commands.length > 64) errors.push('contributes.commands must be an array (max 64)')
    else {
      out.commands = []
      for (const [index, item] of raw.commands.entries()) {
        if (!isObject(item) || !unique(item.id, `commands[${index}]`)) continue
        if (!text(item.titleKey, 128)) errors.push(`commands[${index}].titleKey is invalid`)
        if (item.capability !== undefined && typeof item.capability !== 'string') errors.push(`commands[${index}].capability is invalid`)
        out.commands.push({
          id: item.id as string,
          titleKey: String(item.titleKey ?? ''),
          capability: typeof item.capability === 'string' ? item.capability : undefined,
          args: item.args
        })
      }
    }
  }
  if (raw.themes !== undefined) {
    if (!Array.isArray(raw.themes) || raw.themes.length > 32) errors.push('contributes.themes must be an array (max 32)')
    else {
      out.themes = []
      for (const [index, item] of raw.themes.entries()) {
        if (!isObject(item) || !unique(item.id, `themes[${index}]`)) continue
        if (!text(item.name, 128)) errors.push(`themes[${index}].name is invalid`)
        if (!validRelativePath(item.entry)) errors.push(`themes[${index}].entry must be a safe relative path`)
        out.themes.push({ id: item.id as string, name: String(item.name ?? ''), entry: String(item.entry ?? '') })
      }
    }
  }
  if ((out.pages?.length ?? 0) + (out.home?.length ?? 0) > 64) errors.push('too many pages (max 64 including home)')
  return out
}

export function validateManifest(raw: unknown): ManifestValidation {
  const errors: string[] = []
  if (!isObject(raw)) return { ok: false, errors: ['manifest must be an object'] }
  if (raw.schemaVersion !== 1) errors.push('schemaVersion must be 1')
  if (!validPluginId(raw.id)) errors.push('id must be a reverse-domain id (a-z, 0-9, dot, dash)')
  if (!text(raw.name, 128) || !raw.name.trim() || /\p{Cc}/u.test(raw.name)) errors.push('name must be 1..128 bytes without control characters')
  if (!validSemver(raw.version)) errors.push('version must be semver')
  if (raw.apiVersion !== PLUGIN_API_VERSION) errors.push(`apiVersion must be ${PLUGIN_API_VERSION}`)
  if (!text(raw.description, 4096)) errors.push('description must be 1..4096 characters')
  if (!text(raw.license, 128)) errors.push('license is required')
  if (!isObject(raw.author) || !text(raw.author.name, 128)) errors.push('author.name is required')
  else if (raw.author.url !== undefined && typeof raw.author.url !== 'string') errors.push('author.url must be a string')
  for (const key of ['repository', 'homepage']) {
    const url = raw[key]
    if (url !== undefined && (!text(url, 512) || !/^https:\/\/\S+$/.test(url))) errors.push(`${key} must be https`)
  }
  const entry = raw.entry
  if (!isObject(entry) || entry.type !== 'web' || !validEntry(entry.page)) errors.push('entry must be { type: "web", page: relativeHtmlPath }')
  if (raw.engines !== undefined) {
    if (!isObject(raw.engines) || (raw.engines.launcher !== undefined && !text(raw.engines.launcher, 64))) errors.push('engines.launcher must be a range string')
  }
  const permissions = raw.permissions
  if (permissions !== undefined) {
    if (!Array.isArray(permissions) || permissions.length > MAX_PERMISSIONS) errors.push('permissions must be an array (max 64)')
    else {
      for (const permission of permissions) if (!validPermission(permission)) errors.push(`permission is invalid: ${String(permission)}`)
    }
  }
  if (raw.network !== undefined) {
    if (!isObject(raw.network)) errors.push('network must be an object')
    else if (raw.network.origins !== undefined) {
      if (!Array.isArray(raw.network.origins) || raw.network.origins.length > 32) errors.push('network.origins must be an array (max 32)')
      else for (const origin of raw.network.origins) if (!validOrigin(origin)) errors.push(`network origin is invalid: ${String(origin)}`)
    }
  }
  const contributes = checkContributions(raw.contributes, errors)
  if (errors.length > 0) return { ok: false, errors }
  const origins = new Set((raw.network as PluginManifest['network'])?.origins)
  for (const permission of (permissions as Permission[] | undefined) ?? []) {
    if (permission.startsWith('net:origins:')) origins.add(permission.slice('net:origins:'.length))
  }
  if (origins.size > 32) return { ok: false, errors: ['too many network origins (max 32)'] }
  return {
    ok: true,
    errors: [],
    manifest: {
      ...(raw as unknown as PluginManifest),
      network: { origins: [...origins] },
      contributes,
      permissions: (permissions as Permission[] | undefined) ?? []
    }
  }
}
