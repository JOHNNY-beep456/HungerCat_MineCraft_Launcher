import { useEffect, useState } from 'react'
import { nativeInvoke } from '../../tauri/native-invoke'

/**
 * 非 Windows 宿主继续把主进程读回的 data URL 转成 Blob 对象地址。
 *
 * 为什么不直接把 data URL 挂到 CSS / <img>：浏览器会把 url(...) 与 src 的值按 URL 解析，
 * 而 Chromium 对解析出的 URL 有长度上限（url::kMaxURLChars ≈ 2MB）。超过上限时该 url()
 * 会被判为无效 —— 大图（base64 后动辄好几 MB）设了却不生效就是这个原因。
 * 改挂一个只有几十字节的 blob: 地址即可绕开长度限制，且不损失画质。
 *
 * 注意 fetch(dataUrl) 本身也受同一 ~2MB URL 解析上限约束：壁纸超过约 1.5MB（base64 后）
 * 时 fetch 会抛 "Failed to fetch"，壁纸静默失效（实测 9.3MB data URL 必现）。
 * 因此小图走 fetch 快速路径；大图退回手动 base64 解码（单次线性扫描，实测 7MB 约几十 ms，
 * 仅在换壁纸 / 启动应用壁纸时发生一次，不向事件循环分片以避免复杂度）。
 */
async function dataUrlToBlobUrl(dataUrl: string): Promise<string> {
  if (!dataUrl) return ''
  try {
    const res = await fetch(dataUrl)
    const blob = await res.blob()
    return URL.createObjectURL(blob)
  } catch {
    /* 超过 Chromium data: URL 解析上限的大壁纸走手动解码。 */
  }
  try {
    const comma = dataUrl.indexOf(',')
    if (comma < 0 || !dataUrl.startsWith('data:')) return ''
    const media = dataUrl.slice(5, comma)
    const mime = media.replace(/;base64$/, '') || 'application/octet-stream'
    const binary = atob(dataUrl.slice(comma + 1))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return URL.createObjectURL(new Blob([bytes], { type: mime }))
  } catch {
    return ''
  }
}

const WALLPAPER_MIMES: Record<number, string> = {
  0x89: 'image/png', 0xff: 'image/jpeg', 0x47: 'image/gif', 0x52: 'image/webp', 0x42: 'image/bmp'
}

async function loadWallpaper(binary: boolean): Promise<string> {
  if (!binary) return dataUrlToBlobUrl(await window.api.settings.wallpaperData())
  // 原生接口只读当前设置；缩小后的 WebP / BMP 可能以 PNG 返回，不能按原文件名推断类型。
  const result = await nativeInvoke<ArrayBuffer | number[]>('launcher_wallpaper_image')
  const bytes = result instanceof ArrayBuffer ? result : Uint8Array.from(result).buffer
  if (!bytes.byteLength) return ''
  const type = WALLPAPER_MIMES[new Uint8Array(bytes)[0]]
  return type ? URL.createObjectURL(new Blob([bytes], { type })) : ''
}

/** 仅保留当前显示副本。窗口跨尺寸档后再读取，连续拖动时合并请求，期间沿用上一张图。 */
export function useWallpaperUrl(name: string): string {
  const [image, setImage] = useState<{ name: string; url: string } | null>(null)
  useEffect(() => {
    if (!name) {
      setImage(null)
      return
    }
    const binary = '__TAURI_INTERNALS__' in window && window.api.platform === 'win32'
    const adaptive = binary && !/\.gif$/i.test(name)
    let alive = true
    let current = ''
    let completed = ''
    let pending = false
    let timer: number | undefined
    const bucket = (n: number): number => Math.ceil((n * window.devicePixelRatio) / 128)
    const size = (): string => adaptive ? `${bucket(window.innerWidth)}x${bucket(window.innerHeight)}` : 'original'
    const refresh = (): void => {
      if (!alive || pending || document.hidden || !window.innerWidth || !window.innerHeight) return
      const key = size()
      if (key === completed) return
      pending = true
      void loadWallpaper(binary).catch(() => '').then((url) => {
        pending = false
        if (!alive || key !== size()) {
          if (url) URL.revokeObjectURL(url)
          if (alive) schedule()
          return
        }
        if (!url) return
        completed = key
        const previous = current
        current = url
        setImage({ name, url })
        if (previous) URL.revokeObjectURL(previous)
      })
    }
    const schedule = (): void => {
      window.clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(refresh, 250)
    }
    if (adaptive) window.addEventListener('resize', schedule)
    document.addEventListener('visibilitychange', refresh)
    refresh()
    return () => {
      alive = false
      window.clearTimeout(timer)
      if (adaptive) window.removeEventListener('resize', schedule)
      document.removeEventListener('visibilitychange', refresh)
      if (current) URL.revokeObjectURL(current)
    }
  }, [name])
  return image?.name === name ? image.url : ''
}

/**
 * 采样壁纸整体色调，判断其偏亮还是偏暗（实验性「背景自适应明暗」用）。
 *
 * 把图片画进 16×16 的小画布再求平均色，用 BT.601 感知亮度判断：< 0.5 视为偏暗。
 * 忽略几乎全透明的像素，避免透明 PNG 被当成纯黑。加载 / 解码失败返回 null。
 */
export function detectWallpaperTone(url: string): Promise<'light' | 'dark' | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null)
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const size = 16
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        const { data } = ctx.getImageData(0, 0, size, size)
        let r = 0
        let g = 0
        let b = 0
        let n = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 8) continue
          r += data[i]
          g += data[i + 1]
          b += data[i + 2]
          n += 1
        }
        if (!n) {
          resolve(null)
          return
        }
        const lum = (0.299 * (r / n) + 0.587 * (g / n) + 0.114 * (b / n)) / 255
        resolve(lum < 0.5 ? 'dark' : 'light')
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}
