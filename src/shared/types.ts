// ---------------------------------------------------------------------------
// Shared types between main process, preload and renderer.
// ---------------------------------------------------------------------------

import type { DisplayVersionType } from './version-type'
import type { PluginManifest } from '@hcmcl/plugin-manifest'

export interface InstalledPlugin {
  id: string
  version: string
  revision: string
  enabled: boolean
  installedAt: number
  source: 'file' | 'market'
  manifest: PluginManifest
}

export interface PluginMarketItem {
  id: string
  name: string
  summary: string
  version: string
  license: string
  tags?: string[]
  downloads?: number
}

export interface PluginMarketDetail extends Omit<PluginMarketItem, 'version'> {
  description?: string
  repository?: string
  author?: { login: string; avatarUrl?: string } | null
  latestVersion: string
  versions: Array<{ version: string; sha256: string; size: number; downloads: number; download: string }>
}

export interface MinecraftAccount {
  /** Player UUID (undashed) */
  id: string
  /** In-game name */
  name: string
  accessToken: string
  refreshToken: string
  /** epoch ms when accessToken expires */
  expiresAt: number
  skinUrl?: string
  capeUrl?: string
  /** skin model type */
  skinModel?: 'classic' | 'slim'
  addedAt: number
  /** true for offline (cracked) accounts — no Microsoft login */
  offline?: boolean
  /** 账号认证类型（缺省视为微软账号）。 */
  authType?: 'microsoft' | 'offline' | 'yggdrasil'
  /** Yggdrasil 认证服务器地址（authlib-injector 的 API 根地址）。 */
  yggdrasilServer?: string
  /**
   * 第三方认证站点名称（自动获取，来自 Yggdrasil 元数据的 `meta.serverName`，
   * 如「LittleSkin」「馋猫认证中心」），用于界面标注账号所属站点。
   */
  siteName?: string
  /** Yggdrasil 客户端令牌（用于刷新令牌）。 */
  clientToken?: string
  /** 外部微软账号必须沿用原授权的客户端和 scope，缺省使用 HCMCL 登录参数。 */
  microsoftAuth?: { clientId: string; scope: string; endpoint: 'live' | 'consumers' }
}

export type AccountImportSource = 'pcl2' | 'hmcl' | 'official' | 'modrinth'
export type AccountImportStatus = 'ready' | 'temporary' | 'refresh' | 'relogin' | 'duplicate'
export interface AccountImportEntry {
  key: string
  name: string
  type: 'microsoft' | 'offline' | 'yggdrasil'
  status: AccountImportStatus
}
export interface AccountImportPreview {
  sessionId: string
  entries: AccountImportEntry[]
  warnings: Array<'protected' | 'unsupported' | 'invalid'>
}
export interface AccountImportResult { imported: number; skipped: number; failed: number }

/** 第三方（Yggdrasil）登录时，供「多角色选择」弹窗展示的角色项。 */
export interface YggdrasilProfileOption {
  /** 角色 UUID（已去连字符）。 */
  id: string
  name: string
  skinUrl?: string
  skinModel?: 'classic' | 'slim'
}

/**
 * 第三方登录结果：
 * - 单角色：直接返回可用账号；
 * - 多角色：返回待选角色列表，由界面弹窗选择（可多选）后再提交。
 */
export interface YggdrasilLoginOutcome {
  account?: MinecraftAccount
  profiles?: YggdrasilProfileOption[]
}

export interface DeviceCodeInfo {
  userCode: string
  deviceCode: string
  verificationUri: string
  message: string
  expiresIn: number
  interval: number
}

export type AuthStatus =
  | { state: 'waiting'; elapsed: number; expiresIn: number }
  | { state: 'success'; account: MinecraftAccount }
  | { state: 'error'; error: string }

export interface VersionSummary {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  releaseTime: string
}

export interface VersionManifest {
  latest: { release: string; snapshot: string }
  versions: VersionSummary[]
}

export interface AssetIndexRef {
  id: string
  sha1: string
  size: number
  totalSize: number
  url: string
}

export interface LibraryDownload {
  sha1?: string
  size?: number
  path?: string
  url?: string
}

export interface Library {
  name: string
  /** Custom Maven repository base URL (used by Fabric/Quilt loaders). */
  url?: string
  /** Enriched SHA-1 for profile libraries that ship no metadata (Fabric/Quilt). */
  sha1?: string
  downloads?: {
    artifact?: LibraryDownload
    classifiers?: Record<string, LibraryDownload>
  }
  natives?: Record<string, string>
  extract?: { exclude: string[] }
  rules?: Array<{
    action: 'allow' | 'disallow'
    os?: { name?: string }
    features?: Record<string, boolean>
  }>
}

export interface VersionJson {
  id: string
  inheritsFrom?: string
  /** Base vanilla Minecraft version (set on resolved/saved profiles). */
  clientVersion?: string
  mainClass: string
  type: string
  time: string
  releaseTime: string
  assets: string
  assetIndex: AssetIndexRef
  javaVersion?: { component: string; majorVersion: number }
  libraries: Library[]
  downloads?: {
    client?: LibraryDownload & { url: string }
    client_mappings?: LibraryDownload
  }
  arguments?: {
    game?: Array<string | { rules: unknown[]; value: string | string[] }>
    jvm?: Array<string | { rules: unknown[]; value: string | string[] }>
  }
  minecraftArguments?: string
  logging?: {
    client?: {
      argument: string
      file: { id: string; sha1: string; size: number; url: string }
      type: string
    }
  }
}

export type DownloadPhase = 'assets' | 'libraries' | 'client' | 'logging' | 'java' | 'mod' | 'done'

export interface DownloadProgress {
  /** 下载任务标识（用于并发下载的区分，缺省为 'main'） */
  taskId?: string
  /**
   * 大任务标题（实例安装的版本号、整合包名、加载器名…）。
   *
   * 有这个字段时，「进度」板块把它渲染成**大卡片**，`task` 降级为卡片里的
   * 「当前文件」小行 —— 即「大的包小的」。没有它的是细碎的单项下载（单个文件、
   * Java 运行时等），用紧凑的小样式，视觉层级低于大任务。
   *
   * 历史问题：大任务的上报直接把 `task` 设成当前文件名，于是实例安装看起来
   * 和一个语言文件下载没区别。
   */
  jobTitle?: string
  task: string
  current: number
  total: number
  currentBytes: number
  totalBytes: number
  phase: DownloadPhase
  percent: number
  /** 实时下载速度（字节/秒），主进程按两次进度回调计算。 */
  speed?: number
}

/**
 * 当前实际使用的下载器状态（「进度」页展示）。
 *
 * 下载传输层是「原生优先、TS 兜底」：能加载到 Rust 编译的 .node 就走原生内核，
 * 否则自动降级到内置 TS 实现。两者功能一致、速度不同，界面需要让用户知道
 * 现在跑的是哪一个——尤其在排查「下载为什么没变快」时。
 */
export interface DownloadEngineStatus {
  /** 是否成功加载 Electron 的可选 .node 原生内核。 */
  available: boolean
  /** 解析到的 .node 绝对路径；未找到或使用 Tauri 内置后端时为 null。 */
  path: string | null
  /** 当前平台目录名（如 win32-x64），用于说明为何没有该平台产物。 */
  platform: string
  /** Tauri 直接使用内置 Rust 下载后端，不依赖 Electron 的可选 .node 模块。 */
  backend?: 'tauri-rust'
}

export interface JavaRuntime {
  path: string
  version: string
  major: number
  is64Bit: boolean
  vendor?: string
}

/**
 * Android 已装 Java 运行时（内置 17 + 按需下载的 21 / 25）。
 *
 * 桌面没有这套目录结构，接口在非 Android 平台返回空列表，前端据此隐藏管理入口。
 */
export interface AndroidRuntimeEntry {
  major: number
  /** 随 APK 分发的内置运行时：不可删除。 */
  builtin: boolean
  /** 来自 `release` 文件的 JAVA_VERSION。 */
  version: string
  /** 目录占用字节数（有界遍历，仅用于展示量级）。 */
  size: number
}

/** 系统内存信息（单位 MB）。 */
export interface SystemMemoryInfo {
  total: number
  used: number
  free: number
}

/** 系统硬件信息：用于首次启动的「低配电脑」判定。 */
export interface SystemHardwareInfo {
  /** 逻辑 CPU 核心数。 */
  cpuCores: number
  /** CPU 型号字符串（os.cpus()[0].model），用于估算年代与识别虚拟机。 */
  cpuModel: string
  /** 估算的 CPU 发布年份（0 = 无法识别）；≤ 2020 视为 2000~2020 年老产物。 */
  cpuYear: number
  /** 是否运行在虚拟机 / 云主机中（型号含 QEMU / VMware / KVM / Hyper-V 等特征）。 */
  isVirtualMachine: boolean
  /** 物理内存总量（单位 MB）。 */
  totalMemMb: number
}

export interface LaunchOptions {
  versionId: string
  accountId: string
  gameDir: string
  memoryMb: number
  javaPath?: string
  extraJvmArgs?: string[]
  extraGameArgs?: string[]
  fullscreen?: boolean
  demo?: boolean
  /** window width/height for older versions */
  resolution?: { width: number; height: number }
  /** launch directly into a single-player world (1.19.3+) */
  quickPlaySingleplayer?: string
  /** launch and connect directly to a server (1.19.3+) */
  quickPlayMultiplayer?: string
}

export interface InstalledVersion {
  id: string
  /** Base vanilla Minecraft version (from the version JSON's clientVersion/inheritsFrom). */
  mcVersion: string
  /** Mod loader (fabric/quilt/forge/neoforge) or null for vanilla. */
  loader: string | null
  /**
   * 基础版本的显示类型（正式版 / 快照 / 愚人节版 …）。
   * 由 `@shared/version-type` 按 base 版本号判定：实例本身的 id 可能是自定义名，
   * 只有 base mcVersion 才能反映「这是不是愚人节版」。
   */
  versionType: DisplayVersionType
  worlds: string[]
  servers: Array<{ name: string; address: string }>
}

/**
 * 跨版本目录的实例引用：附带所属版本目录 id。
 * 资源下载等场景需要「查询所有已添加版本目录的实例」并以「版本名-目录别名」展示，
 * 列表项必须带上它来自哪个目录（同名实例可能同时存在于多个目录）。
 */
export interface VersionDirInstance extends InstalledVersion {
  /** 所属版本目录 id（对应 VersionDir.id）。 */
  dirId: string
}

/** 服务器状态查询结果（uapis.cn「我的世界服务器状态」接口）。 */
export interface MinecraftServerStatus {
  /** 服务器是否在线。 */
  online: boolean
  /** 当前在线人数。 */
  players: number
  /** 服务器最大容量。 */
  maxPlayers: number
  /** 纯文本 MOTD（已去除颜色与格式代码）。 */
  motdClean: string
  /** HTML MOTD（保留颜色与样式，渲染层将做白名单净化后再展示）。 */
  motdHtml: string
  /** 服务器图标（Base64 Data URI，可能为空）。 */
  faviconUrl: string
  /** 服务器解析后的 IP。 */
  ip: string
  /** 服务器端口。 */
  port: number
  /** 服务器报告的版本信息。 */
  version: string
}

/** 从外部 .minecraft 目录扫描到的可导入版本。 */
export interface ExternalVersion {
  id: string
  /** 基础 Minecraft 版本（尽力解析）。 */
  mcVersion: string
  /** 模组加载器；原版为 null。 */
  loader: string | null
  /** 版本目录大小（字节）。 */
  size: number
  /** 当前版本目录中是否已存在同名版本。 */
  conflict: boolean
}

/** 导入重名版本时的处理策略。 */
export type ConflictPolicy = 'rename' | 'overwrite' | 'skip'

/** 可自动检测的第三方启动器来源。 */
export interface LauncherSourceInfo {
  /** 检测到的绝对路径；不可用时为 null。 */
  path: string | null
  available: boolean
}

/** 官方启动器与 Modrinth App 的默认位置检测结果（仅桌面 Java 版）。 */
export interface LauncherSources {
  official: LauncherSourceInfo
  modrinth: LauncherSourceInfo
}

/** Modrinth App 中的一个 Java 版实例。 */
export interface ModrinthInstance {
  /** Modrinth 内部实例标识；导入时只回传这个标识。 */
  id: string
  name: string
  gameVersion: string
  loader: string | null
  loaderVersion: string | null
}

/** Modrinth 实例导入结果；失败项保留可读原因，不回传来源路径。 */
export interface ModrinthImportResult {
  imported: string[]
  failed: Array<{ name: string; error: string }>
}

/**
 * 版本目录：一个独立的「版本列表根目录」，内含各自的 versions/ 与运行目录。
 * 默认目录来自设置页的 gameDir，其余由用户在实例页 / 主页添加，可设别名。
 */
export interface VersionDir {
  /** 稳定 id（默认目录固定为 'default'）。 */
  id: string
  /** 别名（界面展示用）；为空时回退到目录名。 */
  alias: string
  /** 版本列表根目录的绝对路径。 */
  path: string
  /** 是否为「默认版本列表目录」（来自设置页的 gameDir，不可删除）。 */
  isDefault?: boolean
}

export interface ModEntry {
  name: string
  path: string
  enabled: boolean
  size: number
  /** 识别出的模组显示名（优先 Modrinth 标题，回退到 JAR 元数据中的名称）。 */
  displayName?: string
  /** 中文译名（来自 MC百科；「社区资源来源」允许时才有）。 */
  translatedName?: string
  /** Modrinth 项目图标，命中时才有。 */
  iconUrl?: string
  /** Modrinth 项目 slug，命中时才有，用于打开详情页。 */
  slug?: string
  /** Modrinth 项目简介，命中时才有。 */
  description?: string
  /** 元数据来源；缺省为 Modrinth。 */
  source?: ModSource
  /** 项目主页地址（见 ModrinthProject.pageUrl）。 */
  pageUrl?: string
}

export interface SchematicEntry {
  name: string
  path: string
  size: number
}

/** 实例「校验」结果：加载器/版本配置状态 + 逐模组完整性指纹。 */
export interface InstanceVerifyMod {
  name: string
  enabled: boolean
  size: number
  sha1: string
  sha512: string
  /** 归档可读且能识别出模组元数据。 */
  jarOk: boolean
  modId?: string
  modVersion?: string
  issues?: string[]
}
export interface InstanceVerifyResult {
  mcVersion: string
  loader: string | null
  /** 版本配置（含加载器声明）哈希校验通过。 */
  profileOk: boolean
  issues: string[]
  mods: InstanceVerifyMod[]
}

