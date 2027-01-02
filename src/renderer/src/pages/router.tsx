// 所有外壳共用同一个出口，禁用的插件不能通过残留窗口或导航请求重新挂载。
import { Suspense, lazy } from 'react'
import { PageFallback, renderBuiltinPage } from '../builtin-plugins/routes'
import { usePlugins } from '../plugins/provider'
import { useApp } from '../store'

export { LazyInstanceManagePage, PageFallback, type ResourcePreset } from '../builtin-plugins/routes'

export const LazyFileManager = lazy(() => import('../components/FileManager').then((m) => ({ default: m.FileManager })))
const PluginManagerPage = lazy(() => import('../plugins/manager/PluginManagerPage').then((m) => ({ default: m.PluginManagerPage })))
const PluginFrame = lazy(() => import('../plugins/sandbox').then((m) => ({ default: m.PluginFrame })))

type Route = Parameters<typeof renderBuiltinPage>

function PluginOutlet({ route }: { route: Route }): JSX.Element {
  const { nav, pages, home } = usePlugins()
  const { settings, needAgreement } = useApp()
  const [page, ...rest] = route
  if (!nav.some((item) => item.id === page)) return <PageFallback />
  if (page === '_plugins') return <PluginManagerPage />
  const external = page === 'home' && !settings.homepageId ? home : pages.find((item) => item.id === page)
  if (external && !needAgreement) {
    return <PluginFrame key={`${external.id}:${external.plugin.revision}:${settings.mode}`} page={external} />
  }
  return renderBuiltinPage(page, ...rest)
}

export function renderPage(...route: Route): JSX.Element {
  return <Suspense fallback={<PageFallback />}><PluginOutlet route={route} /></Suspense>
}
