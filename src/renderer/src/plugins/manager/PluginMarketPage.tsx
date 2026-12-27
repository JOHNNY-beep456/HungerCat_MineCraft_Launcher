// 插件市场页面（内置插件 hcmcl.plugin-market）：只调用固定 CE 市场 API。
import { useEffect, useState } from 'react'
import type { InstalledPlugin, PluginMarketDetail, PluginMarketItem } from '@shared/types'
import { Button, Spinner } from '../../components/ui'
import { useApp } from '../../store'
import { usePlugins } from '../provider'
import { PluginConsent } from '../consent'

const PAGE_SIZE = 20

export function PluginMarketPage(): JSX.Element {
  const { t } = useApp()
  const { installMarket, external } = usePlugins()
  const { marketList, marketDetail } = window.api.plugins
  const [searchTerm, setSearchTerm] = useState('')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<PluginMarketItem[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<PluginMarketDetail | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [consent, setConsent] = useState<InstalledPlugin | null>(null)

  const load = async (search: string, pageToLoad: number, append: boolean): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const result = await marketList(search, pageToLoad)
      setSearchTerm(search)
      if (!append) setDetail(null)
      const list = result.plugins ?? []
      setItems((current) => (append ? [...current, ...list] : list))
      setPage(pageToLoad)
      setTotal(typeof result.total === 'number' ? result.total : null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      if (!append) { setItems([]); setTotal(null) }
    } finally { setLoading(false) }
  }

  useEffect(() => { void load('', 1, false) }, [])

  const openDetail = async (id: string): Promise<void> => {
    setBusy(id)
    setError(null)
    try { setDetail(await marketDetail(id)) } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) } finally { setBusy(null) }
  }

  const install = async (item: PluginMarketDetail, version: string): Promise<void> => {
    const target = version || item.latestVersion || item.versions[0]?.version || ''
    if (!target) return
    setBusy(item.id)
    setError(null)
    try {
      const installed = await installMarket(item.id, target)
      setConsent(installed)
      setMessage(t('plugins.market.installed', { name: installed.manifest.name, version: target }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setBusy(null) }
  }

  const hasMore = (total ?? items.length + 1) > PAGE_SIZE * page

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-4 overflow-y-auto p-2 [&>div]:shrink-0">
      <header>
        <h1 className="display">{t('plugins.market.title')}</h1>
        <p className="caption mt-1">{t('plugins.market.subtitle')}</p>
      </header>

      <div className="glass-soft flex items-center gap-2 rounded-2xl p-2">
        <input
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[14px] outline-none"
          placeholder={t('plugins.market.searchPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (!loading && event.key === 'Enter') void load(query, 1, false) }}
        />
        <Button icon="search" onClick={() => void load(query, 1, false)} disabled={loading}>{t('plugins.market.search')}</Button>
      </div>

      {loading && <div className="flex items-center gap-2 py-4 text-[13px]"><Spinner size={15} />{t('plugins.market.loading')}</div>}
      {error && <p className="rounded-xl p-3 text-[13px]" style={{ background: 'rgba(255,69,58,0.14)', color: 'var(--fill-danger)' }}>{error}</p>}
      {message && <p className="glass-soft rounded-xl p-3 text-[13px]">{message}</p>}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((item) => {
          const version = item.version || t('plugins.market.noVersion')
          const installed = external.find((p) => p.id === item.id)
          return (
            <article key={item.id} className="glass-soft flex flex-col gap-2 rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold">{item.name}</h2>
                  <p className="caption truncate">{item.id} · {version} · {item.license}</p>
                </div>
                <Button size="sm" disabled={busy !== null} onClick={() => void openDetail(item.id)}>{t('plugins.market.detail')}</Button>
              </div>
              <p className="caption line-clamp-3">{item.summary}</p>
              <div className="mt-auto flex items-center justify-between gap-2">
                <span className="caption min-w-0 truncate">
                  {(item.tags ?? []).join(' · ') || t('plugins.market.noTags')}
                  {typeof item.downloads === 'number' && item.downloads > 0 && ` · ${t('plugins.market.downloads', { n: item.downloads })}`}
                </span>
                {detail?.id === item.id
                  ? <Button size="sm" variant="primary" disabled={busy !== null || !detail.latestVersion || installed?.version === detail.latestVersion} onClick={() => void install(detail, '')}>{installed?.version === detail.latestVersion ? t('plugins.market.alreadyInstalled') : t('plugins.market.install')}</Button>
                  : <Button size="sm" disabled={busy !== null} onClick={() => void openDetail(item.id)}>{t('plugins.market.viewVersions')}</Button>}
              </div>
              {detail?.id === item.id && (
                <div className="glass-soft rounded-xl p-3 text-[13px]">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold">{t('plugins.market.versions')}</span>
                    <span className="caption min-w-0 truncate">
                      {t('plugins.market.author')}: {detail.author?.login || '-'}
                    </span>
                  </div>
                  {detail.description && <p className="caption mb-2 whitespace-pre-wrap">{detail.description}</p>}
                  {detail.repository?.startsWith('https://') && (
                    <Button size="sm" icon="link" className="mb-2" onClick={() => void window.api.shell.openExternal(detail.repository!).catch((e) => setError(String(e)))}>
                      {t('plugins.market.repository')}
                    </Button>
                  )}
                  <ul className="space-y-1">
                    {detail.versions.map((version) => (
                      <li key={version.version} className="flex items-center justify-between gap-2">
                        <span>{version.version}</span>
                        <Button size="sm" disabled={busy !== null || installed?.version === version.version} onClick={() => void install(detail, version.version)}>{installed?.version === version.version ? t('plugins.market.alreadyInstalled') : t('plugins.market.install')}</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          )
        })}
        {!loading && !error && items.length === 0 && <p className="caption">{t('plugins.market.empty')}</p>}
      </div>

      {hasMore && (
        <div className="flex justify-center pb-2">
          <Button disabled={loading} onClick={() => void load(searchTerm, page + 1, true)}>{t('plugins.market.loadMore')}</Button>
        </div>
      )}

      {consent && <PluginConsent plugin={consent} onClose={() => setConsent(null)} />}
    </div>
  )
}