export interface JavaCheckResult {
  required: number
  compatible: boolean
  available: JavaRuntime[]
}

/** Directories reachable from a version's management UI. */
export type VersionDirKind = 'mods' | 'saves' | 'shaderpacks' | 'schematics' | 'version' | 'run'

export type LaunchState =
  | 'starting'
  | 'downloading'
  | 'launching'
  | 'running'
  | 'exited'
  | 'error'

export interface LaunchEvent {
  /**
   * 状态变更；**可选**。纯日志行只带 `log` 不带 `state`——否则每来一行游戏输出
   * 都会把状态强行重置为 `running`，导致用户点击「停止」后状态立刻又被日志刷回
   * 「运行中」，表现为「状态更新不及时」。
   */
  state?: LaunchState
  pid?: number
  log?: string
  exitCode?: number
  error?: string
}

export interface LauncherSettings {
  theme: 'light' | 'dark' | 'system'
  /**
   * 界面语言 id（默认 `zh-CN`）。
   *
   * 用普通 `string` 而非字面量联合：语言清单由渲染层 `i18n/index.ts` 自动发现
   * （`locales/<语言>/meta.json`），新增一门语言无需改动类型定义。非法 / 未知值
   * 会在渲染层回落到简体中文。
   */
  language: string
  memoryMb: number
  /**
   * 并行下载的**文件数量**（worker 池大小）。
   * 注意与 `downloadConnections` 区分：这一项决定「同时下几个文件」，
   * 而后者决定「单个文件开几条连接」。
   */
  maxDownloadConcurrency: number
  /**
   * 单个文件的**并发连接数**（多连接分段下载）。
   *
   * 与 `maxDownloadConcurrency` 是两个独立维度：
   *   - 版本安装会同时下几千个小文件 → 靠 maxDownloadConcurrency 铺并发；
   *   - 单个大文件（客户端 jar / 整合包 / 大模组）→ 靠本项铺并发。
   * 服务端（BMCLAPI 等）常按连接限速，此时连接数才是带宽上限。
   */
  downloadConnections: number
  /**
   * **下载加速档位**（面向不同网络环境，尤其是无线网络）。
   *
   * 背景：并发连接数并非越大越快。无线网络（Wi-Fi）对「同时大量 TCP 连接」非常敏感，
   * 过多连接会引发丢包 / 重传 / 拥塞崩溃，实测反而比少连接更慢；而稳定的有线 / 光纤
   * 则能靠多连接吃满带宽。此档位决定「单文件连接数」与「文件并发数」的取值基准：
   *   - `auto`     依据网络状况自适应（默认）：起步保守，按实测吞吐逐步增减连接；
   *   - `balanced` 均衡：固定中等并发，适合 Wi-Fi 等共享 / 高延迟链路；
   *   - `turbo`    极速：固定高并发，适合稳定的有线 / 光纤网络。
   *
   * `auto` 下仍会读取 `downloadConnections` / `maxDownloadConcurrency` 作为上限基准，
   * 但会按实时表现收缩，避免无线网络被连接数压垮。
   */
  downloadAcceleration: 'auto' | 'balanced' | 'turbo'
  /**
   * **文件下载源**策略（libraries / assets / 客户端 jar / 版本 JSON）。
   *
   * 三选项与 MCTier 一致：
   *   - `mirror-first`   尽量使用镜像源（国内最快，但镜像可能缺少刚更新的版本）
   *   - `auto`           优先使用官方源，在加载缓慢时换用镜像源（默认）
   *   - `official-first` 尽量使用官方源
   *
   * 所有策略都会自动回退：镜像不可达 / 404 时落回官方源，反之亦然。
   */
  downloadSource: 'mirror-first' | 'auto' | 'official-first'
  /**
   * **版本列表源**策略（版本清单 / 版本列表）。
   *
   * 与 `downloadSource` 分开设置的原因：版本清单体积小、更新频繁，
   * 用官方源更能拿到「刚刚发布的版本」；而大文件用镜像更快。二者诉求不同。
   * 取值含义同 `downloadSource`。
   */
  versionListSource: 'mirror-first' | 'auto' | 'official-first'
  /**
   * CurseForge 官方 API 密钥（应用内嵌公共客户端密钥；留空则 CurseForge 源不可用）。
   * 与 Lite / Electron 版设置页的「CurseForge API Key」同一字段。
   */
  curseforgeApiKey: string
  /**
   * **社区资源来源**策略（模组 / 资源包 / 光影的搜索与元数据）。
   *
   * 与图「社区资源 / 来源」一致的三选项，镜像侧指 **MC百科**（提供中文名等中文元数据）
   * 与 **BMCLAPI**（对可镜像的文件做加速，如有）：
   *   - `mirror-first`   尽量使用镜像源（可能缺少刚刚更新的版本）
   *   - `auto`           仅在官方源加载缓慢时改用镜像源（默认）
   *   - `official-first` 尽量使用官方源（不查询 MC百科，因此不显示中文名）
   */
  communitySource: 'mirror-first' | 'auto' | 'official-first'
  /**
   * **Mod 管理样式**：标题优先显示译名还是文件名。
   *   - `translated-first` 标题显示译名，详情显示文件名（默认）
   *   - `filename-first`   标题显示文件名，详情显示译名
   */
  modTitleStyle: 'translated-first' | 'filename-first'
  /** 默认版本列表目录（原「游戏目录」）。便携版固定为相对路径 `./.minecraft`。 */
  gameDir: string
  /**
   * 派生字段：默认目录的绝对路径（便携版把 `./.minecraft` 按启动器所在目录解析）。
   * 只读、不持久化，渲染层做文件操作时用它。
   */
  gameDirAbs?: string
  /** 派生字段：当前是否为便携版（只读、不持久化）。 */
  portable?: boolean
  /** 额外的版本目录（不含默认目录）；可设别名，实例页与主页可切换。 */
  versionDirs: VersionDir[]
  /** 当前选中的版本目录 id；空串表示默认目录（gameDir）。 */
  selectedVersionDirId: string
  /**
   * 是否启用「联机」板块（实验性，默认关闭）。
   *
   * 联机模块依赖 EasyTier 组网内核与 P2P 信令，稳定性和兼容性尚不充分，
   * 因此默认隐藏：不在侧栏 / 桌面图标中出现，也不接受导航进入。
   * 用户需在「设置 - 实验性功能」中主动开启并确认风险提示后才可用。
   */
  enableMultiplayer: boolean
  javaAutoDetect: boolean
  javaPath?: string
  /**
   * 实例级 Java 运行时覆盖：versionId → java 可执行文件绝对路径。
   *
   * 没有条目（或空串）= 跟随全局设置（`javaAutoDetect` / `javaPath`）。
   * 只允许从「实例 → 版本」页设置；启动与启动前的 Java 检查都优先用它。
   * 版本重命名 / 删除时由主进程同步迁移或清理这个键。
   */
  versionJava: Record<string, string>
  closeOnLaunch: boolean
  reducedMotion: boolean
  /** 是否已完成首次启动的硬件检测（保证低配提醒只出现一次）。 */
  hardwareChecked: boolean
  /** Each version gets its own isolated game directory (saves/mods/config). */
  versionIsolation: boolean
  /** Custom accent color (hex). */
  accentColor: string
  /** Background preset key. */
  background: string
  /**
   * 自定义壁纸：启动器数据目录下的文件名（空串 = 只用背景预设）。
   * 选图时先把图片复制进 userData 再只存文件名，避免原路径失效。
   */
  backgroundImage: string
  /**
   * 自定义背景色总开关：开启后用 `customBackgroundColors` 生成纯色 / 渐变，
   * 覆盖「背景」预设。仅在背景层真正生效时可用（皮肤未接管、无壁纸、非极简模式，
   * 见 `@shared/settings` 的 `customBackgroundBlockedBy`）。
   */
  customBackgroundEnabled: boolean
  /**
   * 参与取色的颜色个数：1 = 纯色，2 = 双色渐变，3 = 三色渐变。
   * 与 `customBackgroundColors` 的前 N 项配合，切换个数不会丢掉已选颜色。
   */
  customBackgroundCount: number
  /** 渐变方向（仅在 2 色及以上有意义）：纵向 / 横向 / 斜向。 */
  customBackgroundDirection: 'vertical' | 'horizontal' | 'diagonal'
  /**
   * 自定义背景色的三个槽位（始终保存 3 个，实际使用前 `customBackgroundCount` 项）。
   * 固定长度是为了让「1 → 2 → 1 色」来回切换时颜色不丢。
   */
  customBackgroundColors: string[]
  /**
   * 实验性（默认关闭）：设置自定义壁纸后，界面明暗按壁纸整体色调自动切换
   * （偏暗的壁纸 → 深色界面，偏亮的壁纸 → 浅色界面）。未设壁纸或采样失败时，
   * 仍由 theme 决定。与实验性界面皮肤相互独立。
   */
  autoThemeFromWallpaper: boolean
  /**
   * 导航栏位置：上 / 下 / 左 / 右。
   *
   * 上、下是「圆弧长条」横向导航（条目多时横向滚动），左、右是竖栏。
   * 与界面皮肤（mica / mac / win10）和运行模式相互独立 —— 不参与互斥组，
   * 三套皮肤与极简下都能用。
   */
  navPosition: 'top' | 'bottom' | 'left' | 'right'
  /**
   * 实验性（默认关闭）：界面改用 GPU 硬件加速合成。
   *
   * 默认关闭是面向低端集显 / 虚拟机 / 远程桌面的保守选择：关掉 GPU 能省显存、
   * 避免显卡驱动相关的崩溃与黑屏。代价是所有绘制都落到 CPU，模糊玻璃这类
   * backdrop-filter 特效会明显掉帧（同一台机器实测滚动只有 13~16fps）。
   *
   * 这是**进程级**开关：Chromium 只允许在 app ready 之前决定是否启用，
   * 所以修改后必须重启启动器才生效（设置页会给出重启入口）。
   */
  hardwareAcceleration: boolean
  /**
   * MC 游戏窗口尺寸：720P / 1080P / 最大化（铺满工作区）/ 全屏 / 自定义。
   * 桌面模式（experimental = 'win10'）下强制按「全屏」处理。
   */
  gameWindowSize: '720p' | '1080p' | 'maximized' | 'fullscreen' | 'custom'
  /** 自定义游戏窗口宽（仅 gameWindowSize === 'custom' 时生效），逻辑像素。 */
  gameWindowWidth: number
  /** 自定义游戏窗口高（仅 gameWindowSize === 'custom' 时生效），逻辑像素。 */
  gameWindowHeight: number
  /**
   * 运行模式：
   *   normal   普通（联网功能全开）
   *   local    本地（关闭联网功能）
   *   minimal  极简（UI 二维化）
   */
  mode: 'normal' | 'local' | 'minimal'
  /** Version ids the user has disabled. */
  disabledVersions: string[]
  /** 强制隔离的实例 id（整合包导入的实例自动加入）。 */
  isolatedVersions: string[]
  /** epoch ms when the user accepted the privacy/terms agreement (0 = not yet). */
  agreementAcceptedAt: number
  /**
   * 已同意的协议内容版本（服务端隐私政策 + 用户协议的内容指纹）。
   * 与当前服务端下发的版本不一致时，需要玩家重新同意（见 AgreementModal）。
   * 空串表示「未记录版本」（老版本升级上来的用户），首次联网核对时会补记。
   */
  agreementAcceptedVersion: string
  /**
   * 公告展示范围：
   *   all            显示所有公告
   *   important-only 仅显示重要公告
   */
  announcementDisplay: 'all' | 'important-only'
  /**
   * 已展示过的公告：id → 展示时的发布时间（epoch ms）。
   * 用于「发布后首次开启时」这一时机：同一公告再次发布（发布时间变化）时会重新弹出。
   */
  announcementSeen: Record<string, number>
  /** 是否已完成新手引导；完成后仅在双击左上角图标时再次唤起。 */
  onboardingDone: boolean
  /** Debug 模式：开启后记录启动日志（含主页脚本日志），供「调试密钥」上传排查。 */
  debugMode: boolean
  /** 调试密钥：站长服务端随机生成、可选可用次数；填写后自动上传诊断日志到服务端。 */
  debugKey: string
  /** 用户是否已同意在提交反馈后收集诊断日志（同意后自动开启 debugMode 并回传日志）。 */
  feedbackLogConsent: boolean
  /** 已安装模组仅识别 JAR 元数据名称、不联网查询 Modrinth；本地模式下强制生效。 */
  metadataOnlyMods: boolean
  /** 当前启用的自定义主页脚本 id；空串表示使用内置「启动游戏」界面。 */
  homepageId: string
  /** 上次选中的游戏版本 id（自定义主页与内置页共享，持久化后脚本可读写）。 */
  selectedVersionId: string
  /**
   * 实验性界面（默认关闭，多项互斥）：
   *   off    默认界面（原毛玻璃：半透明磨砂 + 扁平半透明控件）
   *   mica   3D 云母：近实心底色 + 面板受光渐变 + 倒角与三层投影，更有厚度
   *   mac    液态玻璃皮肤：不换字体，玻璃更通透 + 高光/卷边描边，液态流动感
   *   material Material Design 3 风格：实色色调表面 + 大圆角 + 层级投影
   *   github  GitHub（Primer）风格：实色画布 + 1px 描边 + 6px 圆角控件 + 焦点环
   *   winui2 WinUI 2（UWP / Win10）风格：直角控件 + Acrylic 亚克力 + 紧凑密度
   *   winui3 WinUI 3（Win11）风格：8px 圆角 + Mica 云母 + 宽松密度 + Segoe UI Variable
   *   minecraft 我的世界（Java 版）风格：全直角 + 黑色外框 + 立体倒角 + 物品栏槽位灰 + 草方块绿 + 羊毛 / 深板岩背景 + 像素字体
   *   ba      BA 主题（蔚蓝档案）：晴空蓝白 / 夏莱夜色、光环装饰与角色立绘
   *   tui     TUI（命令行）主题：终端窗口观感、黑底等宽、底部可点击提示符，固定深色
   *   win10  Win10 桌面：自动全屏，功能以桌面图标呈现，双击打开
   * 用单一字段表达「相斥」，避免多个布尔同时为真。
   */
  experimental:
    | 'off'
    | 'mica'
    | 'mac'
    | 'frosted'
    | 'material'
    | 'github'
    | 'winui2'
    | 'winui3'
    | 'minecraft'
    | 'ba'
    | 'tui'
    | 'win10'
  /**
   * Material Design 3 风格类型（仅在 experimental = 'material' 时生效）：
   *   baseline   M3 静态基线配色（官方默认色板，表面不跟随主题色）
   *   you        Material You：以主题色为种子生成色调板（dynamic color）
   *   expressive M3 Expressive：更浓的容器色 / 更大的形状 / 强调排版
   */
  materialStyle: 'baseline' | 'you' | 'expressive'
  /**
   * GitHub（Primer）配色子主题（仅在 experimental = 'github' 时生效）：
   *   system    跟随外观里的主题设置（浅色取 Light、深色取 Dark），默认
   *   light     Primer Light：日间主题
   *   dark      Primer Dark：夜间主题
   *   dimmed    Dark dimmed：低对比夜间主题（GitHub 的招牌子主题）
   *   light-hc  Light High Contrast：高对比，目标对比度 ≥ 7:1
   *   dark-hc   Dark High Contrast：高对比，目标对比度 ≥ 7:1
   *
   * 与 Primer 一致：子主题**独立于**明暗设置——可以在主题为浅色时选暗色子主题，
   * 反之亦然（GitHub 官方就允许这种组合）。`system` 是唯一跟随主题的一项。
   */
  githubStyle: 'system' | 'light' | 'dark' | 'dimmed' | 'light-hc' | 'dark-hc'
  /**
   * 开发模式授权到期时间（epoch ms，0 = 未授权）。
   * 需在后台白名单内的邮箱通过验证码验证后才能获得，有效期 1 天；
   * 到期自动关闭，再次开启需重新验证邮箱。
   */
  devModeGrantedUntil: number
  /** 开发模式授权令牌（服务端签发，用于查询状态 / 解除授权）。 */
  devModeToken: string
  /** 授权邮箱的掩码展示形式（如 a***@example.com），仅用于界面显示。 */
  devModeEmailMasked: string
  /** 开发模式当前是否开启（仅在授权有效期内可自由开关）。 */
  devModeEnabled: boolean
  /**
   * 开发模式下的主页安全防护档位：
   *   full 完全模拟（默认，拦截危险操作）
   *   warn 仅提示不阻止（照常执行但提示真实情况）
   *   off  完全关闭（不做任何安全检查）
   */
  devModeSecurityMode: 'full' | 'warn' | 'off'
  /**
   * 启动时自动检查启动器更新（默认开启）。
   * 关闭后仅在设置页手动点「检测更新」时才检查。
   */
  autoCheckLauncherUpdate: boolean
  /**
   * 每次进入启动器自动检查已安装的联网校验主页是否有更新（默认开启）。
   * 关闭后不自动检查，「主页 → 可更新」栏也不显示自动结果。
   */
  autoCheckHomepageUpdate: boolean
  /**
   * 实验性（默认关闭）：自动翻译资源名与简介。
   * 开启后经免费在线翻译接口即时翻译（会联网）；本地模式下不翻译。
   */
  autoTranslateResources: boolean
  /**
   * 自动翻译的子选项：是否翻译资源名（模组 / 资源包 / 光影的名称）。
   * 仅在 autoTranslateResources 开启时生效，默认开启；关闭后只翻译简介与正文。
   */
  translateResourceNames: boolean
  /**
   * 实例页是否查询并展示服务器状态（名称 / MOTD / 在线人数），默认开启。
   *
   * 开启后会经 uapis.cn 查询服务器状态（会联网）；关闭后服务器条目仅显示名称与地址。
   */
  showServerStatus: boolean
  /**
   * 点击主窗口关闭按钮时的行为。
   *
   *   ask   每次询问（默认）：弹框让用户选「完全关闭 / 退至后台 / 取消」
   *   tray  退至后台：直接隐藏到系统托盘，程序继续运行（联机不中断）
   *   quit  直接关闭：直接退出程序（联机中会先停掉组网）
   *
   * 只有「退至后台」需要托盘；托盘建不起来时（个别 Linux 桌面缺 AppIndicator）
   * 会退回「完全关闭」，否则隐藏后将无法再唤回窗口。
   */
  closeBehavior: 'ask' | 'tray' | 'quit'
  /**
   * 是否已保存 uapis.cn 的 API KEY。
   *
   * 这是**派生状态**，不是持久字段：真实 KEY 由主进程经系统安全存储加密保存，
   * 既不下发到渲染层，也不写入 settings.json，所以这里只暴露「有没有」。
   * 访客额度的限额更低，填了 KEY 后翻译并发会相应提高。
   */
  uapisApiKeySet: boolean
  /**
   * 「联机」板块是否已同意 MCTier 许可协议（epoch ms，0 = 未同意）。
   *
   * MCTier 自有代码采用「源码可得（source-available）非商业许可」，
   * 与本启动器的开源协议不兼容，因此单独设门禁：首次进入联机板块必须确认。
   */
  multiplayerLicenseAcceptedAt: number
  /**
   * 联机 · 玩家名称（大厅中显示的名字）。
   */
  multiplayerPlayerName: string
  /**
   * 联机 · 是否使用私有服务器（自建 EasyTier 节点 / WebRTC 信令）。
   */
  multiplayerUsePrivateServer: boolean
  /** 联机 · 私有 EasyTier 节点地址。 */
  multiplayerEasytierServer: string
  /** 联机 · 私有 WebRTC 信令服务器地址。 */
  multiplayerSignalingServer: string
  /** 联机 · 是否使用虚拟域名。 */
  multiplayerUseDomain: boolean
  /** 联机 · 启动时自动创建/加入大厅。 */
  multiplayerAutoLobbyEnabled: boolean
  /** 联机 · 自动大厅名称。 */
  multiplayerLobbyName: string
  /** 联机 · 自动大厅密码。 */
  multiplayerLobbyPassword: string
  /** 联机 · 自定义 EasyTier 节点列表（备用节点，内置节点不在此保存）。 */
  multiplayerCustomNodes: Array<{ name: string; address: string }>
  /** 联机 · 提示音音量（0–1）。 */
  multiplayerSoundVolume: number
  /** 联机 · 各类提示音开关（新消息 / 成员加入 / 成员离开）。 */
  multiplayerSoundNewMsg: boolean
  multiplayerSoundJoined: boolean
  multiplayerSoundLeft: boolean
  /** 联机 · 消息免打扰。 */
  multiplayerDndEnabled: boolean
  /** 联机 · 免打扰起始（自 0 点起的分钟数）。 */
  multiplayerDndStart: number
  /** 联机 · 免打扰结束（自 0 点起的分钟数）。 */
  multiplayerDndEnd: number
  /** 联机 · 全局快捷键：唤出主窗口。 */
  multiplayerSummonHotkey: string
  /** 联机 · 消息弹幕开关。 */
  multiplayerDanmakuEnabled: boolean
  /** 联机 · 弹幕字号（px）。 */
  multiplayerDanmakuFontSize: number
  /** 联机 · 弹幕速度（秒/屏）。 */
  multiplayerDanmakuSpeed: number
  /** 联机 · 弹幕透明度（0–1）。 */
  multiplayerDanmakuOpacity: number
  /** 联机 · 弹幕轨道数。 */
  multiplayerDanmakuTracks: number
  /** 联机 · 界面主题偏好（跟随系统 / 亮色 / 暗色）。 */
  multiplayerTheme: 'system' | 'light' | 'dark'
  /** 联机 · 联机时长与统计的本地数据。 */
  multiplayerStatsMinutes: number
  /** 联机 · 加入大厅次数。 */
  multiplayerJoinCount: number
  /** 联机 · 作为房主次数。 */
  multiplayerHostCount: number

