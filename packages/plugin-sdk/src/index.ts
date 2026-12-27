// 外部插件开发者使用的类型定义；运行时实现见 src/sdk.js（由启动器注入 iframe）。
import type { Permission } from '@hcmcl/plugin-manifest'

export interface HcmHostState {
  pluginId: string
  pluginVersion: string
  locale: 'zh-CN' | 'zh-TW' | 'en'
  theme: 'light' | 'dark'
  launcherVersion: string
  platform: string
  settings: Record<string, unknown>
  account: { id: string; name: string; skinUrl?: string } | null
  selectedVersion: { id: string; name: string; loader: string | null; loaderVersion: string | null } | null
  installed: Array<{ id: string; name: string; loader: string | null; loaderVersion: string | null }>
}

export interface HcmCall {
  (capability: string, args?: unknown): Promise<unknown>
}

export interface HcmSdk {
  ready(): void
  call: HcmCall
  getState(): HcmHostState | null
  on(event: 'init' | 'update' | 'dispose' | string, listener: (detail: unknown) => void): () => void
  navigate(pageId: string): void
  log(message: string): void
  toast(message: string): Promise<unknown>
  storage: {
    get(key: string): Promise<unknown>
    set(key: string, value: unknown): Promise<unknown>
    remove(key: string): Promise<unknown>
  }
}

export type PluginPermission = Permission

export interface PluginMessage {
  ticket: string
  source: 'hcm-plugin' | 'hcm-host'
  type: 'ready' | 'call' | 'log' | 'navigate' | 'init' | 'update' | 'event' | 'result' | 'dispose'
  payload?: unknown
}

declare global {
  interface Window {
    hcm: HcmSdk
  }
}
