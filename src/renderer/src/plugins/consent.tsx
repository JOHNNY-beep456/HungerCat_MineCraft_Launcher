import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { InstalledPlugin } from '@shared/types'
import { Button } from '../components/ui'
import { useApp } from '../store'
import { usePlugins } from './provider'

export function permissionsOf({ manifest }: InstalledPlugin): string[] {
  return [...new Set([...manifest.permissions ?? [], ...(manifest.network?.origins ?? []).map((origin) => `net:origins:${origin}`)])]
}

// Tauri 会将 window.confirm 替换成异步原生调用。通过页面内的模态框明确区分确认与取消。
export function PluginDialog({ title, onClose, busy, children }: {
  title: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}): JSX.Element {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog ref={dialog} className="plugin-consent m-auto w-[min(460px,90vw)] rounded-3xl p-0" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
      <div className="flex max-h-[85vh] flex-col gap-4 p-5">
        <h2 id={titleId} className="title break-words">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

export function PluginConsent({ plugin, onClose }: { plugin: InstalledPlugin; onClose: () => void }): JSX.Element {
  const { t } = useApp()
  const { setEnabled } = usePlugins()
  const [grants, setGrants] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const required = permissionsOf(plugin)

  async function enable(): Promise<void> {
    setBusy(true)
    try { await setEnabled(plugin, true, grants); onClose() }
    catch (cause) { setError(String(cause)); setBusy(false) }
  }
  return (
    <PluginDialog title={t('plugins.consent.title', { name: plugin.manifest.name })} onClose={onClose} busy={busy}>
        <p className="caption -mt-3 break-all">{plugin.id} · {plugin.version}</p>
        <p className="text-[13px]">{required.length ? t('plugins.consent.hint') : t('plugins.consent.empty')}</p>
        {required.length > 0 && <div className="min-h-0 overflow-y-auto">
          {required.map((permission) => (
            <label key={permission} className="flex cursor-pointer items-center gap-3 py-2 text-[13px]">
              <input type="checkbox" className="h-4 w-4 shrink-0" disabled={busy} checked={grants.includes(permission)}
                onChange={(event) => setGrants(event.target.checked ? [...grants, permission] : grants.filter((p) => p !== permission))} />
              <span className="min-w-0 break-all">
                {permission.startsWith('net:origins:') ? t('plugins.consent.network', { origin: permission.slice(12) }) : t(`plugins.permission.${permission}`)}
                <span className="caption block">{permission}</span>
              </span>
            </label>
          ))}
        </div>}
        {error && <p role="alert" className="text-[13px]">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>{t('plugins.consent.reject')}</Button>
          <Button variant="primary" disabled={busy || grants.length !== required.length} onClick={() => void enable()}>{t('plugins.manager.enable')}</Button>
        </div>
    </PluginDialog>
  )
}