  /* ==================== AI 助手 ==================== */

  /**
   * AI 助手总开关。
   *
   * 关闭时下面所有 AI 相关能力均不生效（悬浮球、游戏内浮层、报错分析、工具调用），
   * 但配置值原样保留，重新打开即可继续用。
   */
  aiEnabled: boolean
  /** 接口格式（决定请求体与路径怎么拼），见 `AiApiFormat`。 */
  aiFormat: AiApiFormat
  /** API 地址（只填到版本根，如 `https://api.openai.com/v1`；路径由主进程按格式拼接）。 */
  aiBaseUrl: string
  /**
   * 派生字段：API 密钥**是否已保存**。
   *
   * 真实密钥只存在于主进程的安全存储（safeStorage 加密落盘），既不随设置下发到
   * 渲染层、也不写进 settings.json，因此界面只能显示「已设置 / 未设置」。
   */
  aiApiKeySet: boolean
  /** 自定义请求头（JSON 对象文本，可选；留空则不附加）。 */
  aiHeaders: string
  /** 模型 ID，如 `gpt-4o-mini` / `claude-3-5-sonnet-latest` / `qwen2.5:7b`。 */
  aiModel: string
  /** 悬浮球开关：开启后桌面右下角出现可拖动的圆形助手入口。 */
  aiBallEnabled: boolean
  /** 悬浮球横坐标（屏幕逻辑像素）；-1 表示尚未拖动过，按「右下角」现算。 */
  aiBallX: number
  /** 悬浮球纵坐标；-1 同上。 */
  aiBallY: number
  /** 语音聊天：麦克风语音输入 + 回复语音播报。 */
  aiVoiceEnabled: boolean
  /** 语音识别模型 ID（OpenAI 兼容接口的 `model` 字段，默认 `whisper-1`）。 */
  aiVoiceModel: string
  /** 启动失败 / 安装报错时，自动把错误交给 AI 分析并给出处理建议。 */
  aiAutoAnalyzeErrors: boolean
  /** 是否允许 AI 调用启动器工具（MCP）。关闭时模型仍可聊天，但工具一律拒绝。 */
  aiToolsEnabled: boolean
  /**
   * 每个工具的授权策略（键 = 工具名）。
   *
   * 缺省值按工具自带的 `risk` 推导：`safe` 默认放行、`dangerous` 默认每次询问。
   * 用户可在此表里改为「总是允许 / 总是拒绝」。
   */
  aiToolPolicy: Record<string, AiToolPolicy>
  /** 带进对话的历史轮数上限（1–50）。 */
  aiHistoryTurns: number

  /* ==================== 游戏内 HUD 浮层 ==================== */

  /**
   * 游戏内 HUD 浮层的**总开关**。
   *
   * 三块内容（联机大厅状态 / AI 助手 / 网易云歌词）共用同一个透明置顶穿透窗口，
   * 因此只保留这一个总开关 + 一组「显示内容」子选项，而不是每块内容各配一个开关：
   * 之前三个开关分散在「AI 助手」「联机」「实验性功能」三处，彼此还互相影响
   * （关掉一处不知道另一处还开着），用户很难建立「它们其实是同一块浮层」的心智。
   */
  hudEnabled: boolean
  /** 浮层整体透明度（0–1）：三块内容统一生效。 */
  hudOpacity: number
  /** 子选项：显示联机大厅状态（成员列表 / 人数）。 */
  hudShowMultiplayer: boolean
  /** 子选项：显示 AI 助手状态与最近一条回复。 */
  hudShowAi: boolean
  /** 子选项（实验性）：显示网易云音乐正在播放的歌词。 */
  hudShowLyrics: boolean
}

/* ------------------------------------------------------------------ */
/* AI 助手                                                              */
/* ------------------------------------------------------------------ */

/**
 * AI 接口格式。
 *
 * - `openai`     OpenAI Chat Completions（`/chat/completions`，最常见的兼容网关都走这套）
 * - `anthropic`  Claude Messages（`/v1/messages`）
 * - `gemini`     Google Generative Language（`:generateContent`）
 * - `ollama`     本地 Ollama（`/api/chat`，无需密钥）
 * - `custom`     完全自定义端点（按 OpenAI 的请求体发送，路径用 `aiBaseUrl` 原样）
 */
export type AiApiFormat = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'custom'

/** 单个工具的授权策略：直接放行 / 每次询问 / 禁止。 */
export type AiToolPolicy = 'allow' | 'ask' | 'deny'

/** 工具的「危险等级」：safe 无需确认，dangerous 默认每次询问。 */
export type AiToolRisk = 'safe' | 'dangerous'

/** 一个可被 AI 调用的启动器工具（MCP 风格的 name / description / inputSchema）。 */
export interface AiToolSpec {
  name: string
  /** 给模型看的说明。 */
  description: string
  /** JSON Schema（MCP 同款写法）。 */
  inputSchema: Record<string, unknown>
  risk: AiToolRisk
  /** 给用户看的标题（确认框里显示）。 */
  title: string
}

/** 等待用户确认的一次工具调用。 */
export interface AiToolRequest {
  /** 本次调用的唯一 id，用户决定后原样回传。 */
  id: string
  name: string
  title: string
  risk: AiToolRisk
  /** 调用参数（原样展示给用户核对）。 */
  args: Record<string, unknown>
  /** 一句话描述「将要做什么」，供确认框正文使用。 */
  summary: string
}

/** 对话消息（仅保留三种角色，工具结果以 user 文本回灌，兼容各家接口）。 */
export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** 一次对话的结果。 */
export interface AiChatResult {
  ok: boolean
  /** 助手回复正文（Markdown）。失败时为空串。 */
  text: string
  /** 失败原因（可直接展示）。 */
  error?: string
  /** 本轮实际执行过的工具名（用于界面提示「做了什么」）。 */
  usedTools: string[]
}

/** 报错自动分析的结果。 */
export interface AiErrorAnalysis {
  ok: boolean
  text: string
  error?: string
}

/**
 * 网易云歌词浮层的快照（主进程按播放进度逐句算出，推给 HUD 窗口）。
 *
 * 只送「上一句 / 当前句 / 下一句」三行而不是整份歌词：HUD 窗口常驻置顶、
 * 每隔几百毫秒就可能刷新一次，整份 LRC（几十到几百行）传输和重渲染都不划算，
 * 而浮层上也最多展示三行。
 */
