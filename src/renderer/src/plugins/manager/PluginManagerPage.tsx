// 插件管理器（内核页面）：零插件也能进入；内置插件标记受保护，市场插件可启停/卸载。
import { useState } from 'react'
import type { InstalledPlugin } from '@shared/types'
import { Button, Icon, Spinner } from '../../components/ui'
import { useApp } from '../../store'
import { usePlugins } from '../provider'
import { permissionsOf, PluginConsent, PluginDialog } from '../consent'

export function PluginManagerPage(): JSX.Element {
  const { t, settings } = useApp()
  const { loading, error, builtins, external, installFile, installMarket, remove, setEnabled, setBuiltinEnabled,
    builtinEnabled, refresh, setNavOrder, nav: allNav, disableAll, pages, home, setHome } = usePlugins()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [consent, setConsent] = useState<InstalledPlugin | null>(null)
  const [confirmation, setConfirmation] = useState<'disableAll' | InstalledPlugin | null>(null)
  const confirmLabel = confirmation === 'disableAll' ? t('plugins.safe.title') : t('plugins.manager.remove')
  // 侧栏排序：内核入口 `_plugins` 固定最后，不参与排序。
  const nav = allNav.filter((item) => item.id !== '_plugins')
  const [updates, setUpdates] = useState<Array<{ id: string; current: string; latest: string }>>([])
  const moveNav = (index: number, delta: number): void => {
    const ids = nav.map((item) => item.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    setNavOrder(ids)
  }

  const run = async (key: string, action: () => Promise<void>): Promise<void> => {
    setBusy(key)
    setMessage(null)
    try { await action() } catch (cause) { setMessage(cause instanceof Error ? cause.message : String(cause)) } finally { setBusy(null) }
  }

  const installLocal = async (): Promise<void> => {
    await run('install', async () => {
      const path = await window.api.shell.pickFile([{ name: t('plugins.manager.title'), extensions: ['hcmplug'] }])
      if (!path) return
      const plugin = await installFile(path)
      setConsent(plugin)
      setMessage(t('plugins.market.installed', { name: plugin.manifest.name, version: plugin.version }))
    })
  }

  const confirmAction = (): void => {
    if (!confirmation || busy) return
    setConfirmation(null)
    if (confirmation === 'disableAll') {
      void run('disableAll', async () => {
        await disableAll()
        setMessage(t('plugins.safe.done'))
      })
    } else {
      void run(confirmation.id, () => remove(confirmation))
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-4xl flex-col gap-4 overflow-y-auto p-2 [&>section]:shrink-0">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display">{t('plugins.manager.title')}</h1>
          <p className="caption mt-1">{t('plugins.manager.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon="refresh" onClick={() => void refresh()} disabled={busy !== null}>{t('ins.refresh')}</Button>
          <Button variant="primary" icon="download" onClick={() => void installLocal()} disabled={busy !== null}>{t('plugins.manager.installLocal')}</Button>
        </div>
      </header>

      {loading && <div className="flex items-center gap-2 py-4 text-[13px]"><Spinner size={15} />{t('plugins.manager.loading')}</div>}
      {error && <p className="rounded-xl p-3 text-[13px]" style={{ background: 'rgba(255,69,58,0.14)', color: 'var(--fill-danger)' }}>{error}</p>}
      {message && <p className="glass-soft rounded-xl p-3 text-[13px]">{message}</p>}

      <section className="glass-soft rounded-2xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="title">{t('plugins.manager.installed')}</h2>
          <div className="flex flex-wrap gap-2">
            {settings.mode !== 'local' && external.some((p) => p.source === 'market') && (
              <Button size="sm" disabled={busy !== null} onClick={() => void run('check', async () => {
                const list = await window.api.plugins.marketUpdates()
                setUpdates(list)
                setMessage(t('plugins.manager.updateCount', { n: list.length }))
              })}>{t('plugins.manager.check')}</Button>
            )}
            <Button size="sm" disabled={busy !== null || !external.some((p) => p.enabled)} onClick={() => setConfirmation('disableAll')}>
              {t('plugins.safe.title')}
            </Button>
          </div>
        </div>
        {!external.length && !loading && <p className="caption">{t('plugins.manager.empty')}</p>}
        {external.map((plugin) => {
          const update = updates.find((u) => u.id === plugin.id && u.current === plugin.version && plugin.source === 'market')
          return <div key={plugin.id} className="flex flex-wrap items-center gap-3 py-2">
            <div className="min-w-0 flex-[1_1_200px]">
              <p className="truncate text-[14px] font-semibold">{plugin.manifest.name}</p>
              <p className="caption break-all">{plugin.id} · {plugin.version} · {plugin.source === 'market' ? t('plugins.manager.sourceMarket') : t('plugins.manager.sourceFile')}</p>
              <p className="caption break-all">{t('plugins.manager.permissions')}: {permissionsOf(plugin).join(', ') || t('plugins.manager.none')}</p>
            </div>
            {pages.filter((p) => p.plugin.id === plugin.id && p.home).map((p) => <Button key={p.id} size="sm"
              disabled={busy !== null || !!settings.homepageId} title={p.label} onClick={() => setHome(home === p ? undefined : p)}>
              {home === p ? t('plugins.manager.resetHome') : t('plugins.manager.useHome', { name: p.label })}
            </Button>)}
            {update && settings.mode !== 'local' && <Button size="sm" disabled={busy !== null} onClick={() => void run(plugin.id, async () => {
              setConsent(await installMarket(plugin.id, update.latest))
            })}>{t('plugins.manager.update', { version: update.latest })}</Button>}
            <Button size="sm" disabled={busy !== null} onClick={() => {
              if (plugin.enabled) void run(plugin.id, () => setEnabled(plugin, false))
              else setConsent(plugin)
            }}>{plugin.enabled ? t('plugins.manager.disable') : t('plugins.manager.enable')}</Button>
            <Button size="sm" disabled={busy !== null} onClick={() => setConfirmation(plugin)}>{t('plugins.manager.remove')}</Button>
          </div>
        })}
        <p className="caption mt-2">{t('plugins.manager.dataHint')}</p>
        {settings.mode === 'local' && <p className="caption mt-1">{t('plugins.manager.localHint')}</p>}
      </section>

      <section className="glass-soft rounded-2xl p-4">
        <h2 className="title mb-3">{t('plugins.manager.builtin')}</h2>
        <div className="space-y-2">
          {builtins.map((plugin) => {
            const label = t(plugin.titleKey)
            return (
              <div key={plugin.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'var(--glass-soft-bg, rgba(255,255,255,0.04))' }}>
                <Icon name={plugin.icon} size={18} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{label}</p>
                  <p className="caption truncate">{plugin.id}</p>
                </div>
                <span className="caption shrink-0">{plugin.protected ? t('plugins.manager.protected') : t('plugins.manager.builtinTag')}</span>
                {!plugin.protected && (
                  <Button size="sm" disabled={busy !== null} onClick={() => setBuiltinEnabled(plugin.id, !builtinEnabled(plugin.id))}>
                    {builtinEnabled(plugin.id) ? t('plugins.manager.disable') : t('plugins.manager.enable')}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section className="glass-soft rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="title">{t('plugins.manager.navOrder')}</h2>
          <Button size="sm" icon="refresh" disabled={busy !== null} onClick={() => setNavOrder([])}>
            {t('plugins.manager.resetOrder')}
          </Button>
        </div>
        <p className="caption mb-2">{t('plugins.manager.navOrderHint')}</p>
        {nav.length === 0 ? <p className="caption">—</p> : (
          <div className="space-y-1">
            {nav.map((item, index) => (
              <div key={item.id} className="flex items-center gap-2 rounded-xl px-3 py-1.5" style={{ background: 'var(--glass-soft-bg, rgba(255,255,255,0.04))' }}>
                <Icon name={item.icon} size={16} />
                <span className="min-w-0 flex-1 truncate text-[13px]">{item.label}</span>
                <Button
                  size="sm"
                  icon="chevronUp"
                  aria-label={t('plugins.manager.moveUp')}
                  title={t('plugins.manager.moveUp')}
                  disabled={busy !== null || index === 0}
                  onClick={() => moveNav(index, -1)}
                />
                <Button
                  size="sm"
                  icon="chevronDown"
                  aria-label={t('plugins.manager.moveDown')}
                  title={t('plugins.manager.moveDown')}
                  disabled={busy !== null || index === nav.length - 1}
                  onClick={() => moveNav(index, 1)}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {consent && <PluginConsent plugin={consent} onClose={() => setConsent(null)} />}
      {confirmation && (
        <PluginDialog title={confirmLabel} onClose={() => setConfirmation(null)}>
          <p className="break-words text-[13px]">{confirmation === 'disableAll'
            ? t('plugins.safe.confirm')
            : t('plugins.manager.confirmRemove', { name: confirmation.manifest.name })}</p>
          {confirmation !== 'disableAll' && <p className="caption break-all">{confirmation.id} · {confirmation.version}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setConfirmation(null)}>{t('ins.cancel')}</Button>
            <Button variant="danger" onClick={confirmAction}>{confirmLabel}</Button>
          </div>
        </PluginDialog>
      )}
    </div>
  )
}
