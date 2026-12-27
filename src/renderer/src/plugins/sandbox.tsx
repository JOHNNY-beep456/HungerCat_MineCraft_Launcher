// 只有新 iframe 的首次握手使用 window.postMessage；后续通信固定在该文档的独立端口。
import { useEffect, useRef, useState } from 'react'
import { activeGameDir, useApp } from '../store'
import { useRuntimeActions } from '../runtime'
import { Button } from '../components/ui'
import { canCall, dispatchCapability } from './capabilities'
import { usePluginNav, type ExternalPage } from './provider'

const MAX_MESSAGE = 1024 * 1024

function fits(message: unknown): boolean {
  try {
    const json = JSON.stringify(message)
    return json.length <= MAX_MESSAGE && new TextEncoder().encode(json).length <= MAX_MESSAGE
  } catch { return false }
}

export function PluginFrame({ page }: { page: ExternalPage }): JSX.Element {
  const { plugin: { id, manifest, revision }, entry } = page
  const { effectiveTheme, locale, selectedAccount, selectAccount, settings, requestNavigate, t } = useApp()
  const { launch, stopLaunch } = useRuntimeActions()
  const nav = usePluginNav()
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [toast, setToast] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const update = useRef<() => void>()
  const current = useRef({ effectiveTheme, locale, selectedAccount, settings, selectAccount, nav, requestNavigate, launch, stopLaunch })
  current.current = { effectiveTheme, locale, selectedAccount, settings, selectAccount, nav, requestNavigate, launch, stopLaunch }

  useEffect(() => {
    let active = true
    let ticket = ''
    let port: MessagePort | undefined
    let timer = 0
    let start = performance.now()
    let calls = 0
    let lastRequest = 0
    let initialized = false
    const timeout = window.setTimeout(() => { if (!port) setFailed(true) }, 15000)
    const close = (token: string): void => { void window.api.plugins.closeFrame(token).catch(() => {}) }
    const send = (type: string, payload?: unknown): void => {
      if (!active || !port) return
      port.postMessage({ source: 'hcm-host', ticket, type, payload })
    }

    const init = async (): Promise<void> => {
      const [launcherVersion, versions] = await Promise.all([
        window.api.getVersion().catch(() => ''),
        canCall(manifest, 'versions.list') ? window.api.installed.listAll().catch(() => []) : []
      ])
      if (!active) return
      const installed = versions.map((v) => ({ id: v.id, name: v.id, loader: v.loader ?? null, loaderVersion: null }))
      update.current = () => {
        const ctx = current.current
        const account = canCall(manifest, 'accounts.list') && ctx.selectedAccount
        const state = {
          pluginId: id, pluginVersion: manifest.version, platform: window.api.platform, launcherVersion,
          locale: ctx.locale, theme: ctx.effectiveTheme, settings: {},
          account: account ? { id: account.id, name: account.name, skinUrl: account.skinUrl } : null,
          selectedVersion: installed.find((v) => v.id === ctx.settings.selectedVersionId) ?? null, installed
        }
        send(initialized ? 'update' : 'init', fits(state) ? state : { ...state, installed: [], account: null })
        initialized = true
      }
      update.current()
    }

    const receive = ({ data }: MessageEvent): void => {
      if (!active || data?.source !== 'hcm-plugin' || data.ticket !== ticket) return
      const now = performance.now()
      if (now - start >= 1000) { start = now; calls = 0 }
      if (++calls > 32 || !fits(data)) return
      const { pageId, capability, requestId, args, message } = data.payload ?? {}
      const ctx = current.current
      if (data.type === 'navigate' && typeof pageId === 'string') {
        const own = `plugin:${id}:${pageId}`
        const target = ctx.nav.find((item) => item.id === own) ?? ctx.nav.find((item) => item.id === pageId)
        if (target) ctx.requestNavigate(target.id)
        return
      }
      if (data.type === 'log' && typeof message === 'string') console.debug(`[插件 ${id}]`, message.slice(0, 2000))
      if (data.type !== 'call' || typeof capability !== 'string' || capability.length > 64 ||
          !Number.isSafeInteger(requestId) || requestId <= lastRequest) return
      lastRequest = requestId
      void dispatchCapability(manifest, id, capability, args, {
        revision, local: ctx.settings.mode === 'local', selectAccount: ctx.selectAccount,
        launch: async () => {
          if (!ctx.selectedAccount || !ctx.settings.selectedVersionId) throw new Error('no selection')
          await ctx.launch({ versionId: ctx.settings.selectedVersionId, accountId: ctx.selectedAccount.id,
            gameDir: activeGameDir(ctx.settings), memoryMb: ctx.settings.memoryMb })
        },
        stop: ctx.stopLaunch,
        toast: (text) => {
          setToast(text)
          window.clearTimeout(timer)
          timer = window.setTimeout(() => setToast(''), 3000)
        }
      }).then((value) => {
        const result = { requestId, ok: true, value }
        send('result', fits(result) ? result : { requestId, ok: false, error: 'result too large' })
      }, () => send('result', { requestId, ok: false, error: 'capability denied or unavailable' }))
    }

    const ready = (event: MessageEvent): void => {
      if (!active || !ticket || port || !frame.current || event.source !== frame.current.contentWindow || event.origin !== 'null') return
      const data = event.data
      if (data?.source !== 'hcm-plugin' || data.type !== 'ready' || data.ticket !== ticket || event.ports.length !== 1 || !fits(data)) return
      window.clearTimeout(timeout)
      port = event.ports[0]
      port.onmessage = receive
      void init()
    }
    window.addEventListener('message', ready)
    void window.api.plugins.openFrame(id, revision, entry).then((result) => {
      if (!active) { close(result.ticket); return }
      ticket = result.ticket
      setSrc(result.url)
    }, () => { if (active) setFailed(true) })
    return () => {
      window.removeEventListener('message', ready)
      window.clearTimeout(timeout)
      window.clearTimeout(timer)
      send('dispose')
      active = false
      port?.close()
      update.current = undefined
      if (ticket) close(ticket)
    }
    // 路由用 revision 与运行模式作 key；同版本刷新注册表不重新建帧。
  }, [id, revision, entry])

  useEffect(() => { update.current?.() }, [effectiveTheme, locale, selectedAccount, settings.selectedVersionId])

  if (failed) return <div className="flex h-full flex-col items-center justify-center gap-4">
    <p>{t('plugins.frame.failed', { name: manifest.name })}</p>
    <Button onClick={() => requestNavigate('_plugins')}>{t('plugins.manager.title')}</Button>
  </div>
  return <div className="relative h-full w-full">
    {src && <iframe ref={frame} sandbox="allow-scripts" referrerPolicy="no-referrer" title={page.label}
      className="h-full w-full border-0 bg-transparent" src={src} />}
    {toast && <div role="status" className="glass-strong pointer-events-none absolute bottom-6 left-1/2 max-w-[90%] -translate-x-1/2 break-words rounded-xl px-4 py-2 text-[13px]">{manifest.name} · {toast}</div>}
  </div>
}