export interface NeteaseLyricsState {
  /** 是否应当显示歌词卡片（实验开关 + Windows + 已连上正在播放的网易云）。 */
  enabled: boolean
  /**
   * 当前展示状态：
   *   off     开关没开 / 非 Windows（整块不显示）
   *   idle    开着但网易云没有正在播放的歌曲
   *   loading 已识别到曲目，正在取歌词
   *   sync    已拿到歌词，正在逐句同步
   *   nolyric 歌曲识别到了，但该曲目没有可用歌词（纯音乐 / 无版权）
   *   error   取歌词失败（网络 / 接口异常）
   */
  status: 'off' | 'idle' | 'loading' | 'sync' | 'nolyric' | 'error'
  /** 曲名 / 歌手（识别到但无歌词时也用于回显）。 */
  title: string
  artist: string
  /**
   * 来源应用的可读名称（如「网易云音乐」）。
   *
   * 由 SMTC 会话的 AUMID 反查归属进程得到；空串表示没解析出来，浮层会退回通用文案。
   */
  source?: string
  /** 三行歌词：上一句（可能为空串）。 */
  prev: string
  /** 当前句（空串 = 前奏 / 间奏）。 */
  current: string
  /** 下一句（可能为空串）。 */
  next: string
  /** 失败 / 无歌词时给玩家的一句话原因（可直接展示）。 */
  message?: string
}

/** 网易云歌词浮层的渲染层接口。 */
export interface NeteaseLyricsApi {
  /** 订阅歌词快照（HUD 窗口用）。 */
  onLyricsState: (cb: (state: NeteaseLyricsState) => void) => () => void
  /** 窗口刚建好时主动拉一次当前快照（订阅可能晚于主进程那次推送）。 */
  lyricsState: () => Promise<NeteaseLyricsState>
  /**
   * 手动校准：把当前句向上（-1）/ 向下（+1）移一行并重锚。
   *
   * 网易云的 SMTC 从不发布时间轴（实测播放 / 暂停 / 拖动都是全零 + 哨兵），
   * 歌词进度只能本地外推，中途加入 / 拖动过的漂移不可检测 —— 这是唯一对齐手段。
   */
  lyricsNudge: (direction: -1 | 1) => void
}

/** AI 浮层（游戏内 HUD）的快照。 */
export interface AiHudState {
  /** 是否应当显示（HUD 总开关 + 「显示 AI 助手」子选项 + AI 总开关 + 游戏运行中）。 */
  enabled: boolean
  /**
   * 游戏是否运行中（与开关无关的「现场」信号）。
   *
   * 主进程判断这扇浮层窗还需不需要时用它：`enabled` 可以被用户关掉开关变成 false，
   * 但窗口存续要同时看「游戏在跑」和「有没有内容可显示」，两者混在一个字段里会
   * 出现「关了开关就连联机 HUD 一起被拆掉」的问题。
   */
  active: boolean
  opacity: number
  /** 当前状态：idle 待命 / thinking 思考中 / speaking 播报中 / listening 收音中。 */
  status: 'idle' | 'thinking' | 'speaking' | 'listening'
  /** 最近一条助手回复（用于浮层字幕）。 */
  text: string
  /** 最近一条用户输入（用于浮层回显）。 */
  lastUser: string
}

/* ------------------------------------------------------------------ */
/* 关于页 / 协议 / 更新（来自服务端）                                    */
/* ------------------------------------------------------------------ */

/** 主进程日志窗口的单条日志。 */
export interface DebugLogEntry {
  /** epoch ms */
  ts: number
  level: 'info' | 'warn' | 'error'
  message: string
}

/** 调试日志上传结果。 */
export interface DebugSubmitResult {
  ok: boolean
  /** 该密钥剩余可用次数。 */
  remaining: number
  /** 供界面展示的结果文案。 */
  message: string
}

export interface AboutLink {
  name: string
  url: string
}

export interface AboutPerson {
  id: string
  name: string
  /** 职位 / 描述，可选。 */
  role?: string
  /** 头像 URL（可选）。 */
  avatar?: string
  links: AboutLink[]
}

export interface AboutGroup {
  id: string
  name: string
  people: AboutPerson[]
}

export interface AgreementContent {
  privacy: string
  terms: string
  /** 服务端更新时间（epoch ms），可选。 */
  updatedAt?: number
}

/**
 * 协议状态：由主进程联网核对后下发。
 * version 为「隐私政策 + 用户协议」的内容指纹；与服务端最新内容一致时不需要重新同意。
 */
export interface AgreementStatus {
  /** 当前服务端协议内容版本指纹（离线 / 不可达或内容为空时为空串）。 */
  version: string
  /** 是否需要（重新）同意：首次使用，或协议内容发生变化。 */
  needsConsent: boolean
  /** 当前协议正文；联网失败时为 null（渲染层展示离线提示）。 */
  content: AgreementContent | null
}

/** 公告展示时机。 */
export type AnnouncementTiming = 'every-launch' | 'first-launch-after-publish'

/**
 * 服务端下发的一条公告。
 *
 * - important：是否重要。启动器选择「仅显示重要公告」时只展示这类。
 * - timing：什么时候显示。every-launch 每次开启都显示；
 *   first-launch-after-publish 发布后（或再次发布后）首次开启时显示一次。
 */
export interface Announcement {
  id: string
  title: string
  /** 正文，支持 Markdown。 */
  body: string
  important: boolean
  timing: AnnouncementTiming
  /** 发布时间（epoch ms）。 */
  publishedAt: number
  /** 更新时间（epoch ms），可选。 */
  updatedAt?: number
}

export interface UpdateInfo {
  /** 最新版本号，如 "0.2.0"。 */
  version: string
  /**
   * 实际下载地址。
   *
   * 客户端拉取后会**按当前身份重写**（见 server.ts 的 resolveUpdateForIdentity）：
   * 便携版优先取 portableUrl，安装版优先取 installerUrl；本类型缺失时回退到另一种，
   * 保证旧服务端（只有 url）与「只发了一种包」的新服务端都不会让用户收不到更新。
   * 因此下载与界面展示只需读这一个字段。
   */
  url: string
  /** 文件名（缺省时从 url 推导）。 */
  filename?: string
  /** 安装版（NSIS 安装包）下载地址；旧服务端没有此字段。 */
  installerUrl?: string
  installerFilename?: string
  /** 便携版（单文件 exe）下载地址；旧服务端没有此字段。 */
  portableUrl?: string
  portableFilename?: string
  /** 服务端产物的包类型（nsis / msi / portable / dmg / appimage / deb / rpm / apk）；旧服务端无此字段。 */
  kind?: string
  /** 更新说明，可选。 */
  notes?: string
  /** 发布时间（epoch ms），可选。 */
  publishedAt?: number
  /** 是否为预发布版：由服务端后台勾选决定，为 true 时启动自动检查不弹提示。 */
  prerelease?: boolean
  /**
   * 是否为「重要版本」：由服务端后台勾选。为 true 时，无论用户是否开启自动更新，
   * 只要当前版本号与服务端不完全一致，就推送更新提示。
   */
  important?: boolean
}

/** 整合包格式。native 为启动器自带格式。 */
export type ModpackFormat = 'modrinth' | 'mcbbs' | 'native'

/** 可导出条目的通用描述（用于文件树复选展示）。 */
export interface ExportItem {
  name: string
  /** 字节数；目录或未知大小时为 0。 */
  size: number
}

/** 导出一个实例时可选择的全部内容清单（由主进程扫描得到）。 */
export interface ModpackExportInventory {
  hasGameSettings: boolean
  hasModConfigs: boolean
  hasServersList: boolean
  worlds: ExportItem[]
  resourcePacks: ExportItem[]
  hasJei: boolean
  gunPacks: ExportItem[]
  disabledMods: ExportItem[]
  schematics: ExportItem[]
}

/** 用户在导出界面所做的选择。 */
export interface ModpackExportOptions {
  format: ModpackFormat
  includeGameSettings: boolean
  includeModConfigs: boolean
  includeServersList: boolean
  worlds: string[]
  resourcePacks: string[]
  includeJei: boolean
  gunPacks: string[]
  includeDisabledMods: boolean
  schematics: string[]
}

/* ------------------------------------------------------------------ */
/* 启动器自实现的资源管理器（替代打开系统资源管理器）                     */
/* ------------------------------------------------------------------ */

/** 目录里的一项。 */
export interface FileEntry {
  name: string
  /** 绝对路径 */
  path: string
  isDir: boolean
  /** 字节数；目录为 0 */
  size: number
  /** 修改时间（epoch ms） */
  mtime: number
}

/** 左栏快捷入口：驱动器或常用位置。 */
export interface FilePlace {
  name: string
  path: string
  kind: 'drive' | 'place'
}

/** 内置编辑器读到的文本文件内容。 */
export interface FileTextContent {
  content: string
  /** 字节数 */
  size: number
  /** 修改时间（epoch ms） */
  mtime: number
}

/** 整合包探测结果（导入前用于展示与重命名）。 */
export interface ModpackProbe {
  format: ModpackFormat
  name: string
  mcVersion: string
  loader: string | null
  loaderVersion: string
  summary: string
}

/** 从「资源下载 → 整合包」安装时记录的项目与版本来源（用于版本校验与更新）。 */
export interface ModpackOrigin {
  source: 'modrinth' | 'curseforge'
  slug: string
  versionId: string
  versionNumber: string
}

export interface UpdateCheckResult {
  /** 当前启动器版本。 */
  currentVersion: string
  /** 服务端发布的最新版本信息；服务端不可达时为 null。 */
  latest: UpdateInfo | null
  hasUpdate: boolean
  /**
   * 服务端最新版本是否为预发布版（由服务端后台勾选，启动器不再自行按版本号判断）。
   * 为 true 时启动自动检查不弹提示（仍可由设置页手动检查 / 安装）。
   */
  latestIsPrerelease: boolean
  /**
   * 服务端最新版本是否为「重要版本」（由服务端后台勾选）。
   * 为 true 时，无论是否开启自动更新，只要满足下面的 importantApplies 且版本号不完全一致就推送。
   */
  latestIsImportant: boolean
  /**
   * 重要版本是否对「当前启动器」生效：仅当启动器主版本号（去掉 -beta1 这类后缀）
   * <= 重要版本主版本号时为 true，避免把一条旧的重要版本推给已升级到更新主版本的用户。
   */
  importantApplies: boolean
}

export type LoaderKind = 'fabric' | 'quilt'

/** Forge-family loaders, installed by running their installer with Java. */
export type ForgeKind = 'forge' | 'neoforge'

/** Modrinth project types we surface in the UI. */
export type ModrinthType = 'mod' | 'resourcepack' | 'shader' | 'modpack'

/**
 * 资源来源。缺省（undefined）视为 Modrinth；CurseForge 的结果会显式标注。
 * 之所以用可选字段而不是必填：Modrinth 的 DTO 由网络进程构造，路径很长，
 * 让「只有新增来源才需要标注」可以把改动面压到最小。
 */
export type ModSource = 'modrinth' | 'curseforge'

/** 资源下载页的来源筛选。 */
export type SourceFilter = 'all' | 'modrinth' | 'curseforge'

/** Folder names inside a game directory. */
export type ResourceKind = 'resourcepacks' | 'shaderpacks'

export interface ResourceFile {
  name: string
  size: number
  path: string
  /** Modrinth 项目标题（联网补齐后才有；「仅获取元数据」或本地模式下不联网，恒为空）。 */
  displayName?: string
  /** 中文译名（来自 MC百科；「社区资源来源」允许时才有）。 */
  translatedName?: string
  /** Modrinth 项目图标，命中时才有。 */
  iconUrl?: string
  /** Modrinth 项目 slug，命中时才有，用于打开详情页。 */
  slug?: string
  /** Modrinth 项目简介，命中时才有。 */
  description?: string
  /** 元数据来源；缺省为 Modrinth。 */
  source?: ModSource
  /** 项目主页地址（见 ModrinthProject.pageUrl）。 */
  pageUrl?: string
}

/** 后台补齐已安装光影 / 资源包 Modrinth 元数据时的推送载荷。 */
export interface ResourceUpdated {
  versionId: string
  kind: ResourceKind
  file: ResourceFile
}

/** 可检测更新的资源类型：模组 / 资源包 / 光影。 */
export type UpdateKind = 'mod' | 'resourcepack' | 'shader'

/**
 * 单个资源的更新检测结果。
 *
 * **只在「能确认本地文件确实来自该项目、且该项目有更新的兼容版本」时才产生**：
 * 认错项目会导致更新时删掉用户的资源，所以定位不到本地版本时一律不报（见 resource-updates.ts）。
 */
export interface ResourceUpdateInfo {
  /** 本地文件绝对路径；与 ModEntry.path / ResourceFile.path 一致，作为界面 key。 */
  path: string
  kind: UpdateKind
  /** 本地当前版本号（能从版本列表里定位到时才有）。 */
  currentVersion: string
  /** Modrinth 上最新的兼容版本号。 */
  latestVersion: string
  /** 最新版本的下载文件（primary 优先）。 */
  fileUrl: string
  filename: string
  size: number
  /** Modrinth 项目 slug。 */
  slug: string
  /** Modrinth 项目标题。 */
  title: string
}

/** 更新检测的增量推送：每判定完一项推送一次；update 为 null 表示该项无更新 / 无法判断。 */
export interface ResourceUpdateEvent {
  versionId: string
  /** Tauri 检测绑定的真实游戏根；旧 Electron 事件可省略。 */
  scopeRoot?: string
  path: string
  kind: UpdateKind
  update: ResourceUpdateInfo | null
}

export interface ModrinthProject {
  slug: string
  title: string
  description: string
  icon_url?: string
  downloads: number
  categories: string[]
  project_type: string
  /** 来源；缺省为 Modrinth。 */
  source?: ModSource
  /**
   * 项目主页地址。CurseForge 是 curseforge.com/…，Modrinth 由界面按类型拼；
   * 有这个字段时界面优先用它，避免把 CurseForge 项目链到 modrinth.com。
   */
  pageUrl?: string
  /** 是否允许第三方渠道下载（CurseForge 的 allowModDistribution；false = 只能去官网下）。 */
  downloadable?: boolean
  /**
   * 中文译名（来自 MC百科）。仅在「社区资源来源」允许查询 MC百科时才有。
   * 用于「标题显示译名」与「按译名搜索」。
   */
  translatedName?: string
  /** MC百科条目地址（有译名时通常一并给出，供「在 MC百科 查看」）。 */
  mcmodUrl?: string
}

