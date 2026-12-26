/** 彩蛋解锁标记：只写入一次，跨重启保留；是否显示入口仍由当前 BA 主题决定。 */
const STORAGE_KEY = 'hcmcl.baRecruit.unlocked.v1'
const CHANGE_EVENT = 'hcmcl:ba-recruit-unlock-changed'

export function isBaRecruitUnlocked(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function unlockBaRecruit(): void {
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // 持久化不可用时不伪称永久解锁；当前页面也不展示未保存的入口。
    return
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function subscribeBaRecruitUnlock(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}