/** Modrinth 单个项目的完整信息（含 body 完整介绍，用于「完整介绍」弹窗）。 */
export interface ModrinthProjectDetail {
  slug: string
  title: string
  description: string
  /** 完整介绍正文（Markdown）。 */
  body: string
  icon_url?: string
  downloads: number
  categories: string[]
  project_type: string
  /** 来源；缺省为 Modrinth。 */
  source?: ModSource
  /** 项目主页地址（见 ModrinthProject.pageUrl）。 */
  pageUrl?: string
  /** 中文译名（来自 MC百科，见 ModrinthProject.translatedName）。 */
  translatedName?: string
  /** MC百科条目地址。 */
  mcmodUrl?: string
}

/**
 * MC百科（mcmod.cn）搜索命中的一条条目。
 *
 * 用于提供中文名（译名）并把中文查询词解析回原文名，从而支持「原名 / 译名均可搜」。
 */
export interface McmodHit {
  /** 条目 id（/class/<id>.html 或 /modpack/<id>.html 中的数字）。 */
  id: string
  /** 条目类型：模组条目为 class，整合包为 modpack。 */
  kind: 'class' | 'modpack'
  /** 中文名（译名）。 */
  nameZh: string
  /** 原文名（英文名）；MC百科未给出时回退为中文名。 */
  nameEn: string
  /** 条目地址。 */
  url: string
}

/** Modrinth 搜索分页结果。 */
export interface ModrinthSearchResult {
  hits: ModrinthProject[]
  /** 搜索结果总数（用于判断是否还有更多可加载）。 */
  totalHits: number
}

/** Modrinth 版本声明的依赖项。 */
export interface ModrinthDependency {
  /** 依赖的具体版本 id；null 表示不限版本，取适配的任意版本。 */
  version_id: string | null
  /** 依赖的项目 id。 */
  project_id: string | null
  /** 依赖的文件名（部分条目提供）。 */
  file_name: string | null
  /** required=必需前置；optional=可选；incompatible=互斥；embedded=已内嵌。 */
  dependency_type: 'required' | 'optional' | 'incompatible' | 'embedded'
}

export interface ModrinthVersion {
  id: string
  name: string
  version_number: string
  game_versions: string[]
  loaders: string[]
  downloads: number
  date_published?: string
  files: Array<{ url: string; filename: string; primary: boolean; size: number }>
  /** 依赖声明；required 项在安装到实例时需检查是否已有前置。 */
  dependencies?: ModrinthDependency[]
  /** 来源；缺省为 Modrinth。 */
  source?: ModSource
  /** 是否可在启动器内直接下载（CurseForge 禁止分发时为 false）。 */
  downloadable?: boolean
  /** 文件页地址（禁止分发时用于跳转官网）。 */
  pageUrl?: string
}

/* ------------------------------------------------------------------ */
/* 自定义主页（单文件 HTML 脚本）                                        */
/* ------------------------------------------------------------------ */

/**
 * 脚本元信息块 `<!--@hcpage { … } -->` 的解析结果。
 * 服务端分配编号后会把 id 注入该块，其余字节保持不变。
 */
export interface HomepageMeta {
  /** 服务端分配的编号（HC-XXXXXX）；空串表示无编号脚本，走本地检测流程。 */
  id: string
  name: string
  author: string
  version: string
  description: string
  /** 要求的最低启动器版本；空串表示不限制。 */
  minLauncher: string
}

/** 静态检测发现的外部地址。 */
export interface HomepageExternal {
  url: string
  /** 用途：脚本 / 样式 / 图片 / 接口请求 / 页面嵌套 / 链接。 */
  kind: string
  /** 是否为外链脚本（.js/.mjs）：内容会被取回后按本地规则判断，而非直接拒绝。 */
  code?: boolean
}

/** 脚本静态安全检测结果。 */
export interface HomepageRisk {
  /** safe 可直接运行；warn 需用户确认；reject 一律拒绝运行。 */
  level: 'safe' | 'warn' | 'reject'
  /** 命中「拒绝运行」规则的中文原因。 */
  blocks: string[]
  /** 检测到的外部地址清单（写明有什么）。 */
  externals: HomepageExternal[]
}

/** 运行时被安全策略拦截后的封锁记录（按脚本标识绑定，内容改动不会自动解除）。 */
export interface HomepageBlock {
  /** epoch ms */
  at: number
  /** 命中的危险行为说明。 */
  reason: string
}

/** 联网校验结果。 */
export type HomepageVerify = 'verified' | 'mismatch' | 'local' | 'unchecked'

/** 本地已安装的主页脚本（不含脚本正文）。 */
export interface HomepageEntry {
  /** 本地文件标识（文件名主干），用于引用脚本。 */
  id: string
  meta: HomepageMeta
  sha256: string
  size: number
  /** epoch ms */
  installedAt: number
  risk: HomepageRisk
  /** 最近一次联网校验结果；'local' 表示无编号脚本无需联网。 */
  verify: HomepageVerify
  /** 当前脚本内容是否已被用户确认运行（无编号脚本首次确认）。 */
  confirmed: boolean
  /** 当前脚本内容是否已被用户授权联网。 */
  networkApproved: boolean
  /** 是否为当前启用的主页。 */
  active: boolean
  /** 运行时被安全策略拦截过：一旦存在即永久禁止再启用，只能删除或重新导入。 */
  blocked?: HomepageBlock
}

/** 本地已安装的主页脚本（含脚本正文）。 */
export interface HomepageSource extends HomepageEntry {
  content: string
}

/** 联网校验的完整返回。 */
export interface HomepageVerifyResult {
  entry: HomepageEntry
  /** 联网请求是否成功；false 表示服务端不可达，按无编号脚本流程处理。 */
  reachable: boolean
  /** 面向用户的中文说明。 */
  message: string
  /** 服务端查无此编号（未上架 / 已下架 / 私密）；与「哈希不一致」需分别提示。 */
  notFound?: boolean
  /**
   * 哈希不一致、但线上存在新版本：说明只是本地版本过期，而非脚本被篡改。
   * 界面应优先引导更新；只有确认没有新版本时才按「哈希不一致」拒绝运行。
   */
  outdated?: boolean
  /** 存在新版本时的本地版本号（用于提示「v旧 → v新」）。 */
  localVersion?: string
  /** 存在新版本时的线上最新版本号。 */
  latestVersion?: string
  /**
   * 哈希不一致，但线上并没有更新的版本（版本号相同或本地更高）：
   * 说明差异来自本地编辑，而非线上有新版。这种情况下「拒绝运行」是死路——
   * 作者正在开发自己的脚本时永远跑不起来，也无法通过「更新」回到线上版。
   * 界面应允许用户确认后继续运行（等同无编号脚本的本地确认流程）。
   */
  locallyEdited?: boolean
  /** 线上版本号（locallyEdited 时用于说明「本地 vX 与线上 vY」）。 */
  marketVersion?: string
}

/** 主页市场条目（服务端下发）。 */
export interface MarketScript {
  id: string
  name: string
  author: string
  description: string
  version: string
  sha256: string
  size: number
  downloads: number
  /** epoch ms */
  updatedAt: number
  /** 服务端上的脚本下载地址。 */
  url: string
}

/** 主页「可更新」检测结果：某个已安装脚本在服务端有更新版本。 */
export interface HomepageUpdate {
  /** 本地已安装脚本的标识（HomepageEntry.id）。 */
  localId: string
  /** 服务端编号（HC-XXXXXX）。 */
  id: string
  name: string
  author: string
  /** 本地已安装版本号。 */
  localVersion: string
  /** 服务端最新版本号。 */
  latestVersion: string
  /** 服务端最新脚本 SHA256（与本地不同即视为有更新）。 */
  latestSha256: string
  /** 服务端上的下载地址。 */
  url: string
  /** 服务端最新脚本大小（字节）；已知时可跳过下载前的 HEAD 探测。 */
  size?: number
  /** 服务端更新时间（epoch ms）。 */
  updatedAt: number
}

/** 投稿内容（启动器内自助投稿）。 */
export interface HomepageSubmitPayload {
  filename: string
  /** 脚本原文（base64）。 */
  contentBase64: string
  name: string
  author: string
  description: string
  version: string
  visibility: 'public' | 'private'
  /** 开发者邮箱：用于接收验证码与审核结果 / 永久管理链接。 */
  email: string
  /** 邮箱验证码（6 位数字）。 */
  code: string
}

/** 发送邮箱验证码的结果。 */
export interface HomepageEmailCodeResult {
  ok: boolean
  /** 验证码有效期（秒）。 */
  ttl: number
  /** 重新发送的冷却时间（秒）。 */
  cooldown: number
}

/* ------------------------------------------------------------------ */
/* 开发模式                                                             */
/* ------------------------------------------------------------------ */

/** 开发模式当前状态（供设置页渲染）。 */
export interface DevModeStatus {
  /** 是否有仍在有效期内的授权（未到期且未解除）。 */
  granted: boolean
  /** 授权到期时间（epoch ms，0 = 无）。 */
  expiresAt: number
  /** 开发模式是否开启（granted 为 false 时恒为 false）。 */
  enabled: boolean
  /** 掩码后的授权邮箱，用于展示（如 a***@example.com）。 */
  emailMasked: string
  /** 用户选择的档位（即使未授权也保留，便于下次验证后沿用）。 */
  securityMode: 'full' | 'warn' | 'off'
  /** 实际生效的档位：开发模式未开启时恒为 'full'。 */
  effectiveSecurityMode: 'full' | 'warn' | 'off'
}

/** 开发模式验证码发送结果。 */
export interface DevModeCodeResult {
  ok: boolean
  /** 验证码有效期（秒）。 */
  ttl: number
  /** 重新发送的冷却时间（秒）。 */
  cooldown: number
}

/** 开发模式验证结果。 */
export interface DevModeVerifyResult {
  ok: boolean
  /** 授权到期时间（epoch ms）。 */
  expiresAt: number
  error?: string
}

/** 投稿结果。 */
export interface HomepageSubmitResult {
  id: string
  sha256: string
  visibility: 'public' | 'private'
  /** 服务端注入编号后的最终脚本（base64），私密投稿审核后服务端会删文件，只能靠它留存。 */
  contentBase64: string
}

/* ------------------------------------------------------------------ */
/* 用户反馈                                                             */
/* ------------------------------------------------------------------ */

/** 服务端当前生效的上传限制（站长可在后台调整，启动器启动时拉取）。 */
export interface ServerLimits {
  /** 单个反馈附件大小上限（字节）。 */
  feedbackMaxBytes: number
  /** 单条反馈最多附件数量。 */
  feedbackMaxFiles: number
  /** 单个主页脚本大小上限（字节）。 */
  scriptMaxBytes: number
  /** 反馈关闭/撤销后附件保留天数。 */
  feedbackRetentionDays: number
  /** 反馈附件大小的服务端硬上限（字节，仅供界面提示）。 */
  feedbackMaxBytesCap: number
  /** 反馈附件数量的服务端硬上限（仅供界面提示）。 */
  feedbackMaxFilesCap: number
  /** 主页脚本大小的服务端硬上限（字节，仅供界面提示）。 */
  scriptMaxBytesCap: number
  /** 反馈附件保留天数的服务端硬上限（仅供界面提示）。 */
  feedbackRetentionDaysCap: number
}

/** 反馈附件（提交时传内容；渲染层只保留文件名与大小用于展示）。 */
export interface FeedbackFilePayload {
  /** 原始文件名（服务端会做安全处理）。 */
  name: string
  /** 文件内容（base64）。 */
  contentBase64: string
}

/** 提交反馈的载荷。 */
export interface FeedbackSubmitPayload {
  title: string
  description: string
  /** 提交者邮箱（需先经 sendFeedbackCode 验证）。 */
  email: string
  /** 邮箱验证码（6 位数字）。 */
  code: string
  /** 附件列表（每个 ≤ 3MB，可多个）。 */
  files: FeedbackFilePayload[]
  /** 附加诊断信息（如是否附带日志、启动器版本等），可选。 */
  meta?: Record<string, unknown>
}

/** 反馈提交结果。 */
export interface FeedbackSubmitResult {
  ok: boolean
  /** 服务端分配的反馈编号（成功时返回）。 */
  id: string
  error?: string
}

/** 发送反馈邮箱验证码的结果。 */
export interface FeedbackCodeResult {
  ok: boolean
  /** 验证码有效期（秒）。 */
  ttl: number
  /** 重新发送的冷却时间（秒）。 */
  cooldown: number
  error?: string
}

/**
 * 可选的免登录时长（秒）。与服务端白名单一一对应，0 = 永久。
 *
 * 43200 = 「本次会话」：令牌只保存在主进程内存里，退出反馈界面 / 重启启动器即失效。
 */
export type FeedbackLoginTtl = 43200 | 86400 | 604800 | 2592000 | 0

/**
 * 免登录登录结果（邮箱验证码换发令牌）。
 *
 * expiresAt：epoch ms；0 = 永久不过期。失败时 ok=false 并带 error。
 */
export interface FeedbackLoginResult {
  ok: boolean
  /** 令牌到期时间（epoch ms，0 = 永久）。仅成功时有意义。 */
  expiresAt: number
  error?: string
}

/**
 * 本机当前的免登录状态（**不含令牌本身**）。
 *
 * 令牌由主进程经系统安全存储持有，渲染层只拿得到「登录了哪个邮箱 / 什么时候过期」，
 * 与 uapis KEY 的处理一致。expiresAt = 0 表示永久。
 */
export interface FeedbackSessionStatus {
  email: string
  expiresAt: number
}

/** 反馈附件元信息（列表展示用）。 */
export interface FeedbackFileMeta {
  /** 服务端落盘文件名（下载时用）。 */
  name: string
  size: number
  /** 用户看到的原始文件名（落盘名带消息前缀时用于展示）。 */
  display?: string
}

/** 反馈对话里的一条消息。 */
export interface FeedbackMessage {
  id: string
  /** user = 提交者；admin = 站长 / 管理员。 */
  from: 'user' | 'admin'
  body: string
  /** epoch ms。 */
  at: number
  files: FeedbackFileMeta[]
}

/**
 * 启动器内展示的单条反馈（用户视角）。
 *
 * status：new（未回复）/ replied（已回复）/ closed（后台关闭）/ withdrawn（已撤销）。
 */
export interface FeedbackListItem {
  id: string
  title: string
  description: string
  fileCount: number
  files: FeedbackFileMeta[]
  createdAt: number
  status: 'new' | 'replied' | 'closed' | 'withdrawn'
  /** 是否已回复。 */
  replied: boolean
  reply: string
  repliedAt: number
  /** 对话消息条数（列表展示用）。 */
  messageCount: number
  /** 最后一条消息时间（epoch ms）。 */
  lastMessageAt: number
  /** 最后一条消息的发送方。 */
  lastFrom: 'user' | 'admin' | ''
  /** 最后一条消息正文（列表预览）。 */
  lastMessage: string
  /** 是否允许用户撤销（仅未回复时可撤销）。 */
  canWithdraw: boolean
}

/** 单条反馈的完整对话（「每个反馈独立界面」用）。 */
export interface FeedbackDetail extends FeedbackListItem {
  messages: FeedbackMessage[]
}

/** 在反馈里追加一条消息的载荷。 */
export interface FeedbackMessagePayload {
  id: string
  email: string
  code: string
  body: string
  files: FeedbackFilePayload[]
}

/** 追加消息的结果。 */
export interface FeedbackMessageResult {
  ok: boolean
  message?: FeedbackMessage
  error?: string
}

/** 读取单条反馈详情的结果。 */
export interface FeedbackDetailResult {
  ok: boolean
  feedback?: FeedbackDetail
  error?: string
}

/** 查询反馈列表结果。 */
export interface FeedbackListResult {
  ok: boolean
  feedbacks: FeedbackListItem[]
  error?: string
}

/** 撤销反馈结果。 */
export interface FeedbackWithdrawResult {
  ok: boolean
  error?: string
}

/** The API surface exposed to the renderer through the preload bridge. */
export interface LauncherApi {
  platform: string
  /** 当前启动器版本号。 */
  getVersion: () => Promise<string>
  /**
   * 本次进程启动时**实际使用**的硬件加速开关（不是设置里当前的值）。
   *
   * 硬件加速是进程级开关，只能在 app ready 之前决定；设置页用它和当前设置对比，
   * 判断「改完还没重启」并给出重启入口。
   */
  hardwareAccelerationBooted: () => Promise<boolean>
  /** 重启启动器（先停联机子进程，再以相同参数重新拉起）。 */
  relaunch: () => Promise<void>
  debug: {
    /** 读取主进程日志滚动缓冲。 */
    getLogs: () => Promise<DebugLogEntry[]>
    /** 订阅增量日志，返回退订函数。 */
    onLog: (cb: (entry: DebugLogEntry) => void) => () => void
    /** 打开 / 唤起独立日志窗口。 */
    openWindow: () => Promise<void>
    /** 关闭独立日志窗口。 */
    closeWindow: () => Promise<void>
    /** Debug 模式是否开启。 */
    isEnabled: () => Promise<boolean>
    /** 用调试密钥把当前诊断日志上传到服务端。 */
    submitLogs: (key: string) => Promise<DebugSubmitResult>
    /** 渲染层把一条日志转发给主进程（汇入调试日志缓冲，供上传）。 */
    reportLog: (level: DebugLogEntry['level'], message: string) => void
  }
  auth: {
    begin: () => Promise<DeviceCodeInfo>
    cancel: () => Promise<void>
    refresh: (account: MinecraftAccount) => Promise<MinecraftAccount>
    onStatus: (cb: (s: AuthStatus) => void) => () => void
  }
  accounts: {
    list: () => Promise<MinecraftAccount[]>
    selected: () => Promise<MinecraftAccount | null>
    /** 补全第三方账号缺失的站点名称（自动获取 meta.serverName），返回更新后的账号列表。 */
    refreshSiteNames: () => Promise<MinecraftAccount[]>
    /** 删除账号：返回删除后的账号列表与新的选中账号（避免再单独读一次导致竞态）。 */
    remove: (id: string) => Promise<{ accounts: MinecraftAccount[]; selected: MinecraftAccount | null }>
    select: (id: string) => Promise<MinecraftAccount | null>
    addOffline: (name: string) => Promise<MinecraftAccount>
    /** 主进程弹出来源文件选择器；PCL2 支持读取当前 Windows 用户注册表，`auto` 读取官方/Modrinth 默认位置。 */
    previewImport: (source: AccountImportSource, local?: boolean, auto?: boolean) => Promise<AccountImportPreview | null>
    commitImport: (sessionId: string, keys: string[]) => Promise<AccountImportResult>
    cancelImport: (sessionId: string) => Promise<void>
    /** 第三方登录：单角色直接返回账号；多角色返回待选角色列表。 */
    addYggdrasil: (server: string, email: string, password: string) => Promise<YggdrasilLoginOutcome>
    /** 提交多角色选择结果，批量创建账号（返回新建的账号列表）。 */
    addYggdrasilProfiles: (ids: string[]) => Promise<MinecraftAccount[]>
    /**
     * 取第三方（Yggdrasil）账号的皮肤贴图：走认证站会话服
     * （`{server}/sessionserver/session/minecraft/profile/{uuid}`），**不查正版 uapis 接口**。
     * 失败返回 undefined，调用方回退到站点头像接口。
     */
    yggdrasilSkin: (
      server: string,
      uuid: string
    ) => Promise<{ skinUrl: string; skinModel: 'classic' | 'slim'; capeUrl: string } | undefined>
  }
  versions: {
    /**
     * 版本清单。`force` 为真时**跳过缓存**、真正走一次网络 —— 「刷新」按钮用它，
     * 否则在缓存有效期内（5 分钟）点刷新只会拿到同一个缓存 Promise，看起来毫无反应。
     */
    list: (force?: boolean) => Promise<VersionManifest>
    get: (id: string) => Promise<VersionJson>
    createVanilla: (baseVersion: string, customName: string, dirId?: string) => Promise<void>
    /** 扫描外部 .minecraft 目录中的可导入版本（标注重名）。 */
    scanExternal: (mcDir: string) => Promise<ExternalVersion[]>
    /** 从外部 .minecraft 导入指定版本；重名按 onConflict 策略处理。 */
    importExternal: (
      mcDir: string,
      versionId: string,
      onConflict: ConflictPolicy
    ) => Promise<{ id: string; action: 'imported' | 'renamed' | 'skipped' }>
  }
  /** 从其他 Java 版启动器导入：官方启动器（.minecraft）与 Modrinth App。 */
  launcher: {
    /** 检测两个来源的默认位置；不存在时 available=false。 */
    sources: () => Promise<LauncherSources>
    /** 自动定位官方启动器并扫描可导入版本；返回来源目录与版本列表。 */
    scanOfficial: (dirId?: string) => Promise<{ path: string; versions: ExternalVersion[] }>
    /** 只读列出 Modrinth App 中的 Java 版实例。 */
    modrinthInstances: () => Promise<ModrinthInstance[]>
    /** 导入选中的 Modrinth 实例；内容复制到隔离实例目录，不修改来源。 */
    importModrinth: (ids: string[], dirId?: string) => Promise<ModrinthImportResult>
  }
  /** 只供主文档使用。插件页只能请求宿主明确登记的能力。 */
  plugins: {
    list(): Promise<InstalledPlugin[]>
    read(id: string): Promise<InstalledPlugin>
    installFile(path: string): Promise<InstalledPlugin>
    installMarket(id: string, version?: string): Promise<InstalledPlugin>
    remove(id: string, revision: string, keepData?: boolean): Promise<{ removed: string; keptData: boolean }>
    setEnabled(id: string, revision: string, enabled: boolean, grants: string[]): Promise<InstalledPlugin>
    storeGet(id: string, revision: string, key: string): Promise<unknown>
    storeSet(id: string, revision: string, key: string, value: unknown): Promise<null>
    storeRemove(id: string, revision: string, key: string): Promise<null>
    marketList(query?: string, page?: number): Promise<{ plugins: PluginMarketItem[]; total: number }>
    marketDetail(id: string): Promise<PluginMarketDetail>
    marketUpdates(): Promise<Array<{ id: string; current: string; latest: string }>>
    openFrame(id: string, revision: string, entry: string): Promise<{ ticket: string; url: string }>
    closeFrame(ticket: string): Promise<null>
    onChanged(callback: (payload: { kind: string; id: string }) => void): () => void
  }
  installed: {
    list: () => Promise<InstalledVersion[]>
    /** 列出「所有已添加版本目录」里的实例（每项附带所属目录 id，用于「版本名-目录别名」展示）。 */
    listAll: () => Promise<VersionDirInstance[]>
    /** 为某个实例的 servers.dat 追加一条「名称 + 地址」，返回更新后的服务器列表。 */
    addServer: (
      versionId: string,
      name: string,
      address: string
    ) => Promise<Array<{ name: string; address: string }>>
  }
  versionDirs: {
    /** 列出全部版本目录（首项恒为默认目录，isDefault=true）。 */
    list: () => Promise<VersionDir[]>
    /** 添加一个版本目录（可带别名）；返回最新列表。 */
    add: (input: { path: string; alias?: string }) => Promise<VersionDir[]>
    /** 修改某个版本目录的别名 / 路径；返回最新列表。 */
    update: (id: string, patch: { alias?: string; path?: string }) => Promise<VersionDir[]>
    /** 删除某个版本目录（默认目录不可删）；返回最新列表。 */
    remove: (id: string) => Promise<VersionDir[]>
    /** 切换当前版本目录（空串 = 默认目录）；返回生效后的目录 id。 */
    select: (id: string) => Promise<string>
  }
  loaders: {
    versions: (kind: LoaderKind, mcVersion: string) => Promise<string[]>
    install: (kind: LoaderKind, mcVersion: string, loaderVersion: string, customId?: string, dirId?: string) => Promise<string>
    /**
     * 就地装进已有实例（不新建实例）：实例 id / 目录 / 存档 / 资源包全部不变。
     * 四种加载器共用这一个入口（Forge 家族在实现里会额外跑安装器）。
     */
    installInPlace: (
      kind: LoaderKind | ForgeKind,
      mcVersion: string,
      loaderVersion: string,
      instanceId: string,
      dirId?: string
    ) => Promise<string>
  }
  forge: {
    versions: (kind: ForgeKind, mcVersion: string) => Promise<string[]>
    install: (
      kind: ForgeKind,
      mcVersion: string,
      version: string,
      customId?: string,
      /** 需先等待其下载完成的版本 id（通常是原版）：安装器 jar 并发下载，但安装器等它下完再运行。 */
      waitForVersion?: string,
      /** 目标版本目录 id；缺省用当前生效目录。 */
      dirId?: string
    ) => Promise<string>
    onLog: (cb: (line: string) => void) => () => void
  }
  resources: {
    list: (versionId: string, kind: ResourceKind) => Promise<ResourceFile[]>
    remove: (path: string) => Promise<void>
    open: (versionId: string, kind: ResourceKind) => Promise<string>
    /** 已安装光影 / 资源包的 Modrinth 元数据后台补齐推送（逐个送达所在实例） */
    onUpdated: (cb: (p: ResourceUpdated) => void) => () => void
    /**
     * 进入实例管理时异步检测该实例的模组 / 资源包 / 光影是否有更新。
     * 立即返回「已确认可更新」的清单；其余项在后台判定完后经 onUpdateChecked 逐个推送。
     * 联网关闭（本地模式 / 仅识别元数据）时直接返回空数组。
     */
    checkUpdates: (versionId: string) => Promise<ResourceUpdateInfo[]>
    /** 更新检测的增量推送：每判定完一项推送一次 */
    onUpdateChecked: (cb: (p: ResourceUpdateEvent) => void) => () => void
    /** 把某个资源更新到最新版：下载新版 → 删除旧文件（模组保留原有启用 / 禁用状态） */
    applyUpdate: (versionId: string, update: ResourceUpdateInfo, enabled: boolean) => Promise<string>
  }
  download: {
    install: (id: string, dirId?: string) => Promise<{ versionId: string; assetIndex: string }>
    /** 取消下载：传 taskId 只取消该任务，不传则取消全部。 */
    cancel: (taskId?: string) => Promise<boolean>
    /** 当前实际使用的下载器（原生 Rust 内核是否可用）。 */
    engine: () => Promise<DownloadEngineStatus>
    onProgress: (cb: (p: DownloadProgress) => void) => () => void
  }
  mods: {
    search: (
      query: string,
      type?: ModrinthType,
      category?: string,
      gameVersion?: string,
      loader?: string,
      offset?: number,
      /** 来源筛选：全部（两源合并）/ 仅 Modrinth / 仅 CurseForge。 */
      source?: SourceFilter
    ) => Promise<ModrinthSearchResult>
    versions: (
      slug: string,
      loaders: string[],
      gameVersions: string[],
      /** 项目来源；缺省按 Modrinth 处理。 */
      source?: ModSource,
      type?: ModrinthType
    ) => Promise<ModrinthVersion[]>
    /** 获取项目完整信息（含 Markdown 正文），用于「完整介绍」弹窗。 */
    project: (id: string, type?: ModrinthType) => Promise<ModrinthProjectDetail>
    install: (
      fileUrl: string,
      filename: string,
      versionId: string,
      type?: ModrinthType,
      /** 已知文件大小：可跳过下载前的 HEAD 探测（CurseForge 这类重定向 CDN 上能省约 1s/文件）。 */
      sizeHint?: number,
      /** 目标实例所属的版本目录 id；缺省用当前生效目录。 */
      dirId?: string
    ) => Promise<string>
    downloadTo: (fileUrl: string, destPath: string, sizeHint?: number) => Promise<string>
    installFabricApi: (mcVersion: string, versionId: string) => Promise<string>
    /** 安装「游戏内离线翻译模组」到实例 mods 目录（返回落地路径）。 */
    installOfflineTranslate: (versionId: string) => Promise<string>
  }
  java: {
    detect: () => Promise<JavaRuntime[]>
    check: (versionId: string) => Promise<JavaCheckResult>
    install: (major: number) => Promise<string>
    /** 手动选择 Java 可执行文件，返回识别出的版本信息；用户取消或无法识别时为 null / 抛错。 */
    pick: () => Promise<JavaRuntime | null>
    /** Android 已装运行时清单；非 Android 平台返回空列表。 */
    runtimes: () => Promise<{ runtimes: AndroidRuntimeEntry[] }>
    /** 删除下载来的 Android 运行时；内置 17 与正在使用的那套会被明确拒绝。 */
    removeRuntime: (major: number) => Promise<{ removed: number }>
  }
  manage: {
    mods: (versionId: string, dirId?: string) => Promise<ModEntry[]>
    /** 实例「校验」：只读本地，返回模组完整性指纹与加载器/版本配置状态。 */
    verify: (versionId: string, dirId?: string) => Promise<InstanceVerifyResult>
    /** 后台联网补齐已安装模组的名称/图标/slug（逐项 manage:mods-updated 推送）；本地模式或「仅识别资源元数据」时不发起。 */
    enrichMods: (versionId: string, dirId?: string) => Promise<boolean>
    /** 后台联网补齐已安装资源包/光影的名称/图标（逐项 resources:updated 推送）；同上受限。 */
    enrichResources: (versionId: string, kind: 'resourcepacks' | 'shaderpacks', dirId?: string) => Promise<boolean>
    onModsUpdated: (cb: (e: { versionId: string; mod: ModEntry }) => void) => () => void
    toggleMod: (path: string) => Promise<void>
    deleteMod: (path: string) => Promise<void>
    installLocalMod: (versionId: string, sourcePath: string) => Promise<string>
    installLocalResource: (
      versionId: string,
      kind: 'mods' | 'resourcepacks' | 'shaderpacks',
      sourcePath: string
    ) => Promise<string>
    deleteWorld: (versionId: string, worldName: string) => Promise<void>
    schematics: (versionId: string) => Promise<SchematicEntry[]>
    deleteFile: (path: string) => Promise<void>
    deleteVersion: (versionId: string, dirId?: string) => Promise<void>
    renameVersion: (versionId: string, newName: string) => Promise<void>
    openDir: (versionId: string, kind: VersionDirKind) => Promise<string>
  }
  launch: {
    start: (opts: LaunchOptions) => Promise<{ pid: number }>
    stop: () => Promise<boolean>
    onEvent: (cb: (e: LaunchEvent) => void) => () => void
  }
  settings: {
    get: () => Promise<LauncherSettings>
    set: (partial: Partial<LauncherSettings>) => Promise<LauncherSettings>
    /** 弹系统选图框选自定义壁纸；选中后复制进数据目录并写进设置（取消则原样返回） */
    pickWallpaper: () => Promise<LauncherSettings>
    /** 清除自定义壁纸（删文件 + 清设置） */
    clearWallpaper: () => Promise<LauncherSettings>
    /** 读取当前壁纸的 data URL；没设置 / 文件丢失时返回空串 */
    wallpaperData: () => Promise<string>
  }
  system: {
    memory: () => Promise<SystemMemoryInfo>
    /** 探测 CPU 核心数与内存总量，并给出「是否低配」判定（首次启动自动检测用）。 */
    hardware: () => Promise<SystemHardwareInfo>
  }
  homepage: {
    /** 列出本地已安装的主页脚本。 */
    list: () => Promise<HomepageEntry[]>
    /** 读取脚本正文与静态检测结果。 */
    read: (id: string) => Promise<HomepageSource>
    /** 打开文件选择器导入本地脚本；用户取消时返回 null。 */
    importFile: () => Promise<HomepageEntry | null>
    /** 从主页市场下载并安装脚本。sizeHint 为已知文件大小时可跳过 HEAD 探测。 */
    download: (url: string, filename: string, sizeHint?: number) => Promise<HomepageEntry>
    /** 删除已安装脚本。 */
    remove: (id: string) => Promise<void>
    /** 联网核对编号 + SHA256；无编号或服务端不可达时回落本地流程。 */
    verify: (id: string) => Promise<HomepageVerifyResult>
    /**
     * 运行期占用主页文件：核对哈希后一直持有只读句柄，直到 release 或进程退出。
     * Windows 上句柄活着期间该文件无法被写入 / 改名 / 删除。
     */
    hold: (id: string, sha256: string) => Promise<void>
    /** 释放被占用的主页文件（切换主页、卸载、导入新版之前都会调用）。 */
    release: () => Promise<void>
    /** 记录用户对当前脚本内容的确认（network=true 表示同时授权联网）。 */
    confirm: (id: string, network: boolean, expectedSha?: string) => Promise<HomepageEntry>
    /** 设置当前启用的主页脚本，空串表示回到内置界面。 */
    setActive: (id: string) => Promise<void>
    /**
     * 运行时检测到危险代码（删除 / 修改文件、格式化、伪装代码）时调用：
     * 永久封锁该脚本并立即停用（回到内置界面），由渲染层弹出全屏提示。
     */
    block: (id: string, reason: string) => Promise<void>
    /** 打开主页脚本目录。 */
    openDir: () => Promise<string>
    /**
     * 查询主页安全检测当前是否由原生（Rust）内核承担。
     * 未使用（未编译该平台产物 / 旧版原生库 / 加载失败）时界面给出顶部非侵入式提示。
     */
    securityEngine: () => Promise<{ native: boolean }>
    /** 拉取主页市场列表。 */
    market: () => Promise<MarketScript[]>
    /**
     * 检查已安装的「联网校验」主页是否有更新：逐个用编号查服务端，
     * 比对服务端最新 SHA256 与本地哈希，不一致即视为有更新。
     */
    checkUpdates: () => Promise<HomepageUpdate[]>
    /** 从服务端下载并覆盖安装某个可更新脚本，返回更新后的本地条目。 */
    update: (update: HomepageUpdate) => Promise<HomepageEntry>
    /** 自助投稿。 */
    submit: (payload: HomepageSubmitPayload) => Promise<HomepageSubmitResult>
    /** 投稿前给开发者邮箱发送验证码。 */
    sendEmailCode: (email: string) => Promise<HomepageEmailCodeResult>
    /** 把服务端回传的已编号脚本落到本地（投稿后可直接启用）。 */
    installNumbered: (input: {
      filename: string
      contentBase64: string
      replaceId?: string
    }) => Promise<HomepageEntry>
    /** 把脚本日志写入主进程调试日志缓冲区（仅在 Debug 模式可见）。 */
    log: (level: DebugLogEntry['level'], message: string) => void
    /**
     * 订阅「沙箱主页尝试自我导航（跳转）到外部地址」事件：主进程已在导航发生前拦截，
     * 渲染层据此弹出全屏封锁遮罩（F-05 导航外泄）。
     */
    onNavBlocked: (cb: (url: string) => void) => () => void
  }
  devMode: {
    /** 读取开发模式当前状态（含授权是否有效、是否开启、档位）。 */
    status: () => Promise<DevModeStatus>
    /** 向指定邮箱发送开发模式验证码（邮箱须在后台白名单内）。 */
    sendCode: (email: string) => Promise<DevModeCodeResult>
    /** 校验验证码；通过后获得 1 天授权。 */
    verify: (email: string, code: string) => Promise<DevModeVerifyResult>
    /** 在授权有效期内开关开发模式。 */
    setEnabled: (enabled: boolean) => Promise<DevModeStatus>
    /** 在授权有效期内解除授权（立即关闭并作废令牌）。 */
    revoke: () => Promise<DevModeStatus>
    /** 设置主页安全防护档位。 */
    setSecurityMode: (mode: 'full' | 'warn' | 'off') => Promise<DevModeStatus>
    /** 打开独立「开发者工具（F12）」窗口（仅在开发模式开启时生效）。 */
    openTools: () => Promise<void>
    /** 关闭独立开发者工具窗口。 */
    closeTools: () => Promise<void>
    /**
     * 打开主窗口的原生 Chromium DevTools（元素 / 控制台 / 网络 / 源代码），
     * 以独立窗口（detach）形式展示，避免挤占主界面；仅在开发模式开启时生效。
     * 返回是否成功打开。
     */
    openDevTools: () => Promise<boolean>
    /** 关闭主窗口的原生 Chromium DevTools。 */
    closeDevTools: () => Promise<void>
    /** 订阅开发模式状态变化（到期自动关闭等），返回退订函数。 */
    onChanged: (cb: (s: DevModeStatus) => void) => () => void
  }
  feedback: {
    /** 发送反馈邮箱验证码（限流由服务端判定）。 */
    sendCode: (email: string) => Promise<FeedbackCodeResult>
    /** 提交反馈（标题 / 描述 / 邮箱验证码 / 附件，附件每个 ≤ 3MB）。 */
    submit: (payload: FeedbackSubmitPayload) => Promise<FeedbackSubmitResult>
    /** 查询某邮箱名下的全部反馈；已有免登录会话时凭令牌查询，否则用邮箱 + 验证码。 */
    list: (email: string, code: string) => Promise<FeedbackListResult>
    /** 读取单条反馈的完整对话（每个反馈独立界面）。 */
    detail: (id: string, email: string, code: string) => Promise<FeedbackDetailResult>
    /** 在反馈里追加一条消息（对话式，不限条数；可带附件）。 */
    message: (payload: FeedbackMessagePayload) => Promise<FeedbackMessageResult>
    /** 打开某条反馈的附件（由主进程带上令牌下载，渲染层拿不到令牌）。 */
    openFile: (id: string, name: string) => Promise<{ ok: boolean; error?: string }>
    /** 撤销自己的反馈（仅未回复可撤销）。 */
    withdraw: (email: string, code: string, id: string) => Promise<FeedbackWithdrawResult>
    /**
     * 用邮箱验证码换发免登录令牌（本次会话 / 1 天 / 7 天 / 30 天 / 永久）。
     * 成功后令牌由主进程保存：长期档加密落盘，「本次会话」只留在内存。
     */
    login: (email: string, code: string, ttl: FeedbackLoginTtl) => Promise<FeedbackLoginResult>
    /** 查询本机免登录状态；无有效会话时返回 null。 */
    session: () => Promise<FeedbackSessionStatus | null>
    /** 退出免登录（删除本机会话，下次需重新用验证码登录）。 */
    logout: () => Promise<void>
  }
  /** 服务端上传限制（反馈附件 / 主页脚本），启动器启动时拉取用于客户端预校验。 */
  limits: {
    get: () => Promise<ServerLimits>
  }
  modpack: {
    probe: (filePath: string) => Promise<ModpackProbe>
    download: (url: string, filename: string) => Promise<string>
    import: (filePath: string, customName?: string, dirId?: string, origin?: ModpackOrigin) => Promise<{ versionId: string; name: string }>
    importFromUrl: (url: string, filename: string, customName?: string, dirId?: string, origin?: ModpackOrigin) => Promise<{ versionId: string; name: string }>
    /** 只读实例标记里的整合包来源；没有来源（本地导入 / 旧版实例）返回 null。 */
    source: (versionId: string, dirId?: string) => Promise<ModpackOrigin | null>
    exportInventory: (versionId: string) => Promise<ModpackExportInventory>
    export: (versionId: string, options: ModpackExportOptions) => Promise<string>
    onProgress: (cb: (p: DownloadProgress) => void) => () => void
  }
  about: {
    list: () => Promise<AboutGroup[]>
    agreement: () => Promise<AgreementContent>
    /**
     * 联网核对协议版本：返回内容指纹与是否需要（重新）同意，以及协议正文。
     * 离线 / 不可达时 content 为 null，needsConsent 仅在「从未同意过」时为 true。
     */
    agreementStatus: () => Promise<AgreementStatus>
    /** 拉取服务端公告列表（本地模式返回空数组）。 */
    announcements: () => Promise<Announcement[]>
  }
  update: {
    check: () => Promise<UpdateCheckResult>
    download: (info: UpdateInfo) => Promise<string>
    downloadAndRun: (info: UpdateInfo) => Promise<string>
    onProgress: (cb: (p: DownloadProgress) => void) => () => void
  }
  /* ---------------------------------------------------------------- */
  /* AI 助手                                                           */
  /* ---------------------------------------------------------------- */
  ai: {
    /**
     * 一轮对话：把用户输入交给模型；模型若要求调用启动器工具，
     * 主进程按权限表决定「直接执行 / 弹确认 / 拒绝」，执行结果回灌后继续对话。
     *
     * `context` 是渲染层附带的现场信息（当前页面、选中实例、最近日志等），
     * 会拼进 system prompt，让回答更贴合「现在在干什么」。
     */
    chat: (text: string, context?: string) => Promise<AiChatResult>
    /** 取消当前进行中的对话（网络请求 + 等待确认）。 */
    cancel: () => Promise<void>
    /** 用户对一次工具调用的裁决（确认框「允许 / 拒绝」）。 */
    decideTool: (id: string, approved: boolean) => Promise<void>
    /** 订阅「需要用户确认的工具调用」事件（主窗口弹框）。 */
    onToolRequest: (cb: (req: AiToolRequest) => void) => () => void
    /** 报错自动分析：把错误文本 + 环境信息交给模型，返回可直接展示的处置建议。 */
    analyzeError: (text: string) => Promise<AiErrorAnalysis>
    /** 连通性测试：用一条极短的 prompt 真发一次请求。 */
    test: () => Promise<{ ok: boolean; message: string }>
    /** 保存 API 密钥（先测通再落盘，加密存储）。 */
    setKey: (key: string) => Promise<{ ok: boolean; message: string }>
    /** 删除已保存的 API 密钥。 */
    clearKey: () => Promise<{ ok: boolean; message: string }>
    /** 列出全部可被模型调用的启动器工具（设置页权限表用）。 */
    tools: () => Promise<AiToolSpec[]>
    /** 清空本轮对话历史（悬浮球「新对话」）。 */
    reset: () => Promise<void>
    /**
     * 语音转文字：把一段录音（webm/ogg）交给 OpenAI 兼容的转写接口。
     * 未配置 / 格式不支持时返回 `ok:false`，由界面回落到「仅文字」。
     */
    transcribe: (audio: Uint8Array, mime: string) => Promise<{ ok: boolean; text: string; error?: string }>
    /** 悬浮球控制（主进程持有窗口，设置页与托盘都能触发）。 */
    ball: {
      /** 按当前设置显示 / 隐藏（幂等）。 */
      sync: () => Promise<void>
      /** 手动展开 / 收起聊天面板。 */
      expand: (open: boolean) => Promise<void>
      /**
       * 悬浮球拖动时上报新位置（逻辑像素），主进程负责夹进屏幕并持久化。
       *
       * 返回**实际应用**的位置（贴边时会与请求值不同），渲染层用它校正位置缓存。
       * 窗口不存在时返回 null。
       */
      move: (x: number, y: number, persist: boolean) => Promise<{ x: number; y: number } | null>
      /** 读取当前窗口位置（拖动开始时算增量用）。 */
      position: () => Promise<{ x: number; y: number }>
    }
    /** 订阅 AI 浮层状态（游戏内 HUD 用）。 */
    onHudState: (cb: (s: AiHudState) => void) => () => void
    /**
     * 订阅悬浮球展开 / 收起的**结果**。
     *
     * 窗口尺寸由主进程调整，渲染层据此切换「圆球 ↔ 面板」两种形态；没有这个通知，
     * 主进程把窗口放大后，里面画着的还会是收起态的圆球（两者尺寸对不上）。
     */
    onBallExpanded: (cb: (open: boolean) => void) => () => void
    /** 主动拉一次浮层快照（窗口刚建好时订阅可能晚于主进程那次推送）。 */
    hudState: () => Promise<AiHudState>
    /**
     * 订阅「AI 请求启动某个实例」。
     *
     * 主进程的工具 `launcher_launch_version` 不在主进程里启动游戏，而是发这条事件，
     * 由主界面按「用户点启动」的完整链路（Java 检查、账号刷新、进度、失败报告）执行。
     */
    onLaunchRequest: (cb: (versionId: string) => void) => () => void
    /**
     * 订阅「语音热键被按下」。
     *
     * 游戏内 HUD 是鼠标穿透窗口，拿不到点击，所以语音入口只能是热键：
     * 主进程注册全局快捷键，按下时把它转给当下**能录音的那个窗口**
     * （优先游戏内浮层，其次悬浮球）。
     */
    onVoiceToggle: (cb: () => void) => () => void
    /**
     * 浮层交互：把「进游戏了 / 退出了」告诉主进程，由它决定浮层显隐；
     * 同时把当前对话状态（思考中 / 播报中）同步过去。
     */
    setHudActive: (active: boolean) => Promise<void>
    setHudStatus: (status: AiHudState['status']) => Promise<void>
  }
  translate: {
    /**
     * 经在线翻译接口批量翻译文本，返回 [原文, 译文] 对。
     * 未翻出来的条目译文为空串（区别于「无需翻译」时返回原文），便于上层决定是否重试。
     */
    texts: (texts: string[], target: string) => Promise<Array<[string, string]>>
    /**
     * 保存 API KEY：先真实请求一次做连通性测试，通过才加密落盘。
     * 返回可直接展示给用户的结论（成功 / KEY 无效 / 限流 / 无法连接 / 系统不支持安全存储）。
     */
    setKey: (key: string) => Promise<{ ok: boolean; message: string }>
    /** 删除已保存的 API KEY，回到访客额度。 */
    clearKey: () => Promise<{ ok: boolean; message: string }>
  }
  minecraft: {
    /**
     * 查询正版 / 第三方玩家信息（uapis.cn）：名字 → UUID 与皮肤地址。
     * 用于头像本地合成（含帽子外层）与 3D 模型；玩家不存在 / 网络异常时抛出异常。
     */
    userinfo: (name: string) => Promise<{ username: string; uuid: string; skinUrl: string; capeUrl: string }>
    /**
     * 查询服务器状态（uapis.cn）：地址（可含端口）→ 在线状态 / 在线人数 / MOTD / 图标。
     * 用于实例页服务器条目展示名称与 MOTD（彩色）及在线人数；地址无效 / 网络异常时抛出异常。
     */
    serverStatus: (address: string) => Promise<MinecraftServerStatus>
  }
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<void>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
    /** 切换全屏（Win10 桌面模式进入时全屏、退出时还原），返回切换后的状态。 */
    setFullscreen: (on: boolean) => Promise<boolean>
    /** 置顶窗口（通用能力；桌面模式已改为普通全屏，不再调用）。 */
    setAlwaysOnTop: (on: boolean) => Promise<boolean>
    /**
     * 桌面模式外壳：普通全屏（不置顶、不隐藏系统任务栏）；关闭时还原。
     */
    setDesktopMode: (on: boolean) => Promise<boolean>
    /**
     * 安全拦截期间强制系统全屏（连 Windows 任务栏一起盖住）。
     *
     * on=true 时记住当前窗口状态再全屏；on=false 时精确还原（本来是全屏 / 最大化都不会被破坏）。
     * 从未强制过就调用 on=false 时不做任何事，避免误改窗口状态。
     */
    securityFullscreen: (on: boolean) => Promise<boolean>
  }
  /** 显示器信息（用于「游戏窗口尺寸」的自定义与预览）。 */
  display: {
    /**
     * 主显示器尺寸，均为逻辑像素（DIP）。
     * width/height 为整屏；workWidth/workHeight 为工作区（已排除任务栏，
     * 任务栏设为自动隐藏时二者相等）。
     */
    primary: () => Promise<{
      width: number
      height: number
      workWidth: number
      workHeight: number
      scaleFactor: number
    }>
  }
  /**
   * 启动器自实现的资源管理器：只做「浏览 + 打开」，
   * 用于替代打开系统资源管理器（桌面模式下不再捕获 explorer 窗口）。
   */
  files: {
    /** 左栏快捷入口：驱动器（Windows 盘符）+ 常用位置（游戏目录 / 下载 / 主页目录…） */
    places: () => Promise<FilePlace[]>
    /** 列出一个目录；失败时抛出带中文说明的错误 */
    list: (path: string) => Promise<FileEntry[]>
    /** 用系统默认程序打开文件 / 目录（返回空串表示成功） */
    open: (path: string) => Promise<string>
    /** 在**系统**资源管理器中定位该项（应急出口） */
    reveal: (path: string) => Promise<void>
    /** 改名（只换同一目录下的名字，不移动）；同级重名会被拒绝。返回新路径 */
    rename: (path: string, name: string) => Promise<string>
    /** 在目录下新建空文件；已存在同名文件会被拒绝。返回新路径 */
    createFile: (dir: string, name: string) => Promise<string>
    /** 删除文件或目录（目录连同内容一起删） */
    remove: (path: string) => Promise<void>
    /** 读取文本文件给内置编辑器用；二进制 / 过大文件会拒绝 */
    readText: (path: string) => Promise<FileTextContent>
    /** 保存内置编辑器里的文本（覆盖原文件） */
    writeText: (path: string, content: string) => Promise<void>
  }
  shell: {
    openExternal: (url: string) => Promise<void>
    openPath: (path: string) => Promise<string>
    chooseDirectory: () => Promise<string | null>
    pickFile: (filters?: Array<{ name: string; extensions: string[] }>) => Promise<string | null>
    pickFiles: (filters?: Array<{ name: string; extensions: string[] }>) => Promise<string[]>
    saveFile: (defaultName: string) => Promise<string | null>
    getPathForFile: (file: File) => string
  }
  /** 联机板块（界面与后端移植自 MCTier）。 */
  mp: MpApi
  /** 网易云音乐歌词浮层（实验性，HUD 窗口用）。 */
  music: NeteaseLyricsApi
  /** 游戏内浮层窗口自身的交互开关（只对 HUD 窗口有意义）。 */
  hud: HudWindowApi
}

/**
 * HUD 浮层窗口的交互控制。
 *
 * 浮层默认是**鼠标穿透**的（游戏里点击不会被它吃掉）。但歌词卡上有「上一句 / 下一句」
 * 校准按钮，需要能点 —— 渲染层在鼠标移到按钮上时请求临时取消穿透，移开再恢复。
 */
export interface HudWindowApi {
  /**
   * 请求切换「是否接收鼠标事件」。
   *
   * `true` = 取消穿透（可点按钮）；`false` = 恢复穿透（不挡游戏）。
   * 只在状态真的变化时调用，避免高频 IPC。
   */
  setInteractive: (interactive: boolean) => void
}

/* ------------------------------------------------------------------ */
/* 联机板块（MCTier 移植）                                              */
/* ------------------------------------------------------------------ */

/** 组网二进制自检结果。 */
export interface MpBinaryStatus {
  /** 二进制名 → 是否存在。 */
  present: Record<string, boolean>
  missing: string[]
  corrupted: string[]
  /** 资源目录（提示用户放文件的位置）。 */
  dir: string
  /** core + 驱动是否就绪。 */
  ready: boolean
  reason: string
}

export type MpAppState = 'idle' | 'connecting' | 'in-lobby'

/** 大厅信息。 */
export interface MpLobby {
  name: string
  password: string
  serverNode: string
  signalingServer: string
  virtualIp: string
  useDomain: boolean
  isHost: boolean
  createdAt: string
}

/** 大厅成员。 */
export interface MpPlayer {
  id: string
  name: string
  virtualIp?: string
  virtualDomain?: string
  useDomain?: boolean
  joinedAt: string
  isSelf: boolean
}

/** 一条大厅聊天消息（消息收发统一走这个结构）。 */
export interface MpChatMessage {
  id: string
  playerId: string
  playerName: string
  content: string
  timestamp: number
  /** 是否自己发出的（界面据此左右对齐）。 */
  isSelf: boolean
}

/**
 * HUD 浮层上的一行成员状态。
 */
export interface MpHudPlayer {
  id: string
  name: string
  isSelf: boolean
  virtualIp?: string
}

/** 推送给 HUD 浮层的完整快照。 */
export interface MpHudState {
  enabled: boolean
  opacity: number
  players: MpHudPlayer[]
}

/** 一条弹幕。由聊天消息 + 弹幕设置推导，推给弹幕窗口渲染。 */
export interface MpDanmaku {
  id: string
  text: string
  fontSize: number
  speed: number
  opacity: number
  tracks: number
}

/** 创建 / 加入大厅的入参。 */
export interface MpJoinParams {
  name: string
  password: string
  playerName: string
  playerId: string
  serverNode: string
  signalingServer: string
  useDomain?: boolean
}

/**
 * 局域网桥探测到的一个 Minecraft 世界（房主虚拟 IP + 端口 + 展示信息）。
 * 用于「世界列表」展示，并可手动复制地址直连。
 */
export interface MpWorld {
  ip: string
  port: number
  motd: string
  version: string
  players: { online: number; max: number }
  latencyMs: number
  /** 可连接的本地代理地址（`127.0.0.1:<代理口>`）；虚拟 IP 直连不可达。 */
  connectHost?: string
  connectPort?: number
}

export interface MpApi {
  binariesStatus: () => Promise<MpBinaryStatus>
  openResourceDir: () => Promise<string>
  /** 当前是否以管理员 / root 运行（创建虚拟网卡必需）。 */
  isElevated: () => Promise<boolean>
  createLobby: (params: MpJoinParams) => Promise<MpLobby>
  joinLobby: (params: MpJoinParams) => Promise<MpLobby>
  leaveLobby: () => Promise<void>
  forceStop: () => Promise<void>
  getAppState: () => Promise<MpAppState>
  getLobby: () => Promise<MpLobby | null>
  getPlayers: () => Promise<MpPlayer[]>
  parseVirtualIp: (text: string) => Promise<string | null>
  openExternal: (url: string) => Promise<void>
  /** 局域网桥：扫描并（自动）把大厅内的 MC 世界注入本机局域网列表。 */
  scanWorlds: () => Promise<MpWorld[]>
  getWorlds: () => Promise<MpWorld[]>
  getWorldPort: () => Promise<number>
  setWorldPort: (port: number) => Promise<MpWorld[]>
  getAutoLan: () => Promise<boolean>
  setAutoLan: (enabled: boolean) => Promise<void>
  getLanBroadcastCount: () => Promise<number>
  // ---- 消息收发 ----
  /** 发送一条聊天消息到大厅（广播给所有成员）。 */
  sendChat: (content: string) => Promise<void>
  /** 当前会话的聊天记录（最近 N 条）。 */
  getMessages: () => Promise<MpChatMessage[]>
  /** 收到新消息（含自己发出的回显）。 */
  onChat: (cb: (msg: MpChatMessage) => void) => () => void
  // ---- 浮层窗口 ----
  /** 打开 / 关闭 HUD 浮层（游戏内成员状态，透明穿透）。 */
  openHudWindow: () => Promise<void>
  closeHudWindow: () => Promise<void>
  onHudState: (cb: (state: MpHudState) => void) => () => void
  /** 打开 / 关闭弹幕窗口（透明穿透，滚动显示聊天消息）。 */
  openDanmakuWindow: () => Promise<void>
  closeDanmakuWindow: () => Promise<void>
  /** 设置变更后重新同步浮层窗口（按当前 HUD / 弹幕开关增删窗口并补推状态）。 */
  syncOverlays: () => Promise<void>
  /** 弹幕窗口接收新弹幕（仅弹幕窗口自身用）。 */
  onDanmaku: (cb: (d: MpDanmaku) => void) => () => void
  /** 弹幕窗口启动时拉取一次当前配置。 */
  danmakuConfig: () => Promise<{ enabled: boolean; fontSize: number; speed: number; opacity: number; tracks: number }>
  /** 大厅悬浮窗（类似 MCTier 的迷你窗）：创建 / 关闭 / 快照 / 尺寸。 */
  openMiniWindow: () => Promise<void>
  closeMiniWindow: () => Promise<void>
  miniState: () => Promise<MpMiniState>
  miniResize: (width: number, height: number) => Promise<void>
  onMiniState: (cb: (state: MpMiniState) => void) => () => void
  /**
   * 大厅状态变化广播（主界面 / 悬浮窗都可能发起操作，需双向同步）。
   *
   * 回调不携带数据：收到后由调用方重新 `getLobby() / getPlayers()` 拉取，
   * 这样只有一个事实来源（主进程），不会因广播的旧快照产生状态错乱。
   */
  onLobbyChanged: (cb: () => void) => () => void
  /** 当前窗口是否为主界面（悬浮窗据此决定退出大厅后是否自行关闭）。 */
  hasMainWindow: () => Promise<boolean>
}

/** 悬浮窗所需的大厅快照。 */
export interface MpMiniState {
  lobby: MpLobby | null
  players: MpPlayer[]
  appState: MpAppState
}
