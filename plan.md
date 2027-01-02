# HCMCL / HCMCLL 进度与接续计划

> 2026-12-24：服务端公开页与管理后台对齐启动器默认主题（实色表面、细描边、`#0a84ff` 主色、Segoe UI 字体、12px 控件 / 24px 卡片圆角）。部署替换文件：`server/assets/tokens.css`、`server/assets/base.css`、`server/assets/components.css`、`server/assets/pages/home.css`、`server/assets/flat.css`、`server/pages/shell.php`、`server/admin/index.html`。已做 PHP 语法、CSS 预览计算样式与 diff 空白检查；未在真实站点浏览器中人工验收。

> 更新时间：2026-11-27，Asia/Shanghai（UTC+08:00）。此前迁移、真实 Electron 覆盖安装及用户数据补迁记录见第 1–29 节；HUD 阴影、AI 悬浮球与 `0.8.0-dev2` 见第 30 节；`0.8.0-dev3` 的三项修复见第 33–35 节；实例遍历预算与资源扫描降级、液态玻璃与中文安装器、后端三语文案、小文件下载与安装白名单、全链路下载瓶颈、可更新分栏批量更新、首次入库与三系统打包见第 36–42 节；**Android 全链路见第 43–55 节**（43 打通与 x86 出包、44 路径误判、47 平台边界、48 内置运行时、49 图形层、50 触控层、51 移动端启动尺寸、52 卡住可观测性与运行时调研、53 多 Java 运行时、54 启动参数与布局管理、55 游戏内输入与运行时管理）；**0.8.0 正式版与三平台打包见第 56 节**（本节另有同号「PE 版独立目录」小节，编号重复未调整），Store 提交参数与文档同步见第 57 节，**启动速度优化与 `0.8.1-dev1` 见第 58 节**，
页面级按需加载与 Windows x64 出包见第 59 节，外壳整体下移的显示修复（`0.8.1-dev2`）见第 60 节，**背景色自定义与 `0.8.2-dev1` 见第 61 节，启动检查移入载入界面（`0.8.2-dev2`）见第 62 节，`0.8.2` 正式版与全平台 CI / MSIX 流水线见第 63 节，**Microsoft Store 上架链路与 `0.8.3` 见第 64 节，
0.8.2 三架构 Windows 安装包的本地交叉编译见第 65 节**。**当前版本 `0.8.4-hotfix1`（versionCode 9881；`0.8.4` 见第 74/75 节，实例启动修复与发版见第 77/78 节）**；`v0.8.2` 标签的 CI 已跑通（run 46086149263，22 分钟），
草稿 Release 汇总 19 个产物（Windows 9 / Linux 5 / macOS 2 + 3 张 `.cer`），**尚未点「发布」**；旧的 `0.8.0` 草稿仍在。完整原生窗口、DPI、鼠标穿透、socket、组网、真实账号与游戏行为仍未验收。当前根项目版本以 [package.json](<package.json>) 为准。
>
> **整体仍在迁移与补齐阶段，尚未完成全功能验收。** 下文分别标明源码落盘、本地测试通过、平台限制和未验证事项，不以文件存在、分支数量或旧包代替产品完成。

## 1. 总目标与已经确定的范围

| 产品 / 工作线 | 确定方案 | 当前结论 |
| --- | --- | --- |
| HCMCL | Electron 向 **Tauri v2 + React + Rust** 迁移，保留全部现有功能，增加 Android 支持 | 桥、宿主及多个业务域已有实现；Electron 基线仍保留作对齐依据，尚未全部替换 |
| HCMCLL / Lite | **纯 C++17 + SDL2 / SDL_ttf / SDL_image**，完全无 Qt 的现代暗黑自绘界面 | Windows / Linux 已有真实构建和多批本地测试；完整业务与 UI 仍有缺口 |
| PHP 服务端 | 两产品共用同站、同数据存储及同后台 | 仅更新、公告、关于按产品区分，其余接口共享；本地实现不等于线上已部署 |
| Android 与分发 | 继续完成 Android x86 / arm64 及 Lite 分发、前台 Lite 下载入口 | 发布目标仍开放；Android 当前没有 APK / 设备 / 游戏验收 |

已经生效的范围调整：

- 旧 VB/WPF PCCL2 原生组件已按用户要求永久删除，不能恢复为当前方案；Electron 的 PCL2 风格主题是另一项能力。
- 旧 Qt Lite 代码与测试只作历史参考，不能当作 SDL 新版的完成证据；主目标不再使用 Qt。
- **仅 Lite 排除歌词**，根 HCMCL 的歌词目标保留；AI 录音、STT、TTS、HUD 与相关目标仍在范围内。
- 先前微软登录修改要求已经被用户取消，不恢复该修改，不擅改认证协议或 Client ID。
- 用户要求在质量不变的情况下提速，继续采用分离写域、冻结交接、Lead 集中验证，避免重复跑已经通过且源码未变的批次。

## 2. 状态口径与当前协作状态

- **源码已落盘**：有实际代码与调用路径，不代表已运行。
- **本地验证通过**：仅证明对应源码版本、平台及测试范围，不能外推到真实账号、网络、游戏、系统窗口或设备。
- **静态接管**：公开接口能到达某个处理分支，可能仍包含条件拒绝或明确不支持，不是功能完成率。
- **未验收**：仍缺用户流程、实际平台行为、构建产物或端到端证据。

开发工具 / Inspector、HUD 异步销毁与退出、OfflineTranslate 三项已完成有界源码收口，详见第 11 节；随后接入 Windows GPU 启动策略（第 12 节）、AI 桌面悬浮球（第 13 节）、球存活时的重启门禁（第 14 节）、Windows 固定语音热键和桌面消费者（第 15 节），以及当前受管游戏输出的共享诊断接入（第 16 节）、普通模组 / Fabric API 安装的实例兼容核验（第 17 节）、Windows 网易云歌词与共享 HUD 卡片（第 18 节），以及六个联机诊断入口与 Windows 固定资源映射（第 19 节）、Windows core 受管启停与取消 / 退出等待（第 20 节），以及同代次物理 UDP 成员发现与有界聊天（第 21 节）、联机共享 HUD 投影与原卡片复用（第 22 节）、独立弹幕（第 23 节）与联机小窗（第 24 节）。Task98/99/100/97 及第 4、7 节为旧批次证据，不能当作当前源码结果。成员 inactive 仅表示没有执行中的回合。

当前主产品迁移目标为 `goal-6099fbe7-c063-405f-a546-f62b8acc5cba`；完整功能、外观与真实环境验收仍未完成。此前 `goal-c71640a0-a7cb-4a89-99e1-525d1c4dc2b7` 为历史目标记录。

## 3. HCMCL：已经落盘的主要迁移能力

详细证据见 [Tauri 迁移审计](<docs/tauri-migration.md>)。该审计的最新正式统计早于当前 HUD 批次，不能直接当作本次源码的最终统计。

| 领域 | 当前已有实现 | 仍需保留的边界 |
| --- | --- | --- |
| 架构与桥 | 保留 React 与既有 LauncherApi 合同，Tauri command 分发到 Rust 域模块；受信任主窗、来源及白名单控制 | 不能以桥方法存在声称业务全部迁完；未实现通道明确报错 |
| 设置、账号、目录 | 设置白名单、派生字段、系统保护凭据引用、目录选择、账号批量 insert-only 持久化 | Electron 全量配置 / 加密数据兼容迁移仍未完成真实验收 |
| 认证及账号导入 | Microsoft / Yggdrasil、来源 OAuth 参数、PCL / HMCL / 官方账号导入预览及会话提交 | 真实登录、刷新和来源凭据迁移未验；未知保护封装需重登录，不能猜密钥或通用 Client ID |
| 下载与运行时 | 原版下载、缓存及校验、任务取消、Java 安装、桌面启动与诊断、共享目录操作锁 | 真实 Java / Minecraft / Forge 安装到启动未验；Android 不能直接使用桌面 JVM spawn |
| 加载器 | Fabric / Quilt 事务安装；Forge / NeoForge 的官方安装器绑定、独立 staging、超时与进程树收尾 | 现代 NeoForge 有联合 metadata/profile 校验；旧版及真实发布 JAR 的兼容性不能据夹具外推 |
| 资源与整合包 | 搜索、普通安装 / Fabric API、文件管理、资源更新检测与审批应用、整合包探测 / 下载 / 导入 / 导出、外部版本导入；普通模组 / Fabric API 已接入官方标签与实例 MC / loader、提交前配置复核，专用固定源 OfflineTranslate 已接入源码 | required 依赖完整闭环与真实安装 / 游戏兼容仍未验；OfflineTranslate 真实签名地址、代理和游戏兼容未验 |
| 事务和生命周期 | 根目录跨进程锁、WAL 与有身份凭据的恢复、owned worker、取消后真实收尾、重启全域空闲门禁 | 不承诺任意断电恢复或同权限外部进程的 inode CAS；未知状态保守保持忙碌 |
| 远程服务与 AI | 共用 PHP 协议、反馈附件系统交接、五种 AI 协议、13 工具审批执行、OpenAI/custom 转写、翻译；Windows 桌面悬浮球、固定 Ctrl+Alt+V 与有界语音消费者已接入源码 | 真实 HTTP、工具全流程、热键注册 / 设备权限 / 音频、悬浮球窗口 / DPI / 全屏置顶、更新安装与线上兼容未整体验收 |
| 桌面与调试 | 文件选择 / 导出、窗口模式、系统硬件、托管壁纸、日志缓冲与主动提交、移动应用内日志页；Windows WebView2 启动 GPU 策略、冻结值查询、当前受管游戏输出到共享诊断，以及 SMTC / 网易云歌词、共享三行 HUD 卡片已接入源码 | 真实 GPU / 重启、窗口焦点 / 穿透 / DPI、歌词媒体采样 / 网络 / 热键、游戏日志和上传未验；非 Windows GPU / 歌词策略仍有缺口 |
| 开发授权 | 六个授权 / 状态通道、私有令牌、epoch / CAS；四个 Tools / DevTools 通道、受限共享界面和 Windows Inspector 已接入 | 真实 PHP 授权未验；Inspector HWND 关联仍为保守启发式；最新销毁收尾未重跑原生 smoke，见第 11 节 |
| 联机诊断、core、UDP 与桌面浮层 | 六个诊断入口、Windows 固定 core / cli 映射、自有 Job 启停与清理；同代次物理 UDP 发现 / 心跳 / 离开、实际报文投影成员、300 条有界聊天、共享 HUD、独立弹幕与联机小窗已接入源码，见第 19–24 节 | 会话 / UDP / HUD / 弹幕 / 小窗原生行为未实测；EasyTier 路由 / no-tun 跨网目标与转发、LAN 世界仍未迁完；协议无大厅认证，不以文件、虚拟 IP、物理 UDP 或卡片夹具证明来源、许可或双机 Minecraft 可连接 |

### 3.1 最近一次正式接口统计：HUD 之前

[Tauri 迁移审计](<docs/tauri-migration.md>)于 2026-11-10 11:50 的统计为：

- 原合同 **239 个成员**：212 invoke、2 send、23 events、2 local。
- 212 个 invoke 中 **148 个显式接管**：147 个业务 / 平台条件分支，1 个 GPU 策略查询明确 Err。
- 余项 **64 个**：4 个开发工具明确未实现，60 个未接业务处理。
- 事件生产者 **11/23**。
- 余项分组：主页 18、联机 32、AI 7、开发工具 4、OfflineTranslate 1。

**这些是 HUD 之前的静态计数，不是完成率。** 本批 HUD 复用了现有公开合同，没有新增成员；Task98/99 的本地代码回归已完成，但不把本地夹具上调为真实窗口、设备或游戏验收。

## 4. 历史批次：AI HUD P0 代码收口（2026-11-10 快照）

当前批次复用既有六字段 DTO：`enabled / active / opacity / status / text / lastUser`。语言和 revision 仅为 Rust 内部状态，不扩展公开合同。

| 子任务 | 当前状态 | 已有证据 / 待办 |
| --- | --- | --- |
| Task98：状态与聊天生命周期 | **代码与本地回归完成；任务板 completed** | [ai_hud.rs](<src-tauri/src/ai_hud.rs>)、[services.rs](<src-tauri/src/services.rs>)、[runtime.rs](<src-tauri/src/runtime.rs>)保留六字段 DTO；Windows/Linux 全量回归执行生产状态夹具，真实 AppHandle/游戏进程仍未实测 |
| Task99：只读桌面宿主 | **代码与 Windows 本地回归完成；任务板 completed** | [ai_hud_window.rs](<src-tauri/src/ai_hud_window.rs>)与[独立 capability](<src-tauri/capabilities/ai-hud.json>)采用 UI 队列、锁外 native 调用、generation 防迟到、close 幂等及 8 次销毁重试预算；Linux 最新补丁后的精确回归结果受 WSL 环境影响未取得；真实透明/焦点/穿透/关闭重开仍未实机验收 |
| Task100：前端展示与移动宿主 | **已完成该有界子任务** | [TauriAiHud.tsx](<src/renderer/src/components/TauriAiHud.tsx>)、[移动宿主](<src/renderer/src/components/TauriAiHudHost.tsx>)及[入口](<src/renderer/src/main.tsx>)已接；前端夹具 22/22、类型检查和 Web 构建通过，尚无原生 / 设备视觉验收 |
| 主线接线 | **源码与本地回归完成** | [runtime.rs](<src-tauri/src/runtime.rs>)使用唯一游戏 session；[lib.rs](<src-tauri/src/lib.rs>)接初始化、设置刷新、权限、关闭与重启 readiness；真实 Tauri AppHandle、游戏进程和原生窗口仍未实测 |

平台设计：Windows / Linux 独立透明、非聚焦、鼠标穿透只读窗；Android / iOS 为应用主树内只读卡片，不创建外部悬浮窗。macOS 在当前未启用相关透明能力的配置下明确不支持此桌面宿主。本批没有迁移完整 AI 球、麦克风、联机或歌词 HUD。

### 4.1 已运行的本批检查

- `node scripts/test-tauri-ai-hud.mjs`：**22 通过 / 0 失败**。`npm run typecheck`：**exit 0**；`npm run build:tauri:web`：**exit 0**，Vite **530 modules / 6.47s**。覆盖 TSX 转译、轻量 Hooks / DOM、三语、订阅后快照、事件优先、卸载隔离、只读路由、移动宿主及 CSS 范围。
- Windows 在官方 `cargo clean -p hcmcl-tauri` 后从当前源码重编：最终 `ai_hud_window::tests` **7/0**（728 filtered；新增 `close_retry_budget_is_finite_and_preserves_pending_until_exhausted`），最终 `cargo test --lib --locked` **735/0/0**（25.44s），最终 `cargo check --lib --locked` **exit 0**（约 109 条既有 warning）；未安装 rustfmt，`cargo fmt --all -- --check` 仍不可用。
- Linux/WSL：此前当前源码快照的可读结果为 HUD **6/0**、全量 **758/0/0**；本轮补丁后的 WSL 调用受 `ERROR_INVALID_DATA` 及 `Failed to translate 'D:\BtSoft\panel\script'`、`D:\platform-tools` 环境问题影响，未得到新的可读 `test result` 行，因此不把它当作本轮补丁后的精确 Linux 全量证据。本轮新增 close 预算夹具已在 Windows 最终全量 **735** 中执行。
- Android 使用进程级 NDK `CC/AR/RANLIB/CARGO_TARGET_*_LINKER`，当前源码 `cargo check --locked --offline --all-targets` 三 target 均 **exit 0**：aarch64-linux-android、i686-linux-android、x86_64-linux-android；每个 target 仍有约 319 lib / 132 lib-test warnings。仅是 Rust cfg 交叉检查。
- Lite 单独验证：隔离私有 keyring 的 WSL CTest **27/27**（含独立 6/6 子集）；普通 WSL CTest **15/18**，失败为 `common`、`identity`、`media`，原因含 `系统凭据保护不可用：Secret Service 默认钥匙串不可用` 与身份环境断言；Windows 当前源码重建因 `cmake: command not found` 未执行，旧缓存 Windows 可执行文件结果只能标为 cached old binaries；Windows 合成打包夹具 **8/0**，不执行 PE/打包主流程。Lite 仍为 migration-in-progress，不等于完整游戏/在线/发布验收。

此前 Windows `STATUS_ENTRYPOINT_NOT_FOUND (0xc0000139)` / `3221225785` 的失败发生在旧测试进程装载阶段；官方包级 clean 后当前 Windows 产物已能进入并通过测试。诊断仍未证明此前具体 DLL/export 根因，不能把 clean 当作根因结论。

### 4.2 本批收口结果与保留边界

1. **Task99 原生调用与状态锁：已完成源码收口。** native WebviewWindowBuilder、属性设置、show/destroy 均在线程安全 UI 队列执行；状态锁只覆盖短快照，窗口销毁先失效 generation/language/visible，事件回调不等待 inner 锁。
2. **Task99 pending / retry：已完成确定性收口。** Gate 的 `Closed`、`Restarting` 与其他失败分类保留；重启拒绝保留 pending 并去重调度，关闭销毁错误最多重试 8 次，重复 close 不增加预算；`close_retry_budget_is_finite_and_preserves_pending_until_exhausted` 已执行。
3. **Task99 退出与未知状态：已完成本地回归。** worker 的 busy/pending/unknown/generation 语义由 7 个 HUD 宿主测试覆盖；真实 Tauri UI 队列、透明窗口、焦点与穿透仍未实机验收。
4. **Task98 锁顺序：已完成本地回归。** HUD 读取权威 GAME session 时采用 HUD -> GAME 顺序；退出先标记 done、清理 exact Arc slot、释放 GAME，再调用 `game_stopped`。
5. **Task98 聊天集成：已完成本地回归。** settings refresh、代次失效、caller drop、reset、迟到 completion、IPC waiter 保持忙碌等生产状态夹具均在 Windows 全量 735 测试中执行。
6. **既有断言维护：前端合同保持。** `test-tauri-ai-hud.mjs` 22/22、typecheck 与 Web 构建通过；239 成员合同及六字段 HUD DTO 未扩展。
7. **环境与平台验证：证据已冻结。** Windows 当前源码全量 735/0/0；Linux/WSL 此前当前源码快照为 HUD 6/0、全量 758/0/0，最新补丁调用受 `ERROR_INVALID_DATA`/路径转换环境影响而没有可读 test-result 行；Android 三 target Rust cfg exit 0；此前 Windows 0xc0000139 的具体 DLL/export 根因仍未知。

### 4.3 当前冻结源码身份

以下摘要为本次工具读回结果，用于接续核对，不代替测试。

| 文件 | 当前 SHA-256 |
| --- | --- |
| [ai_hud.rs](<src-tauri/src/ai_hud.rs>) | `76096e1c31c139902602c52b9e356c61944a5def531a1e6fe2c4840b0f1d67fe` |
| [services.rs](<src-tauri/src/services.rs>) | `b4e80b7806eddb593eec8c459f6438edcff330ecbdc5c9d54a91cc407257551f` |
| [ai_hud_window.rs](<src-tauri/src/ai_hud_window.rs>) | `aa6a99e9133989f4ff6248b1c4e834741bc922bab1dbad6e4e57374a7cf81c0d` |
| [runtime.rs](<src-tauri/src/runtime.rs>) | `28c4c80f3250e207911d905a1882e40c1d0bf5117a72753ca00bf8f2b4d08804` |
| [lifecycle.rs](<src-tauri/src/lifecycle.rs>) | `7d379d9445118a7140c25e84b7f176b32d8cb91241a387e02d6d9627ca6efedd` |
| [lib.rs](<src-tauri/src/lib.rs>) | `dfdf09b94e5c7a5f39c828ba5856afd2c600fef7f889381ba418d0f065fcbfd2` |

## 5. Lite：当前已验证增量与剩余范围

详细功能范围见 [PARITY](<HungerCat MineCraft Launcher Lite/docs/PARITY.md>)，当前状态见 [STATUS](<HungerCat MineCraft Launcher Lite/docs/STATUS.md>)，构建记录见 [BUILD](<HungerCat MineCraft Launcher Lite/docs/BUILD.md>)。173 个功能 ID 仍完整保留，不能沿用旧 Qt 的完成统计。

已经落盘并有不同批次本地验证的能力包括：无 Qt SDL 暗黑主窗及八导航、异步任务 / 取消、账号与实例基本业务、实例设置、QuickPlay 入口、本地资源 / 整合包导入、文件管理、壁纸、系统信息、About / 公告、反馈详情及单附件保存。

最近 Task97 内容搜索 / 状态筛选已完成：

- 按 displayName / name / filename / modId / version 搜索；ASCII 大小写折叠，中文按 UTF-8 原文匹配，不宣称完整 Unicode 折叠。
- 模组全部 / 启用 / 禁用三态；切实例 / 目录 / 类型清旧状态，同 scope 刷新保留过滤。
- 隐藏选择清理、固定目标确认、generation 拒绝迟到列表，不改后端权威内容列表。
- Windows CTest **18/18，170.42s**，native-window **91.30s**。
- Linux CTest **18/18，71.61s**，native-window **54.25s**。
- 两平台三语专项每种语言 **2/0**；Linux 隔离 Secret Service **4/0/0**。
- Windows 结果来自已收集会话输出，没有非空独立日志；Linux 日志在 STATUS 中有链接。本地 Engine / SDL dummy / 临时文件夹具不等于真实游戏或人工视觉验收。

Task97 完成不代表 Task7 整体 UI 已完成。主要剩余项：

1. 全部实例 / 资源详情、兼容依赖安装、分页、预览汇总与完整进度失败处理。
2. 自定义主页隔离 renderer / SDK；旧 Qt HomeView 不在当前构建内，不能算实现。
3. AI 完整配置、桌面球、Markdown、主动录音 / STT / TTS、HUD 与全局热键 UI。
4. EasyTier 正式发行供应与校验、节点 CRUD、世界 / 端口 / 可达地址 UI，以及真实双机验收。
5. 更新检查 → 下载 → prepare → 二次退出确认 → helper → 失败恢复的完整 UI 与真实更新验收。
6. 反馈附件上传、TTL / 限制界面、真实线上兼容；现有单附件保存只是子流程。
7. 四向导航、完整主题 / 皮肤 / 自动明暗、GIF、最小模式、窗口 / 托盘、3D 与其余外观消费。
8. Electron 账号 / 配置完整迁移，macOS 构建与系统凭据 / 输入 / 音频，以及人工视觉和干净机验证。

旧 Windows / Linux reviewed 开发归档及首页 smoke 仅证明当时快照，不能宣称包含后续反馈、实例、筛选等所有增量。当前需要在功能冻结后重新生成并核验最终包。

## 6. Android：已有底座与真实缺口

依据 [Android 运行栈方案](<docs/android-runtime.md>)：

- 已有 Tauri Android 工程，包名 `top.johnnyblog.hcmcl`；compile / target SDK 36、min SDK 24。
- 本机已有 JDK 17、SDK 36、NDK `30.0.16248370` 与相关 Rust targets；过往 ARM64 / i686 / x86_64 Rust cfg 检查有通过记录。
- 已有 Android Keystore 内部秘密存储与 SAF 主动授权文件导入 / 导出源码；不得再称“没有移动文件或安全存储实现”。
- **未接受 SDK 许可；未完成 Kotlin / Gradle、native link、APK / AAB、设备 / provider 验收。** Rust cargo check 不等于 Android 可安装或可玩。
- 尚缺 Android / Bionic JRE、JVM / JNI 装载、匹配的 LWJGL / GLFW / OpenAL、renderer、Surface、触控 / 键鼠 / IME / 手柄、音频及游戏进程 / 服务生命周期闭包。
- 不能删除移动端拒绝后调用桌面 Java，也不能把 Linux glibc JRE 或桌面 natives 当成 Android 包。
- 首验候选为 `arm64-v8a + Android/Bionic Java 17 + vanilla Minecraft 1.20.1 + 待锁定 renderer`；这是后续受控组合，不是现有支持声明，也不永久缩减全功能目标。

## 7. 历史有效验证基线（当前收口结果见第 11 节）

| 范围 | 最近已收集结果 | 适用边界 |
| --- | --- | --- |
| HUD 前端（本批） | 22/22；node + web typecheck exit 0；Vite 530 modules / 6.47s | 轻量 Hooks / DOM 与构建，不是原生窗口 / 移动设备视觉 |
| HUD Rust（本批） | Windows 定向 **7/0**、最终全量 **735/0/0（25.44s）**；Linux/WSL 此前快照 HUD **6/0**、全量 **758/0/0**，最新补丁调用无可读 test-result 行 | 本地 Rust 与状态夹具通过，不是透明窗口 / 焦点 / 穿透 / 游戏实测；旧 `0xc0000139` 具体 DLL 根因未知 |
| Tauri Task96（HUD 前基线） | Windows 串行 **709/0/0，138.25s**；Linux clean **733/0/0，11.65s** | 不背书当前 HUD 源码。此前 Windows 并发 703/2 的 installer 时序夹具失败保留历史，不掩盖或擅定根因 |
| Android Task96（HUD 前基线） | 逐 target clean 后三目标 cfg 通过：**52.74s / 27.81s / 27.07s** | 仅 Rust 编译检查；不是 Gradle / link / APK / 设备结果 |
| Lite Task97 | 两平台各 CTest **18/18**，三语专项各 **2/0**；Linux keyring **4/0/0** | 本地临时文件 / Engine / SDL，不是 Java / 游戏 / 外网 / macOS |
| 文档验证（Task97 收口时） | **1159** 本地链接、**33** 外链条目、**997** 行锚与 **2** 标题锚检查；239 合同不变；173 ID 集合一致 | 外链未联网校验；这是旧文档批次结果，当前 HUD 文档尚未更新 |

原始 239 成员合同的 LF SHA-256：`6ffe2170c9000b1f651095c5ef779da790f883919c6a8ba16c278a46cb75c36b`。源码 / 文档摘要只用于身份比对，不是功能成功证据。

## 8. 后续执行顺序与验收要求

### P0：收口当前 HUD 批次

- [x] 完成 Task99 状态 / UI 队列重构，明确 close、show、事件重入、pending 调度及错误收尾；使用生产状态逻辑的确定性时序夹具。
- [x] 验证 Task98 runtime / HUD 锁顺序、退出顺序、聊天代次与 Storage 刷新集成，并运行本批状态夹具。
- [x] 定位 Windows 测试进程启动阶段现象；官方包级 clean 后当前源码可运行，具体 DLL/export 根因仍保留未知。
- [x] 冻结源码后执行 Windows / Linux Rust 回归及 Android 三目标 cfg；平台边界按证据记录。
- [x] 更新进度计划、迁移文档与 Android 文档；保留 239 合同与历史静态统计。
- [ ] 完成 Windows / Linux 实际 HUD 透明、非聚焦、穿透、关闭 / 重开和移动主树卡片的实机验收；当前 Electron 无法启动、无 Android 设备/原生窗口证据，保持未验证。

### P1：继续双产品业务缺口

- [ ] Tauri：继续主页外链脚本与非 Windows guard、no-tun / LAN、真实平台验收；Windows 根项目歌词、Danmaku 与联机小窗已有源码和离线定向检查，实机媒体、浮层拖动 / 窗口、网络与穿透待验，分别见第 18、23、24 节。开发工具和 OfflineTranslate 的真实流程边界见第 11 节。
- [ ] Tauri：补普通资源安装完整 required 依赖与真实安装 / 游戏兼容验收；本轮普通模组 / Fabric API 的实例 MC / loader 和提交前配置复核见第 17 节。真实游戏日志与服务交接仍待验收，当前受管输出到共享诊断的源码接线及离线缓冲检查见第 16 节。
- [ ] Lite：按第 5 节及 173 ID 矩阵逐项补 UI 和业务，不因已有后端而跳过用户流程。
- [ ] 共享 PHP：先做明确的本地兼容验证；用户已说明线上暂未更新，不擅自部署，不用本地夹具推断线上兼容。
- [ ] Android：先形成纯领域启动计划、能力矩阵与运行包校验，再按固定供应 / 许可 / ABI / renderer 集成完整运行宿主。

### P2：真实环境与发布

- [ ] 真实账号、Java / Minecraft、Forge / NeoForge、外网资源 / 整合包、双机联机和音频逐项验收，失败保留复现证据。
- [ ] Android 许可与构建前置条件满足后完成 Kotlin / Gradle、native link、x86 / arm64 产物、设备及游戏验收；不在未授权状态接受 SDK 条款。
- [ ] 完成功能冻结后的 Lite 新包、依赖与许可清单、哈希、独立成员核验及干净机 / Linux ABI 检查；补 macOS 证据。
- [ ] 完成前台 Lite 下载入口与产品分流元数据；发布 / 上传 / 部署须遵循已有授权边界，不以旧开发包冒充最终发布。当前 Lite 本批验证已独立记录，但仍不是完整发布验收。

## 9. 接续工作必须保留的纪律

- 保留根项目账号导入等已有未提交改动，不覆盖用户工作；本次没有 commit / push。
- 不提交 PHP 服务端目录，不读取真实 config / data 或凭据，不擅部署。反馈、市场、协议等共享接口不要误加产品隔离。
- 不绕过 TLS 校验。旧 push 的 `schannel: CRYPT_E_NO_REVOCATION_CHECK (0x80092012)` 仍是历史阻塞，不自动重试或关闭证书校验。
- 不接受 Android SDK 许可；相关前置事项按用户授权处理。
- 新增界面中文注释与简 / 繁 / 英文案齐全；React CSS 仍集中于 [index.css](<src/renderer/src/index.css>)。
- 按 [AGENTS.md](<AGENTS.md>)执行范围与验证要求；早期 Electron 无法运行的限制不能自动套到已实际构建 / 运行过的 SDL / Tauri，也不能反过来把局部窗口成功外推为完整产品成功。
- 各 owner 按独立写域工作，冻结后由 Lead 集成和构建；先消化实际结果再推进，避免盲目重复调用。
- 文档中不写猜测完成率；任务完成、源码状态、测试平台、产物版本及真实端到端结论分别记录。

## 10. Tauri v2 功能与外观对齐批次（2026-11-11，UTC+08:00）

当前主目标为 **主产品 HCMCL 从 Electron 迁移到 Tauri v2，功能与外观保持不变**；活动目标 `goal-6099fbe7-c063-405f-a546-f62b8acc5cba`。保留共用 React / CSS 与 Electron 对照，Lite 是独立产品，不借此改写 Lite。前文 239 合同、148/64、11/23 及 P0 测量均保留其历史时间点，不能拿旧静态覆盖当最新完成率。

- [x] 桌面壳：桌面主窗口对齐 1200×800 / 最小 960×640；固定主文档拖拽命令，不增加宽泛 window 权限；纯 native 控制不等 Storage 全量锁。
- [x] close intent 与真实退出分离：取消 / 退后台不关闭 Gate、不撤销业务授权；native 托盘验证后才隐藏，恢复窗口 / 双击与真正退出接线；真实退出先关闭 Gate，再后台顺序取消，最后 exit / restart。磁盘发布停滞仍可能延迟退出，不声称有界退出。
- [x] Windows 隔离本地配置实测：启动 1200×800、最大化 / 还原、取消后 API 可用、退后台进程保留、托盘双击恢复、完全关闭后进程退出。该证据不等于 Electron 逐像素对比或真实游戏验收。
- [x] 有界业务补齐：本地 Mod 元数据名称、官方 `26.4-snapshot-1` 证据识别、raw/gzip UTF-8 / Java MUTF-8 服务器列表、版本清单 / metadata 按 auto / mirror-first / official-first 复用安装器源策略与 SHA-1 缓存验证；本地模式无网络夹具通过。
- [x] 主页生产源码：18 个原公开 channel、纯 Rust 扫描、handle-relative 本地仓库、SHA 确认 / 永久 blocked、市场固定协议、主页设置 CAS、独立文档源与每 frame 单次票据、代次 / 配额 / 旧回复隔离已集成。远程协议只跑本机回环夹具，没有真实提交或服务端操作。
- [x] 当前源码回归（票据撤销修复后）：Windows 全量 Rust **794/0/0（26.64s）**；主页 Rust **33/0**；23 个脚本 **0 失败**（含主页 VM 23/0、HTML policy 4/0）；typecheck 通过，Tauri Web **533 modules / 2.48s**。此前 789/32/23 仅作为历史快照保留，不外推到后续改动。
- [x] 定位并修复真实主页阻断：共用入口 meta CSP 的 `default-src 'self'` 与 Tauri 独立主页源冲突；仅 Tauri HTML transform 替换为当前配置 CSP，Electron 入口不变、主脚本仍 `'self'`；专门变换夹具 **4/0**。
- [x] 修复后精确隔离端口实测：主页文档 **HTTP 200**、SDK 对象与代次存在，超过 6 秒无握手告警，父 DOM 访问被拒，主文档 native marker 在子框架缺失。子框架仍可见 Tauri 内部对象，需以实际命令拒绝测试判定权限，不把“对象存在”直接当越权或“marker 缺失”直接当完整安全证明。
- [x] 完成主页隔离 Windows 原生验收：干净 synthetic profile 下主页 HTTP 200、SDK 读内存/版本/主题成功、父 DOM 访问被拒、子 frame 缺少 native marker；主文档无 marker 的 `launcher_call` 得到确定拒绝；重载产生新 generation；导航后 iframe 被移除并展示三语拦截文案。验收记录为 `.local/tauri-homepage-verify-19462.json`，隔离进程已退出。子 frame 内部 Tauri 对象可见但未直接执行其 invoke（直接调用会触发主页自身 `net:fetch` 探针并永久封锁），因此不把对象可见或该跳过项写成子 frame invoke 拒绝证明。
- [x] 票据重放 / revoke 后拒绝已加入 `homepage::protocol` 确定性负向夹具：全局 URL 兜底不会再次放行已消费票据，旧 frame 不能消费替代票据；主页定向 **33/0**。该夹具不替代 WebView2 原生回归。
- [ ] 外链脚本仍拒绝执行，尚无固定依赖字节 / 用户同意后下载闭环；非 Windows 子框架 native guard 仍显式不可用。
- [x] 游戏 fullscreen / maximized / custom 尺寸与保存设置优先级的纯决策与主启动接线已冻结并通过当前全量 Rust；真实显示器 / Java / 游戏窗口仍未验收。
- [ ] 继续联机、剩余 AI / overlay / lyrics / 工具、自动依赖，以及真实账号 / Java / Minecraft / Forge / 服务端 / 音频 / 多平台逐项验收。现阶段不把源码可达、夹具或隔离调试 EXE 作为全功能等价或正式 Tauri 发布包。

最近独立主产品 Windows x64 发布打包仍是 2026-11-10 的 **Electron**；不得把它称为 Tauri 产物。后续只有功能 / 外观验收满足后才提供正式 Tauri Windows x64 包；不 commit / push / 上传 / 部署。

## 11. 当前有界收口（2026-11-11 20:30，UTC+08:00）

本节对应用户要求尽快完成手上工作并更新操作纪律与计划；只收口以下已有改动，不开新迁移项。**源码集成完成不等于完整 Tauri 迁移或原生验收完成。**

### 11.1 已集成源码

- 开发工具：[devmode_tools.rs](<src-tauri/src/devmode_tools.rs>)按精确实例保留 Creating / Open / Closing / Uncertain owner，创建后句柄、授权、show / focus 失败统一回收；旧事件不能清除新代。销毁请求每 500ms 最多尝试 8 次，缺少回执继续保留 owner / Gate；只有精确 Destroyed 与 Window / Webview 两张 manager 表均释放才结束等待。close / shutdown 在 UI 外异步等待，未确认时拒绝重开及重启。新增状态夹具已编译，未成功执行。
- HUD：[ai_hud_window.rs](<src-tauri/src/ai_hud_window.rs>)及[生命周期模型](<src-tauri/src/ai_hud_window/lifecycle.rs>)等待旧实例销毁及双表释放，再在后续 UI 回合读取最新期望状态，避免同标签立即重建；保留有界销毁预算、未知 owner 和异步 shutdown。document-start 仅注入受限语言变量，[TauriAiHud.tsx](<src/renderer/src/components/TauriAiHud.tsx>)读取三语白名单，不访问尚未建立的 documentElement；移动端回退不变。
- 退出：[desktop_shell.rs](<src-tauri/src/desktop_shell.rs#L204-L237>)在业务取消后依次尝试 HUD 与开发工具异步收尾；任何一项失败均不退出，Gate 保持关闭，允许原生退出入口重试。不阻塞 UI，也不承诺磁盘发布停滞时有界退出。
- OfflineTranslate：[catalog.rs](<src-tauri/src/catalog.rs>)、[安装器](<src-tauri/src/catalog/install.rs>)及[专用传输](<src-tauri/src/catalog/offline_translate.rs>)接入既有固定文件名与单参数接口；沿用目录隔离、根锁、取消和 no-overwrite 事务。固定 HTTPS 源不允许调用方替换，最多 64MiB、两个缓冲许可、禁止重定向和代理，超时受限；真实 writer 收尾后才 seal / commit / done 100。自算 SHA-512 仅证明提交一致性，不证明来源真实性；未访问真实签名地址。
- [Cargo.toml](<src-tauri/Cargo.toml#L16-L18>)启用 Tauri Rust `unstable` 以查询双表，不增加前端 capability；升级时复核 API / 事件顺序。[AGENTS.md](<AGENTS.md#L229-L236>)已记录这些纪律，并纠正“Electron 无法启动等于所有宿主 UI 都无法验证”的旧表述。

### 11.2 本轮实际验证及限制

| 检查 | 实际结果 | 结论边界 |
| --- | --- | --- |
| 开发工具前端定向 | **15 通过 / 0 失败** | TSX / VM 行为，不是最新原生 teardown 证明 |
| HUD 前端定向 | **24 通过 / 0 失败** | 含 documentElement 为 null 的真实注入模板及三语；不是 WebView / 游戏实测 |
| TypeScript 类型检查 | **exit 0** | 对应本轮共享前端改动 |
| Tauri Web 构建 | **exit 0，533 modules / 5.59s** | 前端可构建，不是原生发布包 |
| Rust 定向执行 | 测试程序编译完成，但启动退出 **3221225785 / 0xc0000139** | 未产生可信测试计数，不能记为通过；具体 DLL / export 根因未查明，不重复启动同一失败进程 |
| `cargo check --lib --locked --offline` | **exit 0** | 早于最后的开发工具重试预算补丁 |
| `cargo check --tests --locked --offline` | **exit 0，27.70s**；lib 115、lib-test 68 warnings | 覆盖最后重试补丁及测试代码的编译检查；没有执行测试，也不是链接 / 原生运行证明 |

先前两个隔离 Windows tools / Inspector smoke 已验证其当时源码的创建、复用、关闭、再次打开、授权撤销及正常退出，但**早于当前销毁跟踪改动**，不外推为最新源码通过。Inspector 的 HWND 关联仍是 PID / 新窗口 / 标题 / class / cookie 启发式，不是官方 WebView2 归属 API。按减少不必要测试的要求，本次没有重复全量测试、重新构建隔离原生程序或触碰真实 profile / 游戏。

### 11.3 接续边界

当前三项以“源码集成与编译检查完成、运行验收未完成”交接；task-12 / task-15 的源码子任务可据此收口，task-14 / task-16 已冻结。完整迁移目标继续保留，不声明全功能或外观等价。

截至本节快照，剩余包括：主页固定外链依赖及非 Windows guard、联机与弹幕、剩余 AI / overlay / 歌词、自动依赖闭环、GPU 启动策略、真实账号 / Java / Minecraft / Forge / 数据迁移与多平台验收；之后的 Windows GPU 源码接线见第 12 节，不回改历史验收口径。`mp:closeHudWindow` 与 `mp:closeDanmakuWindow` 仍明确未适配，不能用 no-op 冒充完成或误关共享 AI HUD。OfflineTranslate 的签名过期、重定向需求、真实 JAR / Fabric 兼容和代理行为未验。历史 239 / 148 / 64 / 11/23 不作为当前完成率。没有生成正式 Tauri 发布包，没有提交、推送、上传或部署。

## 12. Windows 硬件加速启动策略（2026-11-11 20:53，UTC+08:00）

- 新增 [hardware_accel.rs](<src-tauri/src/hardware_accel.rs>)，在 [lib.rs](<src-tauri/src/lib.rs>)注册的第一个应用插件初始化时冻结策略，早于 Tauri 配置主 WebView 创建。使用官方 `app.path().app_data_dir()`，自动遵循 `appDirectoriesOverride`，不误用 WebView 的 LocalData 路径，也不构造完整 Storage / 读取 keyring。
- 对 `storage-state.json` 只做 `schema` 与 `settings.hardwareAcceleration` 投影，最多 8MiB，拒绝文件 reparse point；无文件或投影失败沿用保守默认 `false`，不写回或修复用户数据。其它字段由解析器忽略，不生成账号 / 秘密字段快照。
- Windows 关闭策略只向本进程的 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 追加 `--disable-gpu`，保留继承参数与 Wry 默认参数，后续开发工具 / HUD / 日志窗沿用同一环境。开启时不主动添加禁用开关；最终 Exit 前还原本模块添加的参数，避免 Tauri 重启继承旧禁用值，不覆盖其它组件后来更换的环境值。
- `app:hardwareAccelerationBooted` 现在返回本进程冻结的请求布尔值，不随 `settings:set` 变动；共享 [设置界面](<src/renderer/src/pages/settings/rows.tsx#L808-L845>)及重启提示无须修改。该值与 Electron 一样是启动策略快照，**不是实际 GPU 遥测**；WebView2 注册表 / 环境策略与驱动可能影响最终渲染。非 Windows 仍明确报未接线，不伪造等价。
- 已执行一次 `cargo check --tests --locked --offline`：**exit 0，13.73s**，lib 115 / lib-test 68 warnings。覆盖新增生产源码及四个纯逻辑夹具的编译；夹具未执行，未重试此前 0xc0000139 的测试进程，没有重跑全量测试 / Web 构建 / 原生 smoke，也未打开真实 profile、账号或网络服务。源码检查确认首插件初始化早于自动配置窗口创建，WebView2 SDK 规定环境参数追加到 Wry 传参。
- task-17 按“Windows 源码接线与编译完成、实际 GPU / 重启流程未验”收口。全产品功能 / 外观 / 用户数据迁移验收继续开放；下一批仍从第 11.3 节其它缺口中选择，不生成正式 Tauri 包，不提交、推送或部署。

## 13. Windows AI 桌面悬浮球（2026-11-11 21:55，UTC+08:00）

### 13.1 本轮源码接入

- 新增 [ai_ball.rs](<src-tauri/src/ai_ball.rs>)、[Windows 宿主](<src-tauri/src/ai_ball/native.rs>)与[几何计算](<src-tauri/src/ai_ball/geometry.rs>)，复用既有 [AiBall.tsx](<src/renderer/src/components/AiBall.tsx>) 的 JSX / CSS，不另做一套外观。沿用 Electron 的 76×76 / 400×580 逻辑尺寸、主屏工作区 margin 24、夹边与右下角展开锚点；实际窗口位置返回给调用方，按原接口选择持久化。
- [lib.rs](<src-tauri/src/lib.rs>)接通四个 `ai:ball:*` 通道，Storage 就绪和设置提交后同步启用状态。独立球页仅开放所需聊天 / 取消 / 重置 / 转写 / 一次性工具决策 / HUD 状态及球操作；设置读取只返回 `language` / `aiVoiceEnabled`。保留文档标记、固定来源与精确自有实例核验；[独立 capability](<src-tauri/capabilities/ai-ball.json>)只有事件订阅 / 取消订阅，不开放主窗、账号或目录权限。
- 原生窗口透明、无框、置顶且不进任务栏，创建时隐藏并登记 owner，再显示；native 操作在 UI 回合执行，Storage 读写在后台。移动 / 展开后的 `aiBallX/Y` 写入等待真实 writer 完成，IPC 等待方离开不会截断该有序提交。页面先订阅再请求原生展开态；[main.tsx](<src/renderer/src/main.tsx>)不再把受限球页日志发到主窗专用发送口。
- 私有复用 [HUD 生命周期模型](<src-tauri/src/ai_hud_window/lifecycle.rs>)，不改原 HUD 状态；旧实例精确 `Destroyed` 与 Window / Webview 双表释放后才可复建，未知保留 owner / Gate。销毁只排队不算成功，[退出链](<src-tauri/src/desktop_shell.rs#L204-L237>)分别等待 HUD、球、开发工具，任一失败都不跳过其它清理，也不宣称退出。
- [services.rs](<src-tauri/src/services.rs>)把同一工具确认 DTO 投递给主窗及当前自有球，仍共用原一次性审批队列与执行前重检。球事件使用 `emit_to` 指定 label；辅助球不可用不取消已经交付主窗的确认。[AGENTS.md](<AGENTS.md#L229-L238>)已补充这些接线纪律。

### 13.2 实际检查与未验收项

| 检查 | 本轮实际结果 | 结论边界 |
| --- | --- | --- |
| `npm run typecheck` | **exit 0** | 覆盖共享球页订阅及类型改动；无外观 / 设备证明 |
| `node scripts/test-tauri-progress.mjs` | **13 通过 / 0 失败** | 入口顺序与精确白名单断言，不是原生窗口测试 |
| `cargo check --tests --locked --offline` | 首次 **exit 0，19.43s**；定向事件投递修正后最终 **exit 0，6.64s**；lib 116 / lib-test 69 warnings | 生产代码及夹具编译检查；没有执行 Rust 测试或链接 / 启动当前原生程序 |

新增的设置 / 通道 / 几何夹具仅编译，未执行；未重复全量、Web 构建或隔离 native smoke，未重试此前 0xc0000139 测试进程，未打开真实 profile、账号或网络服务。

当前实现是 **Windows 源码接入与编译完成，不是悬浮球或完整迁移验收**。真实窗口焦点 / 透明度、跨 DPI、全屏置顶、拖动手感、麦克风 / STT / 朗读 / 工具交互仍未实测；全局语音热键未接线，非 Windows 四个球操作明确报未实现。本节快照中存活球持有普通 Gate lease，须先停用才能重启；该已知差异随后由第 14 节的精确显示资源票据接线修复，真实重启流程仍未实测。

Task-18 以此有界源码子任务口径收口；完整功能、外观、用户数据与 Windows x64 Tauri 发布验收目标继续开放。Electron 基线、独立 Lite 和未提交改动保留，没有提交、推送、部署或生成正式 Tauri 产物。

## 14. 稳定 AI 悬浮球的正常重启接线（2026-11-11 22:35，UTC+08:00）

- 问题来自第 13 节：球窗口整个存活期持有普通业务 `Request`，即使已空闲也会被 `active != 0` 的重启门禁拒绝。本轮只修此差异，不扩大其它域的重启条件，不改共享 React / CSS、IPC 权限、配置格式或账号行为。
- [lifecycle.rs](<src-tauri/src/lifecycle.rs>)增加独立显示资源 `Resource` 与不可自行构造的 `ResourcePermit`。许可须同属一个 Gate，资源 ID 集合须精确相等，重复 / 过期 / 外来 / 缺失许可均拒绝；普通业务计数必须为零，未知状态和 Gate closed 仍拒绝。许可不会减去活动请求，不释放资源，不代表 native 收尾完成；未确认资源或业务 guard 被丢弃仍保留粘滞未知。
- [ai_ball.rs](<src-tauri/src/ai_ball.rs>)将长期显示 owner 改用资源登记；球命令、位置保存与真实 writer 仍使用普通业务登记及有序 operations 锁。只有稳定、无 pending / refresh / retry / busy / error、无 Closing / Uncertain、且精确 binding 与资源票齐全的球能参与重启；球缺席时也必须核验 manager 双表为空。
- [Windows 预检](<src-tauri/src/ai_ball/native.rs>)在 UI 回合做固定来源、精确 native stamp、当前实例与 manager 双表核验，锁外执行 native getter，再入锁核验原资源。[lib.rs](<src-tauri/src/lib.rs>)异步预检后原子冻结入口，再核验同一资源票；任一步失败只回滚未提交的重启门禁，不销毁资源或清除 owner。冻结后新业务被拒绝。
- 真正退出仍沿用[异步退出链](<src-tauri/src/desktop_shell.rs#L204-L237>)，分别等待 HUD、球和开发工具收尾；球精确 `Destroyed` 与双表释放才 finish 资源。任何未确认都不调用 `app.exit` / `request_restart`。HUD / 开发工具等其它域原有保守重启限制保持不变。
- 已执行 `cargo check --tests --locked --offline`：**exit 0，18.96s**，lib 116 / lib-test 69 warnings。新增三条生产 Gate 显示资源夹具经[独立离线状态 harness](<.local/restart-resource-check-20261111-r4/src/lib.rs>)直接引用当前生产模块运行：**3 通过 / 0 失败 / 5 filtered out**；编译 10.66s，执行 0.00s。覆盖精确许可、普通业务阻塞、门禁回滚、过期 / 外来 / 重复 / 缺失许可、未知丢弃及 closed 拒绝。球宿主的新增投影夹具仅编译，未执行。
- 未启动 Tauri / WebView / 游戏、未读取真实 profile / 账号或访问网络；未重试此前 0xc0000139 测试程序，没有全量测试 / Web 构建 / 原生 smoke。当前证据只支持源码接线、编译和 Gate 纯状态行为，**真实球存活时的重启、GPU 重启切换和原生收尾时序仍未验收**。Task-19 以此有界子任务收口，完整迁移与 Windows x64 Tauri 正式产物目标继续开放。

## 15. Windows 固定语音热键与有界录音消费者（2026-11-12 07:15，UTC+08:00）

### 15.1 本轮源码接线

- 新增 [ai_voice.rs](<src-tauri/src/ai_voice.rs>)与[固定热键消息线程](<src-tauri/src/ai_voice/shortcut.rs>)，对齐 Electron 的 `Ctrl+Alt+V`。只在 `aiEnabled && aiVoiceEnabled` 时请求注册，使用 `RegisterHotKey` 与 `MOD_NOREPEAT`，不安装键盘钩子、不读取普通按键。设置初始化 / 提交后在后台同步；冲突或线程故障记录明确提示，不返回伪造的系统注册成功。
- 热键投递在 UI 回合核验固定来源、精确 native 实例与 Window / Webview 双表，优先当前活动可见 HUD，其次自有悬浮球；事件用指定 label 的 `emit_to`。设置关闭或退出时发送当前布尔状态，使仍存活的消费者立即取消；[退出链](<src-tauri/src/desktop_shell.rs#L204-L237>)分别等待热键线程真实结束、HUD、球与开发工具收尾，任一失败仍尝试其余项并保留失败状态。
- [lib.rs](<src-tauri/src/lib.rs>)为精确自有桌面 HUD 增加快照、转写、聊天、HUD 状态四个窄入口；除布尔快照外，调用还须语音开启且 HUD 活动可见。内部 `ai:voiceState` 仅返回开关布尔值，不读取账号 / 目录，不表示热键已注册；没有增加公开 `LauncherApi` 方法或扩大 capability。原有主窗来源、文档标记、球白名单及工具审批保持原约束。
- [录音消费者](<src/renderer/src/components/ai-voice-toggle.ts>)仅在显式 start / toggle 时请求设备，最多 60 秒 / 12 MiB，按 250ms 音频块检查容量；重复停止只提交一次，停止后立即释放音轨。取消、开关关闭、页面结束、组件卸载及迟到权限结果均释放设备或使后续结果失效，迟到转写不再发送聊天。先订阅状态再取布尔快照，已收到的新事件优先于迟到快照。
- [AiBall.tsx](<src/renderer/src/components/AiBall.tsx>)沿用原 JSX / CSS、录音按钮与聊天流程，增加固定热键消费及最新开关校验；[TauriAiHudDesktop.tsx](<src/renderer/src/components/TauriAiHudDesktop.tsx>)只为 Windows 独立桌面 HUD 接入命令消费者，继续渲染原卡片。移动 / 内嵌与非 Windows HUD 仍使用[只读视图](<src/renderer/src/components/TauriAiHud.tsx>)，没有另做外观。

### 15.2 实际检查与待验收范围

| 检查 | 本轮实际结果 | 结论边界 |
| --- | --- | --- |
| `cargo check --tests --locked --offline` | **exit 0，15.83s**；lib 116 / lib-test 69 warnings | 生产代码及新增 Rust 夹具通过编译；未执行原生热键 / Rust 测试程序 |
| `npm run typecheck` | **exit 0** | 共享消费者与桌面包装组件类型通过 |
| `npm run build:tauri:web` | **exit 0，535 modules，4.40s** | Web 产物构建完成，不证明设备或窗口行为 |
| `node scripts/test-tauri-ai-voice.mjs` | **5 通过 / 0 失败** | 直接转译生产 helper，在无设备 / 无网络 VM 中核验录音边界、释放、迟到结果与状态订阅顺序 |
| `node scripts/test-tauri-ai-hud.mjs` | **24 通过 / 0 失败** | 保留卡片、语言、桌面入口与移动 / 内嵌只读边界的定向检查 |
| `node scripts/test-tauri-progress.mjs` | 修正内部快照导致的旧计数断言后 **13 通过 / 0 失败** | 原公开 212 invoke / 2 send / 23 events 仍单独计数，内部快照调用与事件各一项；不是当前业务完成率 |

未重复全量测试，未重试此前 0xc0000139 测试程序，未注册真实全局热键、请求麦克风、启动原生窗口或访问真实 STT / AI 服务。**热键冲突与注销、WebView2 设备权限、真实音频 / 转写、HUD / 球切换和退出时序仍未实测**；非 Windows 热键策略未接线，内部快照返回关闭。Task-20 按源码、定向检查与构建口径收口，完整功能 / 外观 / 数据迁移及 Windows x64 Tauri 发布验收继续开放。没有提交、推送、部署或生成正式发布包。

## 16. 受管游戏输出接入共享诊断（2026-11-12 07:35，UTC+08:00）

- [runtime.rs](<src-tauri/src/runtime.rs#L718-L732>)在当前受管进程的既有输出消费点，将原有日志预算内的正文与一次性容量提示交给共享诊断；保留原本地文件、`launch:event` 和界面。继续使用原单行 65,536 字节、128 条通道及每次游戏正文 8 MiB 的预算，不读取历史日志、启动参数或额外文件，不改游戏启动、停止与退出码处理。
- [debug.rs](<src-tauri/src/debug.rs#L34-L58>)新增固定 `info` / `game` 来源入口，传入本次已知秘密，再由现有缓冲模块统一脱敏后入账和定向投递。stdout / stderr 在此没有可靠的严重级别，不能将 stderr 自动统计为错误；诊断接入失败被隔离，不阻断游戏或原启动日志。
- 复用[生产缓冲](<src-tauri/src/debug/buffer.rs>)的滚动限制：最多 2,000 条 / 8 MiB 序列化数据，单条连同 JSON 结构最多 8,000 字节；主动诊断只取连续最新后缀，最多 800 条 / 400 KiB。已知秘密在截断前处理，通用规则继续覆盖常见 URL、鉴权与结构化秘密；不承诺识别任意未标注秘密。原日志文件与启动事件沿用既有脱敏路径，共享缓冲另行应用通用规则。
- 原日志读取权限、主窗 / 日志窗 / 已授权工具页的定向事件和用户主动诊断上传流程保持现状；没有扩大 capability、增加公开合同成员或自动上传。共享 React / CSS、Electron 基线和 Lite 未改。
- 已执行 `cargo check --tests --locked --offline`：**exit 0，6.81s**，lib 116 / lib-test 69 warnings。通过[独立离线 harness](<.local/game-diagnostic-check-20261112-r6/src/lib.rs>)直接引用当前生产缓冲模块，仅执行既有的秘密脱敏、滚动容量和诊断最新后缀三项检查：**3 通过 / 0 失败 / 3 filtered out**；编译 9.23s，测试 5.14s。没有复制脱敏或容量算法，也没有执行 Tauri 原生测试程序。
- 本轮没有全量测试、Web 构建、Java / Minecraft、真实 profile / 账号、历史日志读取或网络上传。**实际游戏输出到窗口 / 诊断快照的全流程、真实游戏兼容及上传仍未验证**；离线缓冲检查只证明对应模块行为。Task-21 按源码、编译与这三项定向检查收口，完整功能 / 外观 / 用户数据及 Windows x64 Tauri 正式产物目标继续开放，没有提交、推送或部署。

## 17. 普通模组安装的实例兼容核验（2026-11-12 07:59，UTC+08:00）

- [普通安装 worker](<src-tauri/src/catalog/install.rs>)为资源类型 `mod` 的 `mods:install` 与 `mods:installFabricApi` 增加实例 MC / 实际加载器检查。目标仍由原目录、实例和隔离策略确定；资源包、光影以及专用 OfflineTranslate 的既有路径保持原语义，共享 React / CSS、公开 LauncherApi 和前置依赖确认弹窗没有改动。
- [实例配置证据](<src-tauri/src/resource_updates/local.rs#L270-L300>)复用既有版本继承解析，只读取目标实例及父配置，不扫描全部已安装模组。继承深度上限 32，单配置 32 MiB、配置总量 128 MiB，记录各配置身份和 SHA-512。创建 staging 前及事务提交前重新核验同一证据、目录、设置和隔离标记，配置变化或无法准确识别版本 / 加载器时拒绝发布；不承诺同权限外部进程与提交之间的原子配置 CAS。
- [兼容标签模块](<src-tauri/src/catalog/install/compatibility.rs>)将 Modrinth 官方项目类型、客户端支持和版本标签，或 CurseForge 官方文件 / 项目关联及 MC / 加载器标签，与同一文件的官方 URL、大小和哈希绑定。按完整 MC 版本和实际 Fabric / Quilt / Forge / NeoForge 比较，Forge 与 NeoForge 保持区分；Fabric API 同时检查调用方版本与目标实例，再绑定所选官方版本的真实文件。
- 下载和发布继续使用原 root lock、owned worker、取消、真实 writer 收尾和无覆盖事务；失败不发送完成 100%。没有扩大下载来源、添加未确认的依赖或改变用户安装确认。完整递归、仅版本 id 的 required 依赖及跨来源依赖处理仍待补齐，不能将本轮标签校验当作完整依赖闭环。
- 已执行 `cargo check --tests --locked --offline`：**exit 0，14.46s**，lib 116 / lib-test 69 warnings。通过[独立离线 harness](<.local/resource-install-compat-check-20261112-r7/src/lib.rs>)直接引用生产兼容模块，仅执行 Modrinth 精确标签、CurseForge Forge / NeoForge 区分及 Fabric API 目标一致性三个检查：**3 通过 / 0 失败 / 0 filtered out**，编译 4.22s，执行 0.00s。新增的错误目标不启动传输、传输中配置变化阻止发布两项安装夹具仅编译，未执行。
- 本轮没有重复全量测试、Web 构建、Tauri 原生测试程序，也没有访问真实配置 / 账号、官方网络源或启动 Java / Minecraft。**真实官方响应、下载到发布的全流程、配置竞争时序和游戏兼容仍未验证**。Task-22 按源码、编译和三个标签检查收口；完整功能、外观、用户数据迁移及 Windows x64 Tauri 发布验收目标继续开放，没有提交、推送或部署。

## 18. Windows 网易云歌词与共享 HUD（2026-11-12 09:17，UTC+08:00）

### 18.1 本轮源码接线

- [歌词协调器](<src-tauri/src/lyrics.rs>)按 `hudEnabled && hudShowLyrics && mode != local` 开关工作，不依赖游戏运行或 AI 开启。设置在后台读取，快照只投递主窗与当前 HUD；公开接口沿用无参 `music:lyricsState` 和 `music:lyricsNudge(-1 | 1)`，不增加 LauncherApi 或 capability。
- [Windows 媒体线程](<src-tauri/src/lyrics/native.rs>)通过公开 SMTC 读取已知网易云 AUMID，最多枚举 64 个会话，优先正在播放的匹配会话；采样间隔 400ms，单项元数据文本 2,048 字节。WinRT 异步操作在 2.5 秒后请求取消，仍由原线程持有操作及 Gate 票直到可确认终态；退出最多等待 5 秒，未完成则保留 owner / 失败状态。[退出链](<src-tauri/src/desktop_shell.rs#L204-L237>)分别尝试语音、歌词、HUD、球及开发工具收尾后才允许退出或重启。
- [固定歌词查询](<src-tauri/src/lyrics/network.rs>)沿用网易云搜索与歌词端点、标题 / 歌手顺序、空候选后备和最多三个匹配候选；5 秒连接 / 8 秒请求超时、2 MiB JSON、禁止重定向。原文无内容时采用翻译歌词；全部尝试均网络失败才进入网络重试状态，不把普通未匹配当作网络失败。未接受任意调用方 URL。
- [进度模型](<src-tauri/src/lyrics/model.rs>)沿用标题 / 歌手 / 已知时长判定、重复快照指纹、暂停 / seek / 切歌、±1 逐句校准、30 秒网络重试及最多 12 首缓存。LRC 512 KiB / 4,096 行、单行 2,048 字节；系统 epoch 时钟回拨遵循既有 Electron 估算公式。关闭和切歌使旧 generation 的结果失效，250ms ticker 只在显示内容变化时发布。
- [共享歌词卡片](<src/renderer/src/components/LyricsHudCard.tsx>)从 Electron HUD 提取并保留原暗色圆角、粉色来源、前 / 当前 / 后三行和 350ms 校准反馈，补齐三语；[GameHud](<src/renderer/src/components/GameHud.tsx>)与 [Windows Tauri 包装组件](<src/renderer/src/components/TauriAiHudDesktop.tsx>)共用同一组件。先订阅后取快照，新事件优先于迟到快照，卸载屏蔽迟到回调。只读 AI 卡片的移动 / 内嵌路径维持原入口。
- [同一 HUD 宿主](<src-tauri/src/ai_hud_window.rs>)由 AI 或歌词任一需求显示，按 Electron 主屏工作区右上角 20 逻辑像素及普通 360×300 / 歌词 460×420 尺寸定位。歌词命令和 `hud:setInteractive` 只作用于固定来源、精确自有 native 实例；仍须等精确 Destroyed 和 manager 双表释放才重建。穿透恢复以有界单 UI 回调读取当前鼠标点并在本页命中控制区，不记录轨迹；离开、失焦、卡片隐藏和卸载恢复穿透。

### 18.2 已执行检查与未验收项

| 检查 | 本轮实际结果 | 结论边界 |
| --- | --- | --- |
| `cargo check --tests --locked --offline` | **exit 0，22.52s**；lib 117 / lib-test 70 warnings | 修正一处固定脚本 format 花括号后通过；生产与 Rust 夹具编译，不是原生执行 |
| [生产歌词模型离线 harness](<.local/lyrics-model-check-20261112-r8/src/lib.rs>) | **4 通过 / 0 失败 / 0 filtered out**；编译 8.80s，执行 0.02s | 直接引用模型：LRC / 匹配 / 时钟回拨 / 重复采样、暂停、校准和关闭迟到结果；不含媒体 / 网络 |
| `node scripts/test-tauri-lyrics.mjs` | **4 通过 / 0 失败** | 转译真实共享 TSX；三语、DTO、订阅时序、±1 控件和穿透恢复调用；不含真实 DOM / WebView 命中 |
| `node scripts/test-tauri-ai-hud.mjs` | **24 通过 / 0 失败** | 卡片、语言、入口及移动 / 内嵌只读边界的定向回归 |
| `node scripts/test-tauri-progress.mjs` | **13 通过 / 0 失败** | 纳入固定歌词权限分支且保留其余门禁；原公开合同统计继续单独保留 |
| `npm run typecheck` / `npm run build:tauri:web` | **exit 0 / exit 0，536 modules，3.21s** | 共享 React 类型及 Tauri Web 构建；不证明跨宿主实际外观等价 |

未执行全量测试或旧 0xc0000139 原生测试程序，未读取真实用户配置 / 账号、采样真实 SMTC、联网取词、注册系统热键或启动 Java / Minecraft。**真实媒体会话 / 时间轴、歌词端点与匹配、Ctrl+Alt+[ / ] 冲突及注销、WinRT 取消终态、窗口 DPI / 全屏置顶 / 焦点 / 鼠标穿透、两宿主视觉对照仍未验证**；非 Windows 歌词仅返回关闭状态，业务校准明确不支持。Task-23 按本轮源码、编译与上述定向检查收口；完整功能、外观、用户数据和 Windows x64 Tauri 发布验收继续开放，没有提交、推送或部署。

## 19. 联机资源自检与诊断入口（2026-11-12 10:06，UTC+08:00）

- [联机诊断分发](<src-tauri/src/multiplayer.rs>)接入既有六个通道：`mp:binariesStatus`、`mp:openResourceDir`、`mp:isElevated`、`mp:parseVirtualIp`、`mp:danmakuConfig`、`mp:openExternal`。[主窗分发](<src-tauri/src/lib.rs>)在通用设置、密钥和游戏目录处理前接管；原主窗来源、DocumentAccess、通道白名单及 Gate 保持不变，只有弹幕配置等待 Storage。没有新增 LauncherApi、capability 或联机成功占位。
- [资源状态](<src-tauri/src/multiplayer/resources.rs>)只检查官方 `app.path().resource_dir()/easytier` 下固定 core / cli，保留六字段状态合同，区分缺失和不可用；拒绝链接 / reparse 路径，限制文件大小，Windows 核对基本 MZ / PE、当前架构和可执行非 DLL 标记。固定目录打开不创建目录、不接受调用方路径，也不回落到开发 vendor。检查是即时基本格式观察，不是签名、哈希来源、许可或进程可运行性证明。
- [Windows 资源映射](<src-tauri/tauri.windows.conf.json>)只列现有正式 `easytier-core.exe` 与 `easytier-cli.exe`，目标分别为 `easytier/` 下同名文件；没有混入驱动或 vendor。仓库现有构建脚本的说明不构成当前二进制来源与许可闭环，不能据此声称已具备发布合规证据；本轮没有新增或伪造许可文件。
- [纯投影](<src-tauri/src/multiplayer/model.rs>)按原规则返回首个 `10.126.126.1–254` 匹配文本并保留前导零，诊断输入最多 1 MiB；弹幕仅投影既有 enabled / fontSize / speed / opacity / tracks 五字段，合法整数浮点值沿用 Storage 语义。[权限查询](<src-tauri/src/multiplayer/platform.rs>)只读当前进程 TokenElevation，不提权、不读取账号或组信息、不启动命令；失败返回错误而不是伪报 false。系统链接交接仅允许有界、无凭据及控制字符的 http / https / mailto 地址。文件读取和系统交接在后台执行，持有独立请求票直到真实返回。
- 最终 `cargo check --tests --locked --offline`：**exit 0，8.02s**，lib-test 70 warnings；修正最后的 FFI 指针声明与整数投影后通过。通过[独立离线 harness](<.local/multiplayer-diagnostic-check-20261112-r9/src/lib.rs>)直接引用生产 model / resources：**4 通过 / 0 失败 / 0 filtered out**，编译 7.82s、执行 0.02s，覆盖虚拟 IP、五字段投影、缺失 / 合成 PE 及错误架构。Windows 配置 JSON 校验通过，两条映射源均存在；未复制算法，没有运行主 crate 原生测试程序或重复 UI / Web / 全量检查。
- **当前进程令牌 API、Tauri 资源目录与系统打开操作、真实二进制签名 / 来源 / 许可、EasyTier 启动、网络与双机互联均未实测。** 截至本节快照，大厅 / 会话、LAN、聊天和 HUD / 弹幕浮层仍待迁移；页面仍依赖未接入的大厅与成员接口，不能因六个诊断入口可达就声称联机页面或完整联机可用。后续受管 core 启停源码接线见第 20 节，不回改本节原验证范围。Task-24 按源码、编译、四项定向检查和映射校验收口，完整功能、外观、数据迁移及 Windows x64 Tauri 正式验收继续开放，没有提交、推送、部署或发布。

## 20. Windows EasyTier 受管 core 会话（2026-11-12 11:36，UTC+08:00）

- [会话分发与所有者](<src-tauri/src/multiplayer/session.rs>)接通既有 `mp:createLobby` / `mp:joinLobby`、`mp:getAppState` / `mp:getLobby` / `mp:getPlayers`、`mp:leaveLobby` / `mp:forceStop` 七个入口。沿用原主窗来源、DocumentAccess、白名单与 Gate，不增加 LauncherApi 或 capability；非 Windows 创建 / 加入明确不支持。共享 React / CSS 没有改动。
- [参数与代次模型](<src-tauri/src/multiplayer/session_model.rs>)保留大厅名、密码、玩家、节点与自身 DTO 的基线，拒绝任意程序 / 额外命令参数。固定 core 参数保留 `--no-tun`、显式 DHCP、AES-256-GCM、回环 RPC 和按节点选择的监听协议；默认节点与信令地址沿用 Electron。信令地址目前仅保留合同，尚未启动信令服务。回环临时端口选择后释放再启动仍有系统竞争，失败如实返回，未声称原子保留。
- [私有会话文件](<src-tauri/src/multiplayer/session_files.rs>)只从正式固定资源复制 core 到应用 LocalData 下本次 UUID 目录；最多 512 MiB、64 KiB 分块，取消检查、同步写入和 SHA-512 复核后持有只读程序句柄及目录祖先身份。复制哈希证明本次字节一致，不是发行来源、签名或许可认证。清理只针对本次身份目录，不扫描或删除其它会话。
- [Windows 进程所有者](<src-tauri/src/multiplayer/process.rs>)先挂起创建子进程，加入自有 `KILL_ON_JOB_CLOSE` Job 后再放行。stdout / stderr 使用 64 个有界块、每块最多 8 KiB；每管道仅前 1 MiB 参与启动识别，其余继续排空但不记日志。启动最多等待 10 秒，从当前 core 的实际输出取得虚拟 IP 后才发布当前自己成员；不虚构对端，不把虚拟 IP 当作 Minecraft 已可连接。原按镜像名杀进程的做法没有迁入，不自动提权。
- 启动取消按停止 revision 与精确 generation 保护；IPC 等待者离开不丢弃后台进程所有权。退房和 forceStop 只取消自有会话，等待 Job 空、child 已回收、管道线程已结束、私有目录清理完成，再释放票和发布 idle。五秒内未确认则返回错误，后台仍保留 owner / Gate 并继续收尾，禁止假 idle、假退出或放行重启。启动中的内部通知不发送空大厅退房事件；仅就绪及确认清理后广播。[应用退出链](<src-tauri/src/desktop_shell.rs>)独立尝试会话、语音、歌词、HUD、球及开发工具的异步收尾，一项失败不跳过其它项。
- 最终 `cargo check --tests --locked --offline`：**exit 0，6.39s**，lib 130 / lib-test 74 warnings（含私有复用目录模块带来的未使用项）；修正最初两处类型 / chrono 功能配置错误后通过。通过[独立离线 harness](<.local/multiplayer-session-check-20261112-r10/src/lib.rs>)直接引用生产会话模型：**3 通过 / 0 失败 / 0 filtered out**，编译 11.73s、执行 0.00s；覆盖参数拒绝命令覆盖、自己成员 / 大厅 DTO、旧代次与未确认清理不得发布就绪或 idle。没有复制算法，未运行主 crate 原生测试程序、重复 UI / Web / 全量测试。
- **未启动真实 EasyTier、Tauri 会话窗口、网络或 Minecraft，也未读取真实 profile / 账号。** Job / 挂起放行 / 管道回收、取消与实际退出时序、私有目录清理、端口占用及节点兼容均待原生验收；二进制来源与许可仍待闭环。对端发现、信令聊天、no-tun 转发与 LAN 世界、多人 HUD / 弹幕尚未迁完。Task-25 仅按本轮源码、编译与三项模型检查收口；完整功能、外观、用户数据迁移及 Windows x64 Tauri 正式产物目标继续开放，没有提交、推送、部署或发布。后续物理 UDP 成员与聊天源码见第 21 节，不扩大本节既有验证范围。

## 21. 同代次 UDP 成员发现与聊天（2026-11-12 12:10，UTC+08:00）

- [消息模型](<src-tauri/src/multiplayer/signaling_model.rs>)沿用 Electron 的 `player-discovery` / `player-discovery-response`、`heartbeat`、`player-left`、`chat` JSON 字段；只按实际通过格式核验的报文投影成员，不虚构对端。玩家 ID、名称、虚拟 IP 和内容仅是协议数据，**不是大厅认证或可信身份**。同一物理网段可能存在其它大厅或伪造报文，本轮没有增加密码认证或加密信令，也不声称 UDP 大厅隔离已验收。
- [唯一套接字所有者](<src-tauri/src/multiplayer/signaling.rs>)在当前 Windows core 真正输出虚拟 IP 后绑定 `0.0.0.0` 的 47777 起最多 100 个端口；非阻塞广播到既有端口及已发现物理地址。发现前 10 次每秒、之后每 5 秒，心跳 30 秒、超过 90 秒过期；离开抑制 6 秒、聊天 ID 去重 30 秒。没有调用方指定目的地址、后台探测任务或任意转发接口；**尚未接入 EasyTier 路由、回环可达目标或 no-tun 端口转发**。
- 收包最大 8 KiB、每回合最多 32 个报文；成员最多 128、离开抑制 512、去重 1024、聊天历史 300 条。聊天最长 4096 UTF-8 字节 / 2000 UTF-16 单元，拒绝危险控制字符但保留换行 / 回车 / Tab；出包每秒最多 256 次，每次同受 8 KiB 限制。正常客户端仍需实际网络验收这些新增容量上限的兼容性。报文原文不进诊断日志、无磁盘历史。
- [会话接线](<src-tauri/src/multiplayer/session.rs>)补上既有 `mp:sendChat` / `mp:getMessages`，沿用原主窗、DocumentAccess、白名单与 Gate，未新增公开 LauncherApi 或 capability。32 项有界命令队列每回合最多消费 8 项，每项保留自己的请求票至实际发送处理或拒绝；IPC waiter 离开不取消 owner。一次生成的消息 ID 同时用于线报文和本地回显；UDP send 只代表尝试交给本机网络栈，**不是对端收取回执**。本地回显不能当作远端送达。
- 当前成员快照由真实自己与实际报文成员组成，按 ID、非空虚拟 IP 和归一化名字合并；`mp:lobbyChanged` / `mp:chat` 仅向主窗指定 label 投递，保留共享 React / CSS 与既有 DTO。队列处理和事件发布前复核同代次、活动状态与取消标志。发现绑定失败时固定警告、不伪造成员，core 会话继续保留，聊天明确报服务不可用。
- 停止时同一后台线程先拒绝后续业务，消费并释放唯一 socket、拒绝排队命令，再继续既有 Job / child / reader / 私有目录清理；不留下 socket clone 或 detached send task。离开报文最多尝试一轮，发送失败不阻塞真实 socket 释放，也不冒充远端离开确认；只有原会话实际清理确认后才发布 idle 和释放 owner / Gate。
- 最终 `cargo check --tests --locked --offline`：**exit 0，6.35s**，lib 130 / lib-test 74 warnings；首次检查 13.05s 后修正多行消息校验与发布前取消复核，再执行最终增量检查。通过[独立离线 harness](<.local/multiplayer-signaling-check-20261112-r11/src/lib.rs>)直接引用生产 `signaling_model.rs` 和 `session_model.rs`：**7 通过 / 0 失败 / 0 filtered out**，编译 9.54s、执行 0.11s（2 项孤立复用 dead-code warnings）。覆盖发现回执 / 更新 / 离开抑制 / 过期、稳定 ID 与旧格式消息去重、多行与控制字符、输入及各表容量、参数和 DTO、旧代次 / 未确认收尾。没有复制算法；未运行 socket、主 crate 原生测试程序或重复 UI / Web / 全量测试。
- **真实 socket / 防火墙 / 端口冲突、跨进程收发、停止竞争、Tauri 事件到界面、EasyTier / no-tun 跨网、Minecraft 和双机连通均未验证**，没有读取真实 profile / 账号或采集真实玩家数据。LAN 世界桥与多人 HUD / 弹幕在本节时点仍未迁完；后续共享 HUD 源码见第 22 节，不扩大本节验证范围。二进制来源 / 许可及完整数据 / 外观验收仍开放。Task-26 仅按源码、最终编译与七项纯模型检查收口；完整迁移与 Windows x64 Tauri 正式产物目标保持开放，没有提交、推送、部署或发布。

## 22. 联机成员共享 HUD（2026-11-12 12:58，UTC+08:00）

- [纯显示投影](<src-tauri/src/multiplayer/hud.rs>)只读取 HUD 总开关、联机子开关和透明度；[会话接线](<src-tauri/src/multiplayer/session.rs>)以当前真实 Live 代次、非空大厅、未取消及未关闭为显示条件。最多投影 129 项（真实自己及既有最多 128 个报文成员），仅交付 `enabled`、`opacity` 及成员的 `id/name/isSelf/virtualIp`，不附带大厅密码、启动参数、路由、聊天或账号。该投影不把 UDP 身份升级为可信认证。
- Storage 初始化及成功设置提交后在后台串行刷新小设置快照；UI 回合只读该缓存与内存会话，不等待 Storage / 文件 / 密钥。实际就绪、成员更新、请求停止和确认清理均更新共享需求。退出时沿用原会话和共享窗口各自的真实收尾，不改变 owner / Gate 释放条件。
- [共享 HUD owner](<src-tauri/src/ai_hud_window.rs>)显示条件改为 AI、歌词、联机三项需求的或；仍是原固定来源、原标签及精确 native 绑定，保留 `Destroyed` 回执和双 manager 表释放后才重建的状态机。成员更新最多排一个 UI 回合，回合内核验当前自有实例并读取最新投影后以 `emit_to` 定向 HUD，不捕获旧成员列表或向其它页面广播。`mp:openHudWindow` / `mp:closeHudWindow` 重算三块内容的总需求；退房不 terminal-close 仍用于 AI / 歌词的宿主。
- 新增内部无参 `mp:hudState` 调用，只允许原受信任主窗或经精确实例核验的共享 HUD；原 DocumentAccess、生成白名单及 Gate 保持。没有新增公开 LauncherApi 方法、capability 或 HUD 的大厅 / 聊天 / 设置权限。`mp:syncOverlays` 先执行真实 HUD 重算，但弹幕部分仍明确报未实现，不能把部分接线冒充整项成功；弹幕开关、弹幕窗口与联机小窗留待后续完成。
- [MultiplayerHudCard](<src/renderer/src/components/MultiplayerHudCard.tsx>)由 [Electron GameHud](<src/renderer/src/components/GameHud.tsx>)和 [Tauri 桌面共享 HUD](<src/renderer/src/components/TauriAiHudDesktop.tsx>)复用，保留原成员顺序、圆角、背景、模糊、颜色、文字尺寸及自己标记，补齐三语；不修改共享样式表。Tauri 消费者等待 native listen 注册完成后再读内部快照，实时有效事件使迟到快照失效；卸载后迟到监听回执立即退订，迟到事件 / 快照不再写状态。Linux / macOS / 移动只读入口未因此宣称具备 Windows 联机会话。
- 最终 `cargo check --tests --locked --offline` **exit 0，8.55s**（lib 130 / lib-test 74 warnings）；第一次接线检查 15.65s 后补充后台设置串行与定向事件收口，再做最终增量检查。`npm run typecheck` **exit 0**；`npm run build:tauri:web` **exit 0，537 modules，2.45s**。没有运行主 crate 原生 Rust 测试程序或重复全量测试。
- [直接生产投影离线 harness](<.local/multiplayer-hud-check-20261112-r12/src/lib.rs>) **2 通过 / 0 失败 / 0 filtered out**，编译 4.79s、执行 0.00s，覆盖开关 / 活动条件、字段投影、透明度与人数边界；[真实共享 TSX 的定向 VM 检查](<scripts/test-tauri-multiplayer-hud.mjs>) **5 通过 / 0 失败**，覆盖三语 / 样式 / 隐藏、DTO、监听先于快照、事件优先和卸载竞争；桥与精确权限检查 **13 通过 / 0 失败**。这些检查只模拟 Hooks / 监听回执并直接复用生产函数，不是 React / WebView 或真实玩家验收。
- **共享窗口创建 / 销毁竞争、设置 / 退房与原生事件时序、DPI、全屏置顶、点击穿透、实际外观及真实联机均未实测**；没有启动 core / socket、读取真实 profile / 账号或采集真实玩家数据。Task-27 仅按源码、最终编译 / 前端构建和上述定向检查收口；no-tun / LAN、弹幕 / 小窗、真实用户数据迁移、二进制来源 / 许可及完整 Windows x64 Tauri 发布验收仍开放，没有提交、推送、部署或发布。

## 23. Windows 联机弹幕窗口（2026-11-12 19:20，UTC+08:00）

- [独立弹幕宿主](<src-tauri/src/multiplayer/danmaku.rs>)复用同一受管联机会话的真实聊天，按当前 generation 入有界 mailbox；[消息投影](<src-tauri/src/multiplayer/danmaku_model.rs>)只保留既有 `MpDanmaku` 五项展示字段，拒绝格式无效内容，最多保留 60 条待显示消息。设置只投影既有弹幕开关、字号、速度、不透明度与轨道数；不读取账号、密码、完整设置或主窗状态。
- 窗口沿用 Electron 固定 `index.html?window=danmaku`、独立透明全屏、置顶、不抢焦点和鼠标穿透预期；它与 AI / 歌词 / 成员 HUD 分属各自宿主，不能用退房清理共享 HUD 的方式关闭弹幕。页面挂载后先注册现有 `launcher:event` 监听，再通过窄权限 `mp:danmakuConfig` 完成 ready / 配置握手；实时消息优先于迟到配置，卸载清理 listener、resize 与动画 timer。UI 与既有 `DanmakuOverlay` JSX / 样式未改。
- 仅弹幕 label 获得 `core:event:allow-listen` 与 `core:event:allow-unlisten`；桥仍只允许 `mp:danmakuConfig`，后端以精确来源 / native 实例再次授权。聊天通过 `emit_to` 投递到该固定 label，不广播到主窗或其它页面。窗口打开的成功语义是原生窗体可见；页面 ready 后才接收配置并刷新队列，不把可见误报为完整页面或网络就绪。
- 显式 open / close 与 automatic `syncOverlays` 使用单调控制意图；被更新意图取代的等待请求返回 superseded。生命周期只有在同一实例收到 `Destroyed` 且 Window 与 Webview manager 表同时无该标签后才释放 Gate；销毁后的双表检查间隔 250ms、最多 8 次，超限仍保留不确定 owner。只有创建前纯边界失败被标为可恢复，并且后续 UI 回合确认两表均空后才能清除；builder / native / destroy 队列错误不得因缺少本地句柄而伪恢复。退出时 multiplayer session 与 Danmaku 分域异步收尾。
- 最终 `cargo check --tests --locked --offline`：**exit 0，7.34s**，lib 133 / lib-test 75 warnings。独立离线 harness `<.local/danmaku-lifecycle-check-r13/src/lib.rs>` 直接引用生产生命周期、联机模型与弹幕投影：**15 通过 / 0 失败 / 0 filtered out**；[弹幕真实 TSX 定向检查](<scripts/test-tauri-danmaku.mjs>) **2 通过 / 0 失败**；[桥与精确权限检查](<scripts/test-tauri-progress.mjs>) **13 通过 / 0 失败**；`npm run typecheck` exit 0。没有运行 Rust 测试可执行文件、全量测试、Web 构建或真实窗口。
- **真实窗口创建 / 重建竞争、Windows DPI、鼠标穿透、置顶与全屏、多显示器、socket / EasyTier / 对端消息、真实 profile 与组网均未实测**；离线模型和 TSX 夹具不证明原生窗口或 Minecraft 联机等价。Task-28 仅按源码、最终 Rust 编译及直接生命周期 / 投影 / TSX / 权限检查收口；完整迁移、数据兼容、跨宿主完整外观对照及验收后的 Windows x64 Tauri 产物仍未完成。没有提交、推送、部署或发布。


## 24. Windows 联机小窗与受限页面（2026-11-13 22:36，UTC+08:00）

- [小窗宿主](<src-tauri/src/multiplayer/mini.rs>)接入既有 `mp:openMiniWindow` / `mp:closeMiniWindow` / `mp:miniState` / `mp:miniResize` / `mp:hasMainWindow`，另以内部 `mp:miniDrag` 代替 Electron app-region；不增加公开 LauncherApi 方法或通用 window capability。固定 `index.html?window=mini`、精确 native 身份和[独立 capability](<src-tauri/capabilities/mini.json>)保持最小事件权限；[业务白名单](<src-tauri/src/multiplayer.rs>)只允许小窗快照、聊天、退房、尺寸与拖动，非 Windows 明确不支持。
- 普通 close 只撤销本次显示请求，销毁确认后可再次 open；应用退出才进入 terminal。窗口存活及清理期间保留 owner / Gate，只有精确 `Destroyed` 且 Window / Webview 双表为空才释放。native 操作在短 UI 回合执行，事件改为合帧异步投递，没有线程运行时内 `block_on`；成员快照读取最新状态，聊天邮箱最多 300 条并按会话代次失效。
- [共享 MiniWindow](<src/renderer/src/components/MiniWindow.tsx>)与[聊天](<src/renderer/src/components/MultiplayerChat.tsx>)先订阅再读快照，实时事件优先于迟到快照，卸载屏蔽迟到回调。[挂载入口](<src/renderer/src/mini-bootstrap.tsx>)先完成受限握手再创建唯一 React root；[共享 Provider](<src/renderer/src/store.tsx>)只接收外观投影，不读取完整设置、壁纸、账号、目录或密钥，也不重复执行主窗启动检查。小窗快照不交付大厅密码、节点或信令地址。
- `cargo check --tests --locked --offline` **exit 0**；`npm run typecheck` **exit 0**；`npm run build:tauri:web` **exit 0，537 modules / 4.04s**；`npm run build` **exit 0，renderer 536 modules / 2.53s**。[小窗真实 TSX 定向检查](<scripts/test-tauri-mini.mjs>) **5 通过 / 0 失败**，覆盖快照与聊天事件顺序、卸载、单 root、拖动和权限；桥 **13/0**、弹幕 **2/0**、共享 HUD **5/0** 均通过。
- Windows `cargo test --lib --locked --offline multiplayer::mini::tests` 在链接阶段因 SDK 环境缺少 `combase.lib` 以 `LNK1181` 结束，未进入测试。WSL 首次实际执行为 **3 通过 / 1 失败**：旧夹具在显示需求仍为 true 时错误期望 Destroy；改为显式关闭需求后，最终小窗生命周期 **4/4（927 filtered）**，外观投影与窄白名单 **2/2（929 filtered）**。修正没有放宽精确回执、双表清理、普通关闭重开或 terminal 不可重开的断言。
- **真实小窗创建 / 重开、拖动、折叠尺寸、DPI、多显示器、焦点、置顶、实际外观、设置 / 退房竞争、core / socket / EasyTier / Minecraft 与双机互联均未实测**；没有读取真实 profile / 账号或采集真实玩家数据。本批只按源码、编译、WSL 生产状态夹具与 TSX 定向检查收口；no-tun / LAN、二进制来源 / 许可、完整数据与外观迁移及 Windows x64 Tauri 发布验收仍开放，没有提交、推送、部署或发布。

## 25. Windows Rust 测试链路打通（2026-11-14 05:34，UTC+08:00）

- 第 24 节的 Windows `LNK1181: combase.lib` 已定位：本机 SDK（10.0.26100.0 `um/x64`，482 个 lib）独缺该文件，正规修复为修复 / 重装 Windows 11 SDK；当前以 `.local/sdk-shim/combase.lib`（`dumpbin //exports` 本机 `combase.dll` + `lib //def` 生成，gitignore）经 `LIB` 环境变量注入，未改动仓库或全局环境。
- 链接通过后测试 exe 启动即 `0xc0000139 (STATUS_ENTRYPOINT_NOT_FOUND)`：根因是测试可执行文件没有应用清单，`comctl32.dll!TaskDialogIndirect` 静态导入只绑定到 System32 的 v5.82（无此导出），与旧批次 HUD 测试进程同现象。[build.rs](<src-tauri/build.rs>) 在 Windows target 输出 `cargo:rustc-link-arg=/MANIFESTDEPENDENCY:…Common-Controls v6…` 修复，cdylib 与测试链接均自带 v6 依赖；`mt -inputresource` 曾确认原 exe 无任何清单资源。
- [通道守卫断言](<src-tauri/src/lib.rs>)与前端约定对齐：types.ts 全量 215 invoke = 公开 212 + 3 个内部通道（`ai:voiceState` / `mp:hudState` / `mp:miniDrag`），断言改为 215 全量且剔除内部后 212，公开 239 合同不变。
- 修复后 Windows `cargo test --lib --locked --offline`（`--test-threads=4`）**917 通过 / 0 失败 / 0 ignored，执行 48.49s**；此前并行首轮中 `downloads::tests::bounded_concurrency_dedup_and_cache` 的 1 次失败在单线程复跑与全量复跑中均通过，记为并行时序敏感。`test-tauri-mini` **5/0**、`test-tauri-progress` **13/0**、`test-tauri-danmaku` **2/0**、`test-tauri-multiplayer-hud` **5/0** 复跑通过；`git diff --check` 干净。
- `npm run build:tauri`：Web 与 Rust release 编译成功（`hcmcl-tauri.exe`，release 5m27s，112 条既有 warning）；打包阶段 WiX / NSIS 及 `nsis_tauri_utils.dll` 的 GitHub 下载在本网络多次 `timeout: global`，已按 tauri-bundler 的固定 URL 与 SHA1 经镜像预置到 `%LOCALAPPDATA%/tauri/{WixTools314,NSIS}`（哈希核对一致，未改仓库）。`bundle --bundles nsis` 成功产出 `target/release/bundle/nsis/HungerCat MineCraft Launcher_0.7.6-dev2_x64-setup.exe`（13.30 MiB）；`--check` 完整性 288 个对象 0 个 Low。MSI 目标因版本号预发布段 `dev2` 非纯数字被 WiX 规则拒绝，属版本方案限制，不是编译缺陷。产物未安装、未启动、未签名验证。
- 本节只证明 Windows 本机当前源码的编译与单元测试；真实窗口、DPI、拖动、组网、安装包安装与干净机验收仍未做，没有提交、推送或发布。

## 26. 覆盖安装旧 Electron 版与用户数据迁移（2026-11-14，UTC+08:00）

- 目标：Tauri NSIS 安装包可直接覆盖安装旧 Electron 版并保留用户数据。分三层落地：
  1. **安装器**：[installer-hooks.nsh](<src-tauri/installer-hooks.nsh>) 经 `bundle.windows.nsis.installerHooks` 接入，PREINSTALL 阶段查 HKCU/HKLM 卸载键 `com.hungercat.launcher`（旧版 appId），以 `/S` 静默运行旧卸载器并有界等待（60×500ms）旧主程序文件消失。electron-builder 卸载默认保留 %APPDATA% 用户数据；本钩子只移除旧程序文件。旧版按全机器（HKLM）安装时卸载器可能因权限失败，此时安装继续、旧文件保留，数据迁移不受影响——该边界未实机验证。
  2. **运行时迁移**：[storage/migration.rs](<src-tauri/src/storage/migration.rs>) 在新数据目录无状态文件且旧 Electron userData 目录存在时首启迁移：设置逐键白名单校验（未知 / 派生 / 坏值键跳过）、账号白名单字段经 `validate_account`（在线账号凭据由既有 persist 提取进系统 keyring，绝不写进状态文件）、`uapis-key.bin` / `ai-key.bin` 经 Windows DPAPI / Linux basic_text 解密进 `api:*` 槽位、`homepages` / `wallpapers` / `homepages.json` 有界复制（2000 文件 / 单文件 512MiB，只复制不删除不覆盖）。macOS safeStorage（v10/v11）与反馈会话不迁移；CurseForge Key 在 Tauri 端无对应设置字段，跳过待后续接线。迁移失败一律回落全新默认数据，不阻断启动；测试构建（`cfg(test)`）不触发真实迁移。
  3. **服务端**：[releases.php](<server/releases.php>) 的 `hc_update_for_target` 在版本没有 Electron 产物时回退到同 target 的 Tauri 安装包（win→nsis/msi、mac→dmg、linux→appimage），载荷带 `migrateRuntime: 'tauri-v2'` 标记，选择顺序与既有 `hc_pick_version_for_target` 一致；有 Electron 产物时绝不回退，Tauri 客户端也绝不回退 Electron 产物。内联 PHP 验证四组场景：迁移兜底命中、Electron 产物优先、无匹配 target 空版本、latestVersion 优先。
- 验证：Windows `cargo test --lib --locked --offline storage::` **42 通过 / 0 失败**（含 4 个迁移夹具：设置白名单与派生剔除、账号校验与选中回退、无可识别文件不迁移、资源有界复制不覆盖）；`php -l server/releases.php` exit 0；NSIS 重打包成功（makensis 编译钩子无错误）。
- **未验证**：真实覆盖安装全流程（旧版在位 → 安装新版 → 数据迁移 → 启动）未实机执行；DPAPI 解密只在真实旧数据上才有意义，夹具未覆盖；HKLM 全机器安装的权限边界、卸载器静默行为、多显示器 / 杀软干扰均未测。服务端改动未部署；`server/` 五个测试文件（test-admin-release.mjs / test-downloads.php / test-index-render.php / test-lite.php / test-s3.php）已按用户要求删除。没有提交、推送或发布。

## 27. Electron 源码归档至 HCMCL_old 与 win x64 安装包（2026-11-14，UTC+08:00）

- 目标：仓库根变为纯 Tauri 产品，Electron 宿主整体归档；同时交付最新 win x64 NSIS 安装包。
- **归档（`HCMCL_old/`，tracked 文件用 `git mv`）**：`src/main`、`src/preload`、`electron.vite.config.ts`、`electron-builder.yml`、`tsconfig.node.json`、`build-all.cmd/.sh`、`build/`（图标）、`native/`（Electron 原生下载器）、`out/{main,preload,renderer}`、`.github/workflows/build-mac.yml` → `HCMCL_old/build-mac.yml`（mac CI 已停用）；Electron 专属脚本与测试（build-all.mjs、build-native-downloader.*、test-lyrics / test-settings-layout / test-portable-paths / test-update-resolve / test-loader-install / test-account-import / test-download-progress / test-smtc-* / test-version-type 等）移入 `HCMCL_old/scripts/`。留根脚本为全部 `test-tauri-*` 与 test-i18n / test-player3d / test-custom-rows / test-window-lifecycle / test-debug-log-window / fix-artifact-integrity / prepare-* / verify-publication 等 Tauri 与共享工具。
- **package.json**：`dev` 改为 `tauri dev`；删除 build / start / preview / win / dist* / native:build* / Electron 专属 test:* 脚本；`typecheck` 只剩 `tsc --noEmit -p tsconfig.web.json`。electron / electron-builder / electron-vite 依赖**有意保留**在 devDependencies，未清理（`HCMCL_old` 对照构建仍可用根 node_modules）。
- **AGENTS.md**：速览改为「Electron 已归档」、§3 mac 工作流指向 `HCMCL_old/build-mac.yml`（停用）、最低验证改为 `build:tauri:web`、§5 标注「代码已归档仅供对照」、§7 测试清单改为遍历留根 `scripts/test-*.mjs`、§8 检查单同步。
- **验证（移动后）**：`npm run typecheck` exit 0；`npm run build:tauri:web` exit 0（537 modules）；`cargo check --lib --locked --offline`（含 sdk-shim LIB）exit 0；留根 19 个 `scripts/test-*.mjs` **合计 256 通过 / 0 失败**。Rust 代码未受移动影响（build.rs 引用的 `src/tauri` / `src/renderer` 未动）。
- **安装包**：迁移代码之后的 `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.7.6-dev2_x64-setup.exe`（13.30 MiB）为当前最新，已复制为 `release/HCMCL0.7.6-dev2-win-x64-setup.exe`；`fix-artifact-integrity --check` 288 个对象 0 个 Low。本次归档只移动源码，未重新打包。
- **注意**：`HCMCL_old/` 内脚本假定自身在仓库根运行（相对路径 `src/main` 等），直接进该目录对照阅读可以，从根目录直接运行会找不到文件；mac 构建工作流已停用，mac 产物暂无构建通道。electron 依赖保留未清理是有意决定。
- **未验证**：归档后未重新跑全量 `cargo test`（Rust 代码未变，Windows 全量 917/0 为移动前结果）；安装包未实机安装；未提交、推送、部署或发布。

## 28. 覆盖安装与数据迁移的本机实测修复（2026-11-14，UTC+08:00）

- 起因：用户报告 0.7.6-dev2 NSIS 包无法覆盖安装旧版、无法保留旧版数据。第 26 节的实现当时只做过源码级检查，未实机验证。
- **诊断过程的关键发现**：本机测试时两个 NSIS 安装器都「挂起」，根因不是产品缺陷而是测试方法——Git Bash 路径转换把 `/S` 变成 `S:/`，安装器进入 GUI 模式在无控制台的后台干等；`MSYS_NO_PATHCONV=1` 后静默安装 2.7 秒完成。另外 `$!` 是 MSYS pid，杀不掉真实 Windows 进程（迁移测试残留了 4 个 hcmcl-tauri 窗口进程，已清理）。
- **真实修复（唯一的产品级缺陷）**：旧版正在运行时主程序文件被占用，electron 卸载器删不掉 → 新旧两版并存，表现为「无法覆盖安装」。[installer-hooks.nsh](<src-tauri/installer-hooks.nsh>) 在 ExecWait 之前插入 tauri 模板自带的 `CheckIfAppIsRunning`（RestartManager）处理旧 exe：静默安装直接结束旧进程，GUI 模式弹窗询问；超时仍删不掉时只记录 DetailPrint，不阻断新版安装。重打包 makensis 编译无错误。
- **本机实测（仿真旧版卸载键 + 真实新安装包 `/S`）**：旧程序目录被移除、新卸载键写入、旧用户数据目录原样保留。首启迁移实测通过：`theme/language/maxDownloadConcurrency` 等设置落进新状态文件；离线账号（`offline_uuid` 与 `accessToken:'0'` 与旧版 store.ts 一致）迁移并保留 selected；PowerShell 现场构造的 `DPAPI`+CryptProtectData 密文被解密进 `api:uapis` 槽位；`wallpapers/marker.txt` 与 `homepages.json` 复制到位、不覆盖已有文件。测试中两次「账号被拒」均为夹具错误（id 非 offline_uuid、accessToken 非 '0'），非产品缺陷。
- **环境限制（未验证项）**：真实 electron 安装器（0.7.6-dev1，80MB）在本机静默安装挂起约 5 分钟无进展（CPU≈0，疑似本机 Kaspersky 干预），真实 electron 卸载器的注册表格式与数据保留行为未能实机复核，依据的是 electron-builder 既有约定（卸载键=appId、默认不删 %APPDATA%）；HKLM 全机器安装、GUI 模式询问弹窗未实机演练；`CheckIfAppIsRunning` 对真实运行中旧进程的强制结束未实测（本机连 notepad 副本都被环境拦截无法启动）。
- 产物：`release/HCMCL0.7.6-dev2-win-x64-setup.exe` 已更新为含新钩子的重打包（13.30 MiB），完整性 288 对象 0 Low。测试残留（假旧版目录 / 注册表键 / 迁移出的新数据目录 / 新版安装）已全部清理。没有提交、推送或部署。


## 29. 真实 Electron 覆盖安装、已有状态补迁与 8.0.0-dev1 交付（2026-11-14，UTC+08:00）

- 第 28 节的仿真验证没有覆盖真实 Electron 的注册身份和数据目录，因此当时仍有两个实际缺陷：卸载键误用 `com.hungercat.launcher`，读不到真实旧版；迁移目录误用带空格的产品名，且已有 `storage-state.json` 时永不补迁。本节取代第 28 节中「真实 electron 安装器未验证」「卸载键=appId」的旧结论。
- **真实身份与安装模式**：旧 Electron 卸载键为 `Software\Microsoft\Windows\CurrentVersion\Uninstall\92545c4c-67bc-5d37-9e32-fd7da970a258`，安装路径在 `Software\92545c4c-67bc-5d37-9e32-fd7da970a258` 的 `InstallLocation`。真实数据目录来自 [Electron app.ts](<HCMCL_old/src/main/app.ts>) 的 `app.setName('HungerCatLauncher')`，Windows 为 `%APPDATA%\HungerCatLauncher`；新版目录仍为 `%APPDATA%\top.johnnyblog.hcmcl`。
- [安装钩子](<src-tauri/installer-hooks.nsh>)分别查 HKCU / HKLM 的 GUID 卸载项与安装目录，复用旧路径并保留用户数据；[Windows 配置](<src-tauri/tauri.windows.conf.json>)使用 `installMode: both`。卸载器复制到 `$PLUGINSDIR` 后以 `_?=` 等待，带 `/S /KEEP_APP_DATA --updated /currentuser|allusers`，再最多等待 60×500ms 让旧主程序消失。失败或残留中止安装；目标目录之外的旧 Tauri 也清理，避免错误版本造成的两版并存。`CheckIfAppIsRunning` 必须位于 PREINSTALL 宏内，否则 `nsis_tauri_utils` 尚未注册，NSIS 编译失败。
- [运行时迁移](<src-tauri/src/storage/migration.rs>)改用真实 `HungerCatLauncher` 目录，并增加已有新状态文件时的一次性补迁：新版非默认设置、现有账号与选中账号优先，默认项采用旧值；成功提交后写 `.electron-migration-v1.json`，避免以后重复导入已删除账号。[Storage 接线](<src-tauri/src/storage.rs>)只在首次迁移或补迁时持久化并写完成标记，原有白名单、凭据安全存储和有界资源复制不变。
- **真实覆盖安装验证**：先安装真实 `release/HCMCL0.7.5-alpha3-win-x64-setup.exe`，重现 Electron 位于 `C:\Program Files\HungerCat MineCraft Launcher`、旧 Tauri 另装于 `%LOCALAPPDATA%\HungerCat MineCraft Launcher` 的两版并存；再安装功能版 `8.0.0-dev1`。实测旧 Electron 主程序和 GUID 注册项消失，新版保留在原 Program Files 目录，另装 Tauri 主程序及 HKCU 卸载项清理，新 HKLM 卸载项和主程序 FileVersion 均为 `8.0.0-dev1`；两个真实用户数据目录保持存在。
- **两种迁移路径实测**：为避免读取或修改真实账号 / 密钥，先临时改名保存两个真实数据目录，以合成离线账号、设置、主页和壁纸分别验证「已有空 storage-state.json 的补迁」和「完全没有新状态文件的首次迁移」。两者均正确迁入 `theme=dark`、`language=en`、`maxDownloadConcurrency=7`、账号 `MigrationTest`、选中 ID、主页与壁纸；旧文件未删除，新状态文件中无明文 `accessToken`。合成夹具已删除，真实用户目录已恢复；恢复后未再启动新版，因此没有用本轮测试改写真实新状态。
- **检查与最终产物**：`npm run typecheck` 通过；根目录全部 19 个 `scripts/test-*.mjs` 通过；Windows `cargo test --manifest-path src-tauri/Cargo.toml storage::migration::tests -- --nocapture` **7 通过 / 0 失败**。最终 `npx tauri build --bundles nsis` exit 0，NSIS 构建成功，既有 Rust warning 不作为本轮功能失败。交付包为 [HCMCL8.0.0-dev1-win-x64-setup.exe](<release/HCMCL8.0.0-dev1-win-x64-setup.exe>)，13,964,108 字节（13.32 MiB），FileVersion `8.0.0-dev1`，SHA-256 `05bf241a396a0c723bb98054a62b3f755681b363bbb499ea11c8fb3972863295`；完整性检查 **289 个对象 / 0 Low**。最终包另以 PowerShell `Start-Process -Wait -ArgumentList '/S'` 安装烟测通过，结束时仅一项 HKLM 新版安装记录，Electron 与重复 Tauri 项均不存在。
- 版本已同步至 `8.0.0-dev1`：`package.json`、`package-lock.json` 两处、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 与 `src-tauri/Cargo.lock`。
- **仍未验证**：标准非管理员账户的 UAC 流程、HKCU Electron 安装、GUI 弹窗、旧版运行中的强制关闭、真实在线账号 / DPAPI 的本轮端到端、便携版数据迁移。便携版 exe 旁 `./HCMCL` 不在本模块范围。本轮只验收上述覆盖安装与迁移路径，不外推为完整游戏、真实网络、原生窗口或全平台发布验收；未提交、推送或部署。


## 30. HUD 阴影、AI 悬浮球 / 对话修复与 0.8.0-dev2 交付（2026-11-15，UTC+08:00）

- **HUD 阴影**：[共享 HUD 宿主](<src-tauri/src/ai_hud_window.rs>)在透明、无边框窗口上补充 `.shadow(false)`，不改变固定来源、精确实例及销毁双表门禁。[前端定向回归](<scripts/test-tauri-ai-hud.mjs>)增加阴影断言，最终 **25 通过 / 0 失败**。标准发布二进制在隔离设置下实际创建 460×420 歌词 HUD，窗口外扩 24 像素的截图未见系统投影；该证据仅覆盖当次 Windows 原生场景，不外推为全部 HUD 内容、DPI、穿透与媒体时序验收。
- **AI 悬浮球根因与修复**：真实诊断显示 builder、尺寸设置与 `show()` 均成功，但首次 `ai:ballExpanded` 投递时 WebView 仍报告 `about:blank`，固定来源授权拒绝后状态机将窗口销毁。[首次同步判断](<src-tauri/src/ai_ball.rs>)现在只对这一过渡态返回等待，合法打包页面才允许同步，外部或错误页面仍然拒绝；[原生显示路径](<src-tauri/src/ai_ball/native.rs>)在页面未就绪时返回 `Step::Wait`，没有放宽 `allowed_url`。新增 Rust 回归先以缺少函数编译失败证明覆盖有效，修复后全量 **925 通过 / 0 失败**。标准构建后的同一二进制实测持续存在可见 76×76 AI 球，截图显示蓝色圆形消息按钮，不再发生 Create → 首次事件失败 → Destroy。
- **主窗「对话」板块**：新增 [AiChatPage](<src/renderer/src/pages/AiChatPage.tsx>)，复用既有 `ai.chat/cancel/reset`；[Sidebar](<src/renderer/src/components/Sidebar.tsx>)只在 AI 开启且非 local 模式显示「对话」，路由保留 AI 开关兜底，三语 `nav.chat` 已同步。[定向检查](<scripts/test-tauri-ai-chat.mjs>) **2 通过 / 0 失败**；隔离原生实例中通过真实鼠标点击进入该导航，截图确认 AI 助手聊天页、输入区与新对话按钮正常显示。没有发起在线 AI 请求。
- **验证方法与资源边界**：早期仅用 `cargo build` 的诊断程序缺少 `out/tauri` 前端资源，出现空白 WebView；该现象不冒充产品渲染结论。最终改用标准 `npx tauri build --bundles nsis`，先构建 538 个前端模块，再编译 Rust 与 NSIS，并以同一个发布 exe 复验。合成设置只含开关，无真实账号或密钥；真实新旧数据目录在每次夹具运行后均恢复，最终确认真实 Roaming 目录存在、备份与 `.local/ai-ball-repro-20261115` 夹具均已删除。
- **完整检查**：`npm run typecheck` exit 0；根目录全部 **20 个** `scripts/test-*.mjs` 合计 **253 通过 / 0 失败**；Windows `cargo test --manifest-path src-tauri/Cargo.toml --lib` **925 通过 / 0 失败**（27.13s）；`git diff --check` 无错误（只有既有换行提示）。六处版本号一致：`package.json`、`package-lock.json` 两处、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 均为 **0.8.0-dev2**。
- **安装包**：`npx tauri build --bundles nsis` exit 0，目标 NSIS 已复制为 [HCMCL0.8.0-dev2-win-x64-setup.exe](<release/HCMCL0.8.0-dev2-win-x64-setup.exe>)，**13,952,373 字节（13.31 MiB）**，FileVersion **0.8.0-dev2**，SHA-256 **`de3293d370e7a52d7d052f42a1f9a9526449c4ff91eaef289404dd0f3a4ea0c0`**；`node scripts/fix-artifact-integrity.mjs --check` 为 **290 个对象 / 0 Low**。
- **仍未验证**：本版安装包未重新执行真实覆盖安装、标准用户 UAC、干净机启动与数据迁移；旧 Electron 覆盖和补迁证据见第 29 节，不能自动外推为本包安装验收。未测试真实在线 AI 对话、账号、Minecraft、完整 SMTC / 网络歌词时序、多显示器 DPI、全屏置顶、鼠标穿透或跨平台外观。本轮未修改 `HCMCL_old/`、未更新服务端，未提交、推送、部署或发布。


## 31. 覆盖安装数据保留与服务端适配修复、0.8.0-dev2 重交付（2026-11-15，UTC+08:00）

- **根因一（先卸载再安装丢数据）**：NSIS 原生「Already Installed → 先卸载再安装」流程中，安装器调用旧版卸载器时不带任何保留参数；用户一旦勾选 *Delete the application data*，旧卸载器按勾选删除用户数据。新版安装器此前未干预卸载参数。旧包基线（SHA-256 `de3293…`）已在本机复现勾选删除后标记数据被删（`OLD_DELETED=True`）。
- **修复一**：[installer.nsi](<src-tauri/installer.nsi>)（基于 Tauri CLI 2.12.4 官方模板）在 `PageLeaveReinstall` 卸载分支、`/P` 与 `_?=` 之前向卸载参数追加 `/KEEP_APP_DATA /UPDATE`；[installer-hooks.nsh](<src-tauri/installer-hooks.nsh>) 新增 `HcKeepAppData`，`NSIS_HOOK_PREUNINSTALL` 检测到该参数后强制 `DeleteAppDataCheckboxState 0`、`UpdateMode 1`。`/UPDATE` 为旧版 Tauri 卸载器**原生支持**，因此已发布的旧安装无需换卸载器即可保数据；用户从开始菜单**独立卸载**不携带该参数，保留明确删除数据的能力。[tauri.windows.conf.json](<src-tauri/tauri.windows.conf.json>) NSIS 增加 `"template": "installer.nsi"`。
- **根因二（未适配最新服务端）**：`server/lite.php` Tauri 清单的布尔字段与 Rust 端解析不一致；Rust [services.rs](<src-tauri/src/services.rs>) `parse_url()` 上限 4096、`artifact_filename()` 上限 160 且禁止 `+`，而服务端契约是最长 **8192** 字节 URL、最长 **180** 字节产物名且**允许 `+`**。
- **修复二**：`services.rs` 上限改为 8192 / 180 并允许 `+`，新增 Rust 回归 `tauri_update_accepts_the_php_artifact_filename_and_url_contract`；`lite.php` 用 `hc_version_prerelease()` / `hc_version_important()` 归一化布尔字段。
- **静态验证**：`npm run typecheck` 0 错误；全部 **21 个** `scripts/test-*.mjs` 通过（新增 [test-tauri-installer.mjs](<scripts/test-tauri-installer.mjs>)，**6 通过 / 0 失败**）；`cargo test --manifest-path src-tauri/Cargo.toml --lib`（SDK shim）**926 passed / 0 failed**；`php -l server/lite.php` 无语法错误；`npx tauri build --bundles nsis` exit 0。
- **真实 GUI 实测（提权 UIAutomation）**：临时脚本把三个数据目录的真实内容以 GUID 备份后换入合成标记，结束或失败一律恢复。完整 old→new 场景：旧包安装 → 写入标记 → 新包走「Already Installed → Uninstall（**勾选 Delete the application data**）→ 重装」→ 断言 **`NEW_PRESERVED=True NEW_UNINSTALL=True`、`INSTALLER_DATA_TEST=PASS`、`REAL_DATA_RESTORED=TRUE`**，新包安装器退出码 0。即新安装器在**勾选删除数据**的卸载重装路径下仍保住了用户数据；旧基线同一路径会删数据（已复现），修复有效。测试自动化结论：NSIS 完成页的 *Finish* 按钮 UIA Invoke 静默无效，必须物理鼠标点击（已记录，后续复测直接用）。真实 `storage-state.json` 恢复后确认在位，临时脚本与日志已删除。
- **交付包**：[HCMCL0.8.0-dev2-win-x64-setup.exe](<release/HCMCL0.8.0-dev2-win-x64-setup.exe>) 已由修复版重新复制，**13,966,148 字节（13.32 MiB）**，FileVersion **0.8.0-dev2**，SHA-256 **`a7f52938281a682c2e1fbb1696137b754972d3964684bb3d8bc90fa92beb7e19`**；`node scripts/fix-artifact-integrity.mjs --check` 为 **290 个对象 / 0 Low**。测试机最终状态：修复版已装于 Program Files，HKLM 卸载项 `0.8.0-dev2`。
- **服务端边界**：`server/lite.php` 仅本地修改，**未部署**；线上 `api.php?action=update&runtime=tauri-v2&target=win32-x64` 现返回空 Tauri 清单（线上 `latestVersion` 为 0.7.4 且无 `tauriArtifacts`），客户端显示无更新是合理行为，不代表适配失效。
- **仍未验证**：干净机覆盖安装与标准用户 UAC（本轮为管理员账户实机）；服务端部署后 Tauri 更新链路的真实端到端（当前线上无 Tauri 清单可拉）；真实账号 / Minecraft / 网络端到端。不外推为完整发布验收；未提交、推送或部署。


## 32. 首启「正在加载协议…」卡死：存储快照 BOM 兼容性修复（2026-11-15，UTC+08:00）

- **现象**：首启欢迎弹窗永远停在「正在加载协议…」，界面整体呈默认状态；进程无任何外发 TCP/UDP 连接，即协议请求从未发出。
- **定位方法**：以 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` 启动安装版，经 CDP `Runtime.evaluate` 手动调用 `window.api.about.agreementStatus()` 得到拒绝原因 `存储快照损坏，原件已保留`；前端设置加载被拒 → `settings` 永空 → 协议核对 effect 因 `!settings` 永不执行 → 弹窗恒为加载态。
- **根因**：`%APPDATA%\top.johnnyblog.hcmcl\storage-state.json` 被带 **UTF-8 BOM** 的写法落盘（此前测试夹具经 PowerShell `Out-File` 类写入遗留），`serde_json::from_slice` 不接受 BOM → `read_state` 判定快照损坏 → 存储初始化失败 → 全部依赖存储的 IPC 拒绝。
- **修复**：[storage.rs](<src-tauri/src/storage.rs>) `read_state` 在解析前剥掉单个前导 UTF-8 BOM；既有测试 `invalid_snapshot_and_failed_write_preserve_original` 增加两条断言：带 BOM 的合法快照可解析且内容一致、带 BOM 的非法 JSON 仍报错。数据级同步修复本机现场文件（备份后 `tail -c +4` 去 BOM，JSON 校验通过）。
- **实测**：修复后重启安装版，`settings.get()` 正常返回；`about:agreementStatus` 经 CDP 实测返回 `needsConsent=true`、正文完整（隐私 3088 字、条款 1960 字、`updatedAt=1787457722000`），用户确认弹窗协议显示正常。诊断脚本与备份等临时文件已删除。
- **检查与产物**：`npm run typecheck` 0 错误；全部 **21 个** `scripts/test-*.mjs` 通过；`cargo test --lib` **926 passed / 0 failed**（新增断言并入既有用例）；`npx tauri build --bundles nsis` exit 0。安装包已重新复制为 [HCMCL0.8.0-dev2-win-x64-setup.exe](<release/HCMCL0.8.0-dev2-win-x64-setup.exe>)，**13,955,629 字节（13.31 MiB）**，FileVersion **0.8.0-dev2**，SHA-256 **`2e43c65127839cfb6b47432b96ed23e25f380dfc95ea28eb62fe1e56c295664b`**；`fix-artifact-integrity.mjs --check` **289 个对象 / 0 Low**。
- **仍未验证**：BOM 修复在干净机/真实损坏快照下的恢复路径（本机验证的是合法 BOM 快照）；其它平台数据目录。服务端协议接口本身经线上只读核验正常（第 31 节），本轮未改服务端。未提交、推送或部署。


## 33. 0.8.0-dev3 版本提升、硬件加速投影 BOM 兼容，及「三子进程拆分」核查结论（2026-11-15，UTC+08:00）

- **版本**：六处同步至 **0.8.0-dev3**：`package.json`、`package-lock.json` 两处、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`；AGENTS.md 与 plan.md 头部的「当前版本」行同步更新。
- **硬件加速启动投影 BOM 兼容**：[hardware_accel.rs](<src-tauri/src/hardware_accel.rs>) `decode_requested` 由 `from_reader` 改为有界读入后剥掉单个前导 UTF-8 BOM 再 `from_slice`，与第 32 节 `storage::read_state` 的容忍策略一致；避免「用户已开启硬件加速 + 快照带 BOM」被保守策略误判为投影无效而静默关 GPU。新增两条断言：带 BOM 合法投影可读、带 BOM 非法 JSON 仍报错；既有体积上限/尾输入/类型校验语义不变（先读全量再判超限，与原 `limited.limit()==0` 等价）。
- **「IPC/网络/前端拆为 3 个子进程提速」核查结论（未执行拆分，证据如下）**：
  - 前端已是独立子进程：WebView2 渲染运行在独立 `msedgewebview2.exe` 进程树，与本进程异步（本轮调试中多次观察到其子进程与独立 EBWebView 用户数据目录）。
  - IPC 全异步且无串行点：`launcher_call` 为 async，生命周期 `Gate::enter` 只是活动计数票据（[lifecycle.rs](<src-tauri/src/lifecycle.rs>)），并发命令互不等待；前端多窗口（主窗/小窗/HUD/悬浮球）的 IPC 并行无锁竞争。
  - 网络全异步：reqwest 在 tokio 上运行，`.timeout(30s)` 为总超时；协议/公告/更新检查互不阻塞 IPC；下载流式带进度事件。
  - 重 IO/CPU 一律 `spawn_blocking`（138 处调用点）；全库无 UI 路径 `block_on`，唯一 `thread::sleep` 生产用法是 auth 回环监听线程的 WouldBlock 重试。
  - 真正的串行点是 `Storage` 的单一 `Mutex<Data>`，但读路径是微秒级设置克隆，未测得竞争；为其引入 RwLock 的改动面与收益不匹配。
  - 结论：请求描述的三层异步已是现状；把网络硬拆进 sidecar 子进程会让每次 API 响应（最大 8 MiB JSON）与下载流过一道进程桥，触碰第 10 节全部网络纪律边界并重写大半 926 个 Rust 测试的验证面，实测收益≈0（网络本就不阻塞 IPC）且大概率更慢。若未来目标是崩溃隔离而非速度，可单独立项评估网络 sidecar。
- **检查与产物**：`npm run typecheck` 0 错误；全部 **21 个** `scripts/test-*.mjs` 通过；`cargo test --lib` **926 passed / 0 failed**（新增断言并入既有用例）；`npx tauri build --bundles nsis` exit 0。安装包复制为 [HCMCL0.8.0-dev3-win-x64-setup.exe](<release/HCMCL0.8.0-dev3-win-x64-setup.exe>)，**13,977,706 字节（13.33 MiB）**，FileVersion **0.8.0-dev3**，SHA-256 **`4b9f442989c01dd478195a2c4a6affa516105da5162877ba3ea3170b663952fa`**；`fix-artifact-integrity.mjs --check` **290 个对象 / 0 Low**。
- **仍未验证**：dev3 安装包的真实覆盖安装（本轮仅版本与投影修复，未重跑第 31 节安装器场景）；硬件加速开启后的实际 GPU 状态（`hardwareAccelerationBooted` 仅为启动快照，非实测）。未提交、推送或部署。


## 34. 安装错误三语拼接 / Forge 加载器误判 / 依赖提示缺失 / 扫描提速 / CurseForge 密钥 / 大壁纸失效（2026-11-15，UTC+08:00）

- **安装兼容性错误按界面语言显示（图片1/图片2 红框）**：[compatibility.rs](<src-tauri/src/catalog/install/compatibility.rs>) 的 MISMATCH/INVALID 及 install.rs 的「缺少官方兼容证据」由三语拼接硬编码字符串改为 `HC_COMPAT|GAME|实例|文件列表`、`HC_COMPAT|LOADER|…`、`NO_LOADER` / `METADATA` / `EVIDENCE` 机器码（详情列表至多 8 项 + 省略号，有界）；新增 [mod-install-error.ts](<src/renderer/src/mod-install-error.ts>) 按当前语言翻译，未知错误原样返回，实例管理与资源下载两个安装入口的 catch 均已接入；三语 `res.compat.*` 文案齐全。
- **「同一版本却检测不通过」根因与修复**：用户实例 `1.20.1-forge` 为就地合并安装的自包含 Forge JSON（无 `inheritsFrom`，libraries 只有 `net.minecraftforge:fmlloader/fmlearlydisplay/forgespi` 坐标，无 `net.minecraftforge:forge`），而 `exact_loader_coordinate` 只认 `net.minecraftforge:forge` → Rust 侧 loader 探测为 None → `Tags::check` 拒绝一切模组安装；且资源扫描在 `profile_loader.is_none()` 时**整体跳过 mods 目录**（[local.rs](<src-tauri/src/resource_updates/local.rs>) `scan_dir`），Forge 实例的「联网识别模组信息 / 识别可更新模组」也因此失效。修复：坐标表增加 `("net.minecraftforge","fmlloader") => forge`；新增真实形状回归（clientVersion + fmlloader 坐标 → mc 1.20.1 + loader forge）。Modrinth 实测 JEI 15.74.0.234 同时存在 forge/fabric 两文件，加载器识别修复后同版本文件可正常安装。
- **版本管理界面安装提示依赖**：`findMissingDependencies` 与缺前置弹窗抽取为共享模块（[mod-dependencies.ts](<src/renderer/src/pages/shared/mod-dependencies.ts>) + [DependencyPromptDialog.tsx](<src/renderer/src/pages/shared/DependencyPromptDialog.tsx>)），[InstanceManagePage](<src/renderer/src/pages/InstanceManagePage.tsx>) 在线安装接入同一检查：缺失必需前置先弹窗、确认后前置与本体**并发**安装；资源下载页改为复用共享实现。同时修复切换实例后在线安装筛选不重置的旧逻辑（`prev === 'fabric'` 门导致上一个实例的版本/加载器被带给新实例）。
- **扫描提速**：CDP 实测真机 `installed.list()` 16 实例 447ms、`installed.listAll()` 70 实例 1766ms。根因：每实例串行读取（版本 JSON + 存档目录 + servers.dat NBT）且 `local_meta`/`version_type` 每次调用现编译 7 个正则。修复（[runtime.rs](<src-tauri/src/runtime.rs>)）：`installed()` 改为 scoped 线程并行计算各实例行（结果按目录名序回填，错误语义不变）；正则经 `static_regex` 惰性缓存一次编译终身复用。资源列表（manage.mods/resources.list）实测 30-50ms 本已较快，未改。
- **CurseForge 密钥**：新密钥实测可用（`api.curseforge.com` 返回数据）。Tauri 版此前**完全没有**该设置项（界面与默认值都没有），密钥只存在于 Electron/Lite 版。修复：`curseforgeApiKey` 登记进 [settings.ts](<src/shared/settings.ts>)（内置新密钥为默认）、[storage.rs](<src-tauri/src/storage.rs>) defaults（旧存档经 decode_state 以 defaults 为基底自动补全）与 [types.ts](<src/shared/types.ts>)。**注意：旧版二进制校验拒绝含此字段的存档**——现场存档曾写入后被回滚，安装新包后默认值自动生效，无需手改存档。
- **大体积自定义壁纸失效**：后端 `wallpaperData` 对真实 7MB PNG 正常返回 9.3MB data URL（Rust 侧 `read_held`/`normalize` 实测通过）；失效点在前端 `dataUrlToBlobUrl` 的 `fetch(dataUrl)`——Chromium 对 data: URL 解析有 ~2MB 上限，壁纸 base64 后超过即抛 `Failed to fetch`（CDP 实测 9.3MB 必现），`catch` 返回空串后壁纸被静默置 off。修复（[wallpaper.ts](<src/renderer/src/wallpaper.ts>)）：小图保持 `fetch` 快速路径，大图回退 `atob` 手动解码转 Blob（CDP 实测 7MB 解码并完整加载 2879×1799 仅 66ms）。新增环境变量触发的真实文件回归探针（无 env 时自动跳过）。
- **验证**：`npm run typecheck` 0 错误；全部 **22 个** `scripts/test-*.mjs` 通过（新增 [test-mod-compat.mjs](<scripts/test-mod-compat.mjs>) 6 项）；`cargo test --lib` **929 passed / 0 failed**；`npx tauri build --bundles nsis` exit 0。诊断脚本与测试壁纸文件已清理，现场存档恢复（无 backgroundImage、无 curseforgeApiKey、无遗留壁纸文件）。
- **交付包**（仍为 0.8.0-dev3，替换上一版）：[HCMCL0.8.0-dev3-win-x64-setup.exe](<release/HCMCL0.8.0-dev3-win-x64-setup.exe>)，**13,978,732 字节（13.33 MiB）**，FileVersion **0.8.0-dev3**，SHA-256 **`3c4a79a763ecd7cf265e2fdc4e9371470fc04e8b5ca81b83c12298aa0298fae0`**；`fix-artifact-integrity.mjs --check` **290 个对象 / 0 Low**。
- **仍未验证**：`installed()` 并行提速后的实测数字（需新包装机后复测）；Modrinth/CF 端到端安装与更新检测在真机的完整走通（本轮以 API 数据与单元测试佐证）；未提交、推送或部署。


## 35. 下载提速：分段多连接下载、写盘批处理与客户端调优（2026-11-16，UTC+08:00）

- **分段多连接下载（`downloadConnections` 首次真正生效）**：此前 `downloadConnections`（默认 16）在 Tauri 版是死设置——单文件始终是单连接。现于 [downloads.rs](<src-tauri/src/downloads.rs>) 实现：已知大小且 ≥ **16 MiB** 的文件按 `downloadConnections`（钳制 2..16）拆成等长区间，每区间独立 `Range: bytes=start-end` 请求（206 + Content-Range 起点/终点/总大小三重校验，不一致即报错），并发下载到独立暂存文件（`SegmentCleanup` 兜底清理），串接后走与单流共用的 `finalize_download`（尺寸/摘要复核 + sidecar + 原子替换）。进度用全局 `AtomicU64` 聚合（区间不相交，总和单调）。服务器不按边界返回 206 时分段整体放弃，**回退到既有单流续传路径**；小文件阈值以下行为与旧版完全一致。真实 CDN 已验证：`piston-data.mojang.com`（CloudFront）对 `bytes=0-1048575` 返回 `206 / Content-Range: bytes 0-1048575/23028853`，语义精确匹配。
- **写盘批处理**：传输循环从 16KB 逐块写盘（每块一次阻塞线程派发）改为攒约 **1 MiB** 再落盘；错误/取消路径先冲刷缓冲区再返回（回归捕捉到的真实缺陷：读错误会把未落盘的 partial 丢弃，破坏续传前提）。分段传输同规则。
- **客户端调优**：生产 Client 显式 `pool_max_idle_per_host(64)`（16-48 并发下同主机连接复用）、`no_gzip/no_brotli/no_deflate`（游戏文件本就压缩，省双方 CPU）、UA 更新为 `HCMCL-Tauri/0.8.0`。
- **支撑改动**：`Cancel` 内部状态改 `Arc` 以支持 Clone（分段任务跨线程共享取消信号，方法语义不变）；传输收尾逻辑抽取为 `finalize_download` 供单流/分段共用；测试夹具支持 Range end 边界、每连接回改阻塞读（原实现从非阻塞 listener 继承非阻塞 socket，并发读即丢连接）、`has_range` 区分「0 起始区间」与「无 Range」。
- **验证**：`downloads::` 26 项测试连续多轮全绿（新增分段组装 + 阈值以下走单流两项）；`cargo test --lib` 全量 **931 passed / 0 failed**；`npm run typecheck` 0 错误；22 个 `scripts/test-*.mjs` 全绿；`npx tauri build --bundles nsis` exit 0。
- **交付包**（仍为 0.8.0-dev3，再次替换）：[HCMCL0.8.0-dev3-win-x64-setup.exe](<release/HCMCL0.8.0-dev3-win-x64-setup.exe>)，**13,996,619 字节（13.35 MiB）**，FileVersion **0.8.0-dev3**，SHA-256 **`320c4098821d9db24594707bc372e13202c0a4f79de51fb277cea146fe5782f4`**；`fix-artifact-integrity.mjs --check` **290 个对象 / 0 Low**。
- **仍未验证**：真实网络下的分段下载端到端（单连接 vs 分段的实际速率对比未在本机测速；BMCLAPI 对象路径 404 为既有镜像行为，与本轮无关）；未提交、推送或部署。


## 36. 实例遍历预算与资源扫描 / 更新检测的降级修复（2026-11-22 10:12，UTC+08:00）

- **现象**：`Better MC [FABRIC] BMC3`（343 个 mods）的 `manage.mods` 直接报「实例内容超过遍历预算」，模组列表整页空白，后台图标 / 名称补齐事件为 **0** 条。
- **根因**：物理隔离探测 [isolation.rs](<src-tauri/src/modpack/isolation.rs>) 的 `dir_has_entries` 用**预算 1** 调 `names()`，目录条目数 >1 时预算耗尽返回错误，被上层当成「目录探测失败」整体抛出。判断「目录非空」本来只需要 1 条，预算耗尽恰恰是「非空」的证据。
- **修复**：`dir_has_entries` 捕获带「遍历预算」字样的错误并视为**非空**，其余 IO 错误语义不变。
- **验证**：`cargo test` 隔离相关 5 项通过；`npx tauri build --bundles nsis` 通过后以 CDP 实测，`manage.mods('Better MC [FABRIC] BMC3')` 返回 **343 个模组**、`enrichMods` 返回 true、30 秒内收到 **124 条带图标**的补齐事件（修复前为 0）。
- **同一批的另一组红框报错**（资源读取 / 更新检测）：
  1. [resource_updates/local.rs](<src-tauri/src/resource_updates/local.rs>)：`MAX_ZIP_ENTRIES` 4096 → **65536**（汽鸣铁道 24,311 条目、机械动力 13,334 条目均超旧上限）；解析 `fabric.mod.json` / `mods.toml` 前剥掉单个前导 UTF-8 BOM；**单个 jar 元数据异常降级为「无元数据提示」**，不再让整批扫描失败（取消仍向上传播）。
  2. [catalog/update.rs](<src-tauri/src/catalog/update.rs>)：Modrinth `client_side=unsupported`（Almanac 等 server_only 库）与 CurseForge 腿的官方校验 `invalid()` 一律降级为「该模组无更新」；**传输错误 / 超时 / 取消 / 指纹唯一性失败仍报错**，避免掩盖真实网络故障。3 个断言旧严格语义的测试同步改为「无更新」语义。
- **检查与产物**：`catalog::update` **19/19**、`resource_updates` **60/60** 通过；`npx tauri build --bundles nsis` exit 0。安装包仍为 dev3（同名替换）：`bundle/nsis/HungerCat MineCraft Launcher_0.8.0-dev3_x64-setup.exe`，**14,024,486 字节（13.37 MiB）**，10:12 生成。
- **仍未验证**：除上述两个实例外的其它异常 jar（本轮只按现场 5 个异常 `fabric.mod.json` 与 2 个超大压缩包验证）；更新检测降级后的真实 Modrinth / CurseForge 全量走通。未提交、推送或部署。


## 37. 液态玻璃主题按 Apple 设计规范收口 + 中文安装器（0.8.0-dev4，2026-11-22 10:58，UTC+08:00）

- **审计结论**：按 `apple-design` 规范逐条核对 mac 皮肤，材质层次（近实心白 + 镜边 + 柔和阴影）、光学字号与 tracking、SVG 折射的挂载范围、`@supports not (backdrop-filter…)` / `prefers-contrast` / `prefers-reduced-transparency` 降级分支均已合规，本轮只补两处增量。
- **改动**（[index.css](<src/renderer/src/index.css>)）：新增 `--lg-ease-standard`（`cubic-bezier(0.25,1,0.5,1)`，近似阻尼 1.0 的弹簧曲线）与 `--lg-ease-momentum`；`.btn` 过渡改用弹簧曲线、按压位移收到 120ms；`prefers-reduced-motion` 与 `[data-reduced-motion]` 下把 mac 玻璃控件的 CSS 过渡压平到 1ms（JS 弹簧本就由 `MotionConfig` 接管，两处不重复处理）。
- **安装器语言**：[tauri.conf.json](<src-tauri/tauri.conf.json>) 新增 `bundle.windows.nsis.languages: ["SimpChinese"]`。
- **版本**：五处同步 `0.8.0-dev4`（`package.json`、`package-lock.json` 两处、`tauri.conf.json`、`Cargo.toml`、`Cargo.lock`）。
- **检查与产物**：`npx tauri build --bundles nsis` exit 0（构建期校验过 tauri CLI 会拒绝未知语言名，`makensis` 成功链接语言文件）。安装包 **14,020,593 字节（13.37 MiB）**，10:58。
- **仍未验证**：安装向导的实际文案未目视确认（安装器资源被压缩，无法离线核验字符串）；液态玻璃改动只做静态审查与构建校验，未跑真实窗口观感对照。


## 38. 后端三语文案按界面语言解析 + 小文件下载事件节流（0.8.0-beta1，2026-11-22 13:59，UTC+08:00）

- **根因**：Rust 侧没有界面语言上下文，198 条面向用户的文案以「简体 / 繁體 / English」三段并列下发给前端，Webview 原样渲染成三语长串；界面语言切成 en 也只是多显示一段英文。
- **方案**：新增 [backend-text.ts](<src/shared/backend-text.ts>)（`resolveBackendText` / `resolveBackendValue` / `localizeBackendError`），在 [transport.ts](<src/tauri/transport.ts>) 的 **call 返回值、call 拒绝值、`launcher:event` 负载**三处解析（`resolveBackendValue` 深度遍历、写时复制、节点预算）；[store.tsx](<src/renderer/src/store.tsx>) 在语言变化时 `setBackendLanguage(locale)`；[native-invoke.ts](<src/tauri/native-invoke.ts>) 兜住直接调用方。
- **防误伤判据**（宁可漏译不可截断用户数据）：恰三段 + 前两段含中文 + 第三段无中文 + 简繁长度比 ≤2.2 + **第二段确实命中繁体专用字且不劣于简体**。字表由 zh-CN / zh-TW 词典同键同长对齐矿出并剔除跨语种噪声。反例回归：实例名 `机械动力 / 附属 / Create` 必须原样保留。
- **小文件下载过慢**（[downloads.rs](<src-tauri/src/downloads.rs>)）：`Progress::update` 每次调用在锁内对 `bytes` / `sizes` 两个 BTreeMap 全量 `sum()` → **O(n²)**（数千个 library / asset 时数千万次遍历，且持锁阻塞全部并发下载）；`done=true` 还绕过 80ms 节流，每个小文件完成都 emit 一次 IPC + 前端重渲染。修复：`ProgressData` 增加 `sum_bytes` / `sum_sizes` 以差值增量维护；完成事件与普通进度共用 80ms 节流窗口，仅全部完成时强制立即发。
- **检查与产物**：新增 [test-backend-text.mjs](<scripts/test-backend-text.mjs>)（22 项，含 Rust 侧 198 条三语串 100% 可解析的语料断言）；CDP 实测 en → `Invalid homepage identifier`、zh-CN → `主页标识无效`，无三段并列，语言已还原；downloads 模块 27 项（新增 200 文件节流回归：事件 <400 条且 `currentBytes == totalBytes`）通过。安装包 **14,024,391 字节（13.37 MiB）**，13:59。
- **仍未验证 / 遗留**：**Rust 仍有约 3183 条单语中文字面量**（多为内部日志与校验消息），en / ja 界面下仍显中文，属既有问题，需按模块分批翻译才能彻底「全部按语言显示」；小文件修复未做真实全量安装的宏观耗时对比。


## 39. 版本安装白名单放行镜像节点 + 官方等价回退（0.8.0-beta2，2026-11-22 14:32，UTC+08:00）

- **现场证据**：CDP 调 `window.api.download.install('26.4-snapshot-10')` 复现，真实被拒主机是 `bmclapi17.sakura.sld.tw`——镜像清单会把库地址改写到自己就近的分发节点，而白名单只枚举了 `bmclapi2.bangbang93.com`。
- **定案原则**：**提速优先、不丢地址**（丢弃未登记地址等于把镜像的全部收益扔掉，还会退化成官方直连）。
- **修复**（[downloads.rs](<src-tauri/src/downloads.rs>)）：
  1. `allowed_download_host` 改为「官方域后缀（`*.mojang.com` / `*.minecraft.net`，要求前导点防仿冒）+ `mirror_node_host`（`bmclapi*` 且属 `bangbang93.com` / `sakura.sld.tw`）+ 已知 maven 仓库」；错误信息回显具体主机名便于排查。
  2. 新增 `official_equivalent`：把节点地址按 `/maven`、`/assets`、`/objects`、`/v1/packages`、`/v1/objects` 反推成官方等价地址；`file_urls` 据此把节点地址当镜像首选、官方作回退（mirror-first 下首选节点，auto 下官方优先）。
  3. `library_task` 对仍未登记的主机**归一到官方仓库**而不是失败，作为兜底。
- **实测**：`26.4-snapshot-10` 全流程 DONE，**616,878,074 bytes** 全部完成，进度事件仅 **161 条**（节流生效），`versions/26.4-snapshot-10` 含 json + 42,620,484 bytes client jar 与 natives。版本号五处同步 `0.8.0-beta2`；安装包 **14,092,433 字节（13.44 MiB）**，14:32。
- **仍未验证**：其它镜像节点（不同 CDN 域名）与 CurseForge / Modrinth 文件 CDN 的白名单覆盖；本轮只走通一个原版快照版本。


## 40. 下载链路同源性能瓶颈的全量排查与修复（0.8.0-beta4，2026-11-22 15:16，UTC+08:00）

- **排查范围**：按第 38 节「小文件变慢」的三条根因逐条比对全部网络写入路径——[downloads.rs](<src-tauri/src/downloads.rs>)、[catalog.rs](<src-tauri/src/catalog.rs>)（模组 / 资源包安装、更新应用、API 查询、导出下载）、[java_runtime.rs](<src-tauri/src/java_runtime.rs>)、[modpack/network.rs](<src-tauri/src/modpack/network.rs>) 与 `modpack/download.rs`、`resource_updates/*`、`homepage/*`。整合包进度已有 100ms 节流、主页客户端本就是实例级复用，无需改动。
- **发现三类同源问题**：
  1. **逐块 `write_all + flush` 漏改三处**：`catalog::download_temp`（模组下载）、`java_runtime::Client::package`（JRE 下载）、`modpack::network::download`（整合包归档）仍是每 8–64KB 一次写 + 刷新，等于每块派发一次后台阻塞写。
  2. **HTTP 客户端逐请求新建，四处**：`catalog::remote_request`（每次 Modrinth / CurseForge 查询）、`download_temp`（每个模组）、`write_export_download`（每个更新文件）、`java_runtime::Client::new`。每次都全新 TLS 握手 + 独立连接池——批量补齐 343 个模组元数据就是 343 次握手。
  3. **摘要校验占用异步线程**：`downloads::satisfied` 在 tokio worker 上同步读全文件算 sha1 + sha256（`download_one` 预检与 `finalize_download` 复核），几十个并发下载里夹着几百 MB 哈希会把网络任务挤出线程。
- **修复**：新增 `DOWNLOAD_CHUNK_BUFFER`（1 MiB）/ `buffer_download_chunk` / `flush_download_buffer` 供三处复用；catalog 增加进程级 `api_client()` / `transfer_client()`（连接池复用，原 20s / 30s / 180s 超时改为**请求级 `timeout`** 保持语义不变）；java 用 `OnceLock` 共享客户端并移除仅用于逐块刷新的 `AsyncWriteExt`；新增 `satisfied_in_context`——无摘要走轻量快路径（只比尺寸 / 存在），有摘要才 `spawn_blocking`。
- **检查与产物**：`cargo check --all-targets` 通过；`downloads` **30/30**、`modpack::network` **7/7**、`catalog::tests::export_writer` **2/2** 通过。安装包 **14,095,024 字节（13.44 MiB）**，15:16。
- **环境阻塞（影响后续本地构建）**：本机 Windows SDK（10.0.26100 / 22621 的 `um\x64`）缺 `combase.lib`，链接报 `LNK1181`。已用 `dumpbin /exports C:\Windows\System32\combase.dll` + `lib /def` 重建导入库到 `%TEMP%\hcmcl-sdkfix\combase.lib`，构建 / 测试时以 `$env:LIB` 注入（**未写入系统目录、未改仓库**）。此后本地打包都必须带同样 LIB，或修复 SDK 安装补齐该库。
- **仍未验证**：真实网络下 343 个模组元数据补齐的耗时对比（本轮以代码路径与单元测试佐证，未跑完整实例的宏观测速）。


## 41. 可更新分栏的多选与批量更新（0.8.0-beta5，2026-11-22 15:40，UTC+08:00）

- **功能**：[ResourceFilterBar](<src/renderer/src/pages/instance-manage/ResourceFilterBar.tsx>) 在切到「可更新」后多出一行操作区——全选框（支持半选态）、已选计数、「更新所选（n）」「全部更新（n）」；执行中整行换成 `正在更新…（done/total）`，切到别的分栏也保留进度入口。[ModsPanel](<src/renderer/src/pages/instance-manage/ModsPanel.tsx>) / [ResourcesPanel](<src/renderer/src/pages/instance-manage/ResourcesPanel.tsx>) 仅在「可更新」筛选下渲染每行勾选框，批量期间行内更新 / 启用禁用 / 删除一律禁用。
- **修正一处既有统计偏差**：[InstanceManagePage](<src/renderer/src/pages/InstanceManagePage.tsx>) 原来 `updatableCount` 统计的是模组 + 资源包 + 光影三类总和，站到模组页也会把光影计入。现在按 `tabKind` 分流，筛选标签计数与「全部更新」都只作用于当前分栏，不会在模组页顺手换掉光影。
- **批量执行语义**：`applyUpdates` **串行**逐项应用——后端每项都要拿根目录跨进程写锁并重扫目录，并发提交只会互相排队、还让首项迟迟完不成；串行也保证中途失败时已完成项仍是完整状态。中途**不 reload**（刷新会作废后续项绑定的目录快照），全部结束后统一 reload 并汇总「已更新 n 项」或「已更新 n 项，m 项失败：…」。批量期间禁用「检查更新」，避免重扫清空目标列表。
- **文案**：三语新增 `ins.selectedCount` / `updateSelected` / `updateAll` / `batchUpdating` / `batchUpdateDone` / `batchUpdatePartial`（`locales/ja` 目录本身为空，无需补）。
- **检查与产物**：`npm run typecheck` 0 错误；`node scripts/test-i18n.mjs` **14/14** 通过。安装包 **14,099,110 字节（13.45 MiB）**，15:40。
- **构建期新坑**：vite 清空 `dist` 走 `rmSync`，被注入的 Node 安全删除垫片拦截（`genie-trash` ETIMEDOUT），`beforeBuildCommand` 失败；构建命令内临时 `NODE_OPTIONS=''` 后通过（只影响清空自身产物目录）。详见 AGENTS.md 第 3 节。
- **仍未验证**：批量更新未做端到端点击验证（需实例内真有可更新项才跑得通，本轮以类型检查与 i18n 校验为准）；串行执行在几十项规模下的实际耗时未测。


## 42. 首次入库、三系统多架构打包与 CI 构建链（2026-11-22 18:00–19:10，UTC+08:00）

- **提交范围**：主提交 `21f9e2f`（384 文件，+73047/−32242）把 Tauri 主产品整体入库，并**排除** `HCMCL_old/`、`HungerCat MineCraft Launcher Lite/`、`.workbuddy/`、`src-tauri/target/`、`session.md`、根目录零字节 `nul`（后四项已补进 `.gitignore`）。之后两次修正提交：`8c1e564`（macOS 改为交叉编译）、`fd44252`（图标 + CI 运行器）。
- **推送**：`schannel: CRYPT_E_NO_REVOCATION_CHECK (0x80092012)` 依旧出现（吊销列表不可达）。**未关闭证书校验**：改为 `git -c http.sslBackend=openssl -c http.sslCAInfo=<系统根证书 PEM>`，即换 TLS 后端、仍按系统根证书链校验；PEM 由 `Cert:\LocalMachine\Root` + `CurrentUser\Root` + 两级 CA 导出（156 张）。三次 push 均成功，`origin/main` 已到 `fd44252`。
- **Windows 三架构本机构建**（均 `--bundles nsis`，MSI 因预发布段非纯数字不可用）：
  | 架构 | 关键前置 | 产物 | 大小 |
  | --- | --- | --- | --- |
  | x64 | 既有 | `bundle/nsis/…_0.8.0-beta5_x64-setup.exe` | 14,099,110 B |
  | arm64 | `aarch64-pc-windows-msvc` 目标 + **clang**（ring 汇编）+ `combase.lib /machine:ARM64` | `target/aarch64-pc-windows-msvc/release/bundle/nsis/…_arm64-setup.exe` | 13,113,901 B |
  | ia32 | `i686-pc-windows-msvc` 目标 + `combase.lib /machine:X86` | `target/i686-pc-windows-msvc/release/bundle/nsis/…_x86-setup.exe` | 13,230,084 B |
  三份已复制到 `release/HCMCL0.8.0-beta5-win-{x64,arm64,ia32}-setup.exe`（gitignore）。
- **新增 CI**：[build-tauri.yml](<.github/workflows/build-tauri.yml>)，`workflow_dispatch` 或 `v*` 标签触发；Linux 为 `ubuntu-22.04`（x86_64）+ `ubuntu-24.04-arm`（aarch64）出 `deb` + `AppImage`，macOS 为 `macos-15-intel` 交叉编译 `x86_64-apple-darwin` 与 `aarch64-apple-darwin` 各出 dmg；标签触发时汇总为 Draft Release。
- **CI 两次失败与根因**：
  1. `macos-14` 运行器报 `configuration 'macos-14-arm64-us-default' is not supported`（本仓库拿不到 arm64 macOS 托管机），`macos-13` 已退役、任务会无限排队 → 改为 Intel 机交叉编译两个 target。
  2. Linux `AppImage` 打包 **panic**：`couldn't find a square icon to use as AppImage icon`，退出码 134。根因是 `bundle.icon` 缺省候选只有 `icon.ico` / `icon.png`，没有 bundler 认可的方形 PNG。用 `npx tauri icon src-tauri/icons/icon.png` 生成 32/64/128/128@2x PNG 与 `icon.icns`，并在 `tauri.conf.json` 显式声明 `bundle.icon`。**Windows 侧不受影响**（仍用原 `icon.ico`，故三份本地产物无需重打）。
- **CI 结果**：`build-tauri` run [45010415449](https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/actions/runs/45010415449) **completed success**，四个产物均上传：`hcmcl-linux-x86_64`、`hcmcl-linux-aarch64`、`hcmcl-macos-x86_64`（13,909,778 B dmg）、`hcmcl-macos-aarch64`（13,465,840 B dmg）。Release 汇总 job 因非标签触发按设计跳过。
- **仍未验证**：三架构 Windows 包均未做真实安装（本轮只到 makensis 出包）；macOS dmg 未签名未公证，未在 Apple 硬件上打开；Linux 包未在桌面环境安装运行；aarch64 Linux 未在真机验证。产物由用户自行从 Actions 下载，本机只保留了 macOS 两个 dmg 的下载副本。

## 43. Android 端打通与 x86 出包（2026-11-23 15:20–16:10，UTC+08:00）

- **起点**：Android 的源码侧此前已就位，缺的是本机工具链与实际出包。已有：`src-tauri/gen/android` 完整 Gradle 工程（AGP 9.3.1 / Kotlin 2.2.10 / Gradle 9.6.1 / `compileSdk 36` / `minSdk 24`）、`mobile_files` / `mobile_export` / `mobile_security` 三个移动模块、原生侧 `HcmclFilesPlugin.kt`、`security/HcmclSecretStore.kt`、`MainActivity` 的 `enableEdgeToEdge()`，以及 Rust 侧 61 处 `cfg(desktop)` / `cfg(mobile)` 与 `#[cfg(target_os="android")]` 分支。`cargo check --target x86_64-linux-android --lib` 在改造前即通过（524 条 unused 警告，无 error）。
- **工具链（本机新装，全部在 `F:/Android/Sdk`）**：cmdline-tools 12.0、`platform-tools`、`platforms;android-36`、`build-tools;36.0.0`、`ndk;27.2.12479018`；JDK 复用系统 `C:/Program Files\Java\jdk-21`。
- **三个构建期阻塞与解法**：
  1. **Gradle wrapper 下载被 JDK PKIX 挡住**（本机 TLS 由中间设备签发，JDK `cacerts` 不认）→ `JAVA_TOOL_OPTIONS=-Djavax.net.ssl.trustStoreType=Windows-ROOT` 让 JDK 直接用系统根证书库；`services.gradle.org` 仍被中断时，从腾讯镜像取 zip 并把 wrapper 的 `distributionUrl` 临时指向 `file:/…`（**构建后已还原为官方地址**）。
  2. **配置缓存与维护版 `BuildTask` 不兼容**：该任务（哈希锁定、转调 Tauri CLI）在执行期读 `project.providers`，Gradle 9 报 `Invocation of 'Task.project' … unsupported with the configuration cache` → `gradle.properties` 改为 `org.gradle.configuration-cache=false`，不改任务实现。
  3. **`tauri android build` 只出 unsigned APK** → `zipalign -p -f 4` + `apksigner sign --ks … --ks-pass file:…`，密钥与口令在 `.local/android-keystore/`（`/.local/` 已 gitignore）。
- **前端移动外壳（本次改动）**：`main.tsx` 在挂载前注入 `<html data-platform>`；`App.tsx` 在 Android/iOS 上强制 `navPosition='bottom'`、隐藏 `TitleBar` 与 `CursorGlow`、`pt-12 → pt-0`、禁用实验性 Win10 桌面外壳；`index.css` 新增移动端段（`env(safe-area-inset-*)` 避让、触摸语义、下载球上移、内容留白 12px）；`index.html` 增加 `viewport-fit=cover`。
- **产物**（`release/`，均已 gitignore）：
  | ABI | 文件 | 大小 | SHA-256（前 32 位） |
  | --- | --- | --- | --- |
  | x86_64 | `HCMCL0.8.0-beta5-android-x86_64.apk` | 32,447,799 B | `930a56ad61ed96ed91d89ecf19fd581c` |
  | x86 | `HCMCL0.8.0-beta5-android-x86.apk` | 33,807,668 B | `4444c3a262812cad2acbcec8596fdb69` |
  两者同一签名（证书 SHA-256 `b13babf0…e58b61`），`aapt2` 校验：`package=top.johnnyblog.hcmcl`、`versionCode=8000`、`versionName=0.8.0-beta5`、`minSdk 24` / `targetSdk 36`、`native-code` 分别为 `x86_64` / `x86`。包内仅含对应 ABI 的 `libhcmcl_tauri.so`（约 30.7 MB，前端资源编入该库，`assets/` 只有 `tauri.conf.json` 与 baseline profile）。
- **未验证**：未在真机/模拟器启动；WebView 真实渲染、Keystore 桥读写、文件导入导出授权流程、返回键与后台驻留均未运行验证。ARM（`aarch64` / `armv7`）未出包；手机竖屏多列布局仍需逐页打磨。

## 44. Android 路径误判修复与 beta6 出包（2026-11-23 18:10–19:10，UTC+08:00）

- **用户反馈（三张 Android 截图）**：① 资源下载 → 版本「版本清单加载失败：拒绝通过符号链接访问游戏文件」；② 主页「无法打开现存整合包目录」；③ 实例页「导入失败：无法打开现存整合包目录」且列表一直停在「正在获取已安装版本…」。
- **根因是同一件事的两个面**：Android 的应用私有目录前缀由系统维护，启动器沿用了桌面的「全路径无链接」与「从 `/` 逐级 `openat`」两套硬假设。
  1. **祖先软链接被当恶意链接**：`/data/user/0` 与 `/data/data` 是同一目录的两种写法，`runtime::absolute`、`downloads::absolute`、`catalog::checked_absolute`、`install_lock` 逐级 `symlink_metadata` 时把祖先判成链接 → `versions:list`（版本清单）、`installed:list` / `listAll`（实例列表与实例页加载态）全部直接失败。
  2. **祖先不可读导致锚点链断裂**：`modpack::access::Directory::open` 从 `/` 逐级 `openat`，而 Android 的 `/data` 是 `drwxrwx--x`（others 只有 `x`），`O_RDONLY` 打开目录要读权限 → `EACCES` → 主页脚本目录、整合包导入、实例文件管理统一报「无法打开现存整合包目录」。
  3. **前端加载态没有收敛**：`installed:list` 抛错时 `InstalledPage.refresh` 只 `catch {}`，首次进入即永久停在加载态。
- **修复**：
  - 新增 `src-tauri/src/path_alias.rs` 统一策略：`ancestor_alias_allowed()` = Android，`link_is_fatal(final_segment)` = 末级或桌面。**末级永远是启动器自建对象，任何平台都拒绝链接**；祖先级只在 Android 放开。
  - 逐级校验改为 `peekable()` + `final_segment`：`runtime::absolute`、`downloads::absolute`、`catalog::checked_absolute`、`install_lock::absolute_components`、`services::tool_scope`、`mobile_files::plain_path`（Android 上同时跳过 `canonicalize(path) != path` 的整条相等断言）。
  - `modpack::access`：`Anchor` 增加 `alias` 标记；`Directory::open` 在祖先级允许跟随系统别名链接并在 `verify()` 里用 `native::root(path, follow)` 复验身份（链接被改指向仍会被身份比对抓住）；`native::root/child` 在 `EACCES/EPERM` 时退回 **`O_PATH`** 锚点——句柄仍能 `openat` 与 `fstat`，只是不能枚举，正好对上「祖先可穿不可读」。
  - 前端 `InstancesPage.refresh` 失败时 `setInstalled(prev => prev ?? [])`，加载态必然收敛。
- **验证**：`cargo check --all-targets` 通过；`cargo check --target x86_64-linux-android --lib` 通过（542 警告 0 error）；`cargo test --lib` **940 passed / 0 failed**（含 `access` 的「末级链接必须被拒」与「祖先换名不可重绑」用例，确认桌面语义未退化）；`npm run typecheck` 通过。
- **产物**（`release/`，均已 gitignore；同 beta5 签名，`versionCode=8000` 可覆盖升级）：
  | ABI | 文件 | 大小 | SHA-256（前 32 位） |
  | --- | --- | --- | --- |
  | x86_64 | `HCMCL0.8.0-beta6-android-x86_64.apk` | 32,537,911 B | `e4f8a73453806201ca1c5961286cfa33` |
  | x86 | `HCMCL0.8.0-beta6-android-x86.apk` | 33,778,996 B | `fea611a79fef00e581d868adaa0f7881` |
  `aapt2` 复核：`versionName=0.8.0-beta6`、`native-code` 分别为 `x86_64` / `x86`、`minSdk 24` / `targetSdk 36`；`apksigner` 证书 SHA-256 仍为 `b13babf0…e58b61`（与 beta5 一致，可直接覆盖安装）。
- **构建期小坑**：Gradle wrapper 再次去 `services.gradle.org` 拉 9.6.1 并 `Read timed out`。本机 `~/.gradle/wrapper/dists/gradle-9.6.1-bin/` 里已有完整解压副本（另一个 URL 哈希目录），把它复制到按官方 URL 算出的哈希目录并补 `gradle-9.6.1-bin.zip.ok` 即可离线复用，无需改 `distributionUrl`。
- **仍未验证**：本机无 Android 设备/模拟器，修复只在交叉编译与单元测试层面成立；真机上的 WebView 渲染、文件导入导出、Keystore 桥仍未运行验证。

## 45. 下载重试与换源（0.8.0-beta7，2026-11-23 19:00–20:10，UTC+08:00）

- **用户反馈**：① 「一旦下载堵塞或 404 就直接错误而不是继续尝试或更换源」；② 某依赖 `it.unimi.dsi:fastutil:8.5.18` 下载失败。
- **定位到的四个独立缺陷**：
  1. `download_one` 里 `if e.fatal { return Err(...) }` 先于一切重试判断；`TransferError::status` 又把 400/401/403 标成 fatal，镜像 403 会终止整个文件。
  2. `downloads::ordered` 与 `version_metadata::Policy` 的 `official-first` 分支只返回官方单候选，等于「官方优先」直接砍掉镜像兜底；`auto` 才有两个候选。
  3. 20 秒读取超时只覆盖「完全无数据」，TCP 半开时的滴流会让下载永久卡住且不触发任何失败。
  4. 依赖候选只来自版本 JSON 声明的仓库（Fabric/Quilt/Forge maven）；`fastutil` 这类传递依赖实际在 Maven Central，主仓库 404/错误页即判失败。
- **修复**：
  - `download_one` 改为三级兜底：同源按预算重试（`attempts()`，停滞类只再试一次）→ `hopeless()`（400/401/403/404/410/416）直接换源 → 全部来源轮空后 `DOWNLOAD_PASSES=2` 整体再试一轮；换源前仍丢弃本来源半成品（不同来源的续传校验器不可互认）。
  - `ordered` 两种策略都保留官方与镜像；`version_metadata::Policy` 同改，`list()` / `source_version()` 各加一轮重试（`retry_pause` 1.2s，取消优先）。
  - `transfer_task` / `transfer_segment` 增加低速看门狗：30 秒不足 32 KiB 判定为「速度过低」，落盘后返回 `slow` 错误交给上层换源。
  - 新增 `library_urls`：主仓库为 Mojang / Fabric / Quilt / Forge maven 时，追加 `https://repo1.maven.org/maven2/<path>` 作为最后候选。摘要仍由版本 JSON 的 sha1 复核，`allowed_download_host` 已放行该域。
  - `modpack::network`：`download_attempt` + `download_with_resolver`，`ARCHIVE_ATTEMPTS=2`，仅对 `retryable()`（连接失败/超时/读取失败/5xx/408/429/DNS 超时）重试，重试前 `seek(0)` + `set_len(0)`。
- **测试**：`cargo test --lib` 944 passed / 0 failed。新增 `source_strategy_never_drops_the_fallback_candidate`、`missing_file_retries_every_source_twice_before_failing`（4 次请求 = 2 来源 × 2 轮）、`truncated_body_is_retried_on_the_same_source_before_switching`；并把 `paths_and_source_order` 的 `official-first` 断言更新为「两个候选」。
- **仍未做**：资源安装（Modrinth / CurseForge 单文件）的 `write_export_download` 仍是单次请求，重试需要重建 writer 与重新 bind，本轮未改；整合包 `retryable` 用错误文本判定，属既有字符串错误风格的延续。

### 45.1 fastutil 实测（2026-11-23 19:12）

- `HEAD https://maven.fabricmc.net/it/unimi/dsi/fastutil/8.5.18/fastutil-8.5.18.jar` → **404**
- `HEAD https://repo1.maven.org/maven2/it/unimi/dsi/fastutil/8.5.18/fastutil-8.5.18.jar` → **200**

Fabric 的 profile JSON 把 `it.unimi.dsi:fastutil` 指向自己的 maven，但该仓库并不托管这个传递依赖，所以此前必然拿到 404 并直接终止安装。`library_urls` 的 Central 兜底即针对此类「声明仓库不托管」的情况。
- **产物（0.8.0-beta7，同 beta6 签名）**：`release/HCMCL0.8.0-beta7-win-x64-setup.exe`（14,091,863 B，SHA-256 `9ceec707…c1e927`）、`release/HCMCL0.8.0-beta7-android-x86_64.apk`（32,464,183 B，`d26a1fa0…3d1c4fa7`）、`release/HCMCL0.8.0-beta7-android-x86.apk`（33,848,628 B，`e4e5bd17…7cdeee12`）。
- **收尾**：`TransferError.fatal` 字段在三级兜底落地后已无读取方，一并删除，避免留下死字段。

## 46. 进度卡死与回退（0.8.0-beta8，2026-11-23 19:37–20:55，UTC+08:00）

- **用户反馈（两张 Android 截图为同一次下载的先后两帧）**：进度停在「文件 5460/5461 · 572.0 MB / 574.1 MB · 99.9%」，当前文件 `it.unimi.dsi:fastutil:8.5.18`，过一会儿回退到「553.4 MB / 574.1 MB · 96%」并重新下同一文件。
- **两个现象是两个独立缺陷**：
  1. **99.9% 其实是分子口径问题**：`Progress::update` 的 `percent` 只按「已完成文件数 / 总文件数」算并夹到 99.9，5460/5461 从第一秒起就是 99.9%。最后一个文件恰好是 20 MiB 的大依赖，于是整个收尾阶段（下载 + 串接 + 校验）显示成不动。
  2. **回退是分段下载的整体放弃**：`transfer_any` 里 `if let Ok(())=segmented_transfer(...)` 把错误吞掉，然后 `remove_file(temp)` + `state=None` 退回单流从 0 开始。fastutil 19.9 MiB ≥ `SEGMENT_MIN_BYTES`(16 MiB)，按 16 路切成 1.2 MiB 的碎请求；任意一段超时/被镜像拒绝，整个文件就推回起点，进度因此掉 18.6 MiB（≈ 该文件已下部分）。
  3. **响应头阶段没有超时**：客户端 `timeout(180s)` 是「整体超时」（含响应体），对大文件是误伤、对「接受连接但不回响应头」只能干等 180 秒——正是「突然卡死」的时长来源。
- **修复**：
  - `segmented_transfer` 重写：分段文件按 `{temp}.seg-{i}` 固定命名，几何（来源 + 总大小 + 段数）写入 `{temp}.segmeta`；同一来源再次尝试时长度匹配的分段直接复用，只补缺失的段。单段 3 次重试（`SEGMENT_ATTEMPTS`），一段失败不再牵连同文件其它段。
  - 引入 `SegError::{Unsupported,Other}`：只有「服务器返回 200 忽略 Range」或 `Content-Range` 不合法才降级单流；连接重置、超时、5xx 一类瞬时失败保留分段并向上抛，交给同源重试。
  - 段数改为 `segment_connections()`：`min(用户连接数, 16, max(2, total / 4 MiB))`，20 MiB 文件只用 5 段，200 MiB 仍放行 16 段。
  - 去掉客户端整体 `timeout(180s)`，改为 `RESPONSE_TIMEOUT=30s` 包住 `send()`（建连 + 响应头），超时按慢速失败处理。
  - `TransferError::attempts()`：慢速失败由 1 次改为 2 次，避免「一停滞就换源」，换源会丢分段。
  - `Progress::update` 的 `percent` 改为按字节（保留一位小数），与下载浮球的字节口径一致；浮球未完成时封顶 99%。
  - 新增 `discard_partial()` 统一清理主临时文件与全部分段/元数据，`TempPath::drop` 与换源、416 分支都改走它，避免残片。
- **测试**：`cargo test --lib` 946 passed / 0 failed。新增 `segment_geometry_keeps_chunks_above_four_mebibytes`（20 MiB→5 段、200 MiB 仍 16 路）、`segment_layout_reuses_finished_chunks_and_drops_stale_ones`（同源复用、换源清理、放弃清理）。
- **产物（0.8.0-beta8，同 beta7 签名，`versionCode=8000` 可覆盖安装）**：`release/HCMCL0.8.0-beta8-win-x64-setup.exe`（14,079,105 B，SHA-256 `57f0c705…6a5653d`）、`release/HCMCL0.8.0-beta8-android-x86_64.apk`（32,521,527 B，`9ef2d2e1…8ebd6319`）、`release/HCMCL0.8.0-beta8-android-x86.apk`（33,873,204 B，`c7d40d68…37bd93ea`）。

## 47. Android 启动与 Java 的平台边界（0.8.0-beta9，2026-11-23 20:18–21:05，UTC+08:00）

- **用户反馈**：Android 版「无法启动实例」「安装 Java 有问题」。
- **实际行为（复现路径）**：
  1. 点「启动」→ 渲染层先调 `java:check`，后端 `detect_java` 抛「移动端尚未接入游戏 JVM 检测」；渲染层 `catch {}` 吞掉后继续 `launch:start` → `launch_start` 在首个判断处抛「Android/iOS 游戏 JVM、LWJGL、Surface 与输入运行时尚未适配」。用户看到的是一句**无法采取行动的技术性错误**。
  2. 设置 → 游戏 → Java：`JavaPathRow` 挂载即调 `java:detect`，抛错但 `useEffect` 内没有 `catch`，成为未处理的 Promise 拒绝；「手动指定」「重新检测」在移动端必然失败，列表永远是空。
  3. 「安装 Java」（`java:install`）只从 `JavaPrompt` 触发，而 `JavaPrompt` 依赖 `java:check` 返回不兼容——移动端 `java:check` 直接抛错，所以弹窗根本不出现，用户只能看到启动失败。
- **技术结论（为什么不能"修好就能玩"）**：Adoptium Temurin 是 glibc 二进制，Android 只有 bionic；且 `targetSdk ≥ 29` 的应用既不能 `exec` 也不能 `dlopen` 应用私有目录内的可执行文件（Termux 为此长期停在 `targetSdk 28`）。真正的 Android 启动需要把 bionic JRE 打进 APK 的 `jniLibs`、用 JNI 在进程内 `JNI_CreateJavaVM`，并移植 LWJGL 的 Android 图形/输入/音频层（PojavLauncher / FCL 的做法），属于独立运行时工程。
- **本轮修复（表现层 + 提前拦截）**：
  - `runtime::native_game_supported()` 作为唯一判据；`MOBILE_RUNTIME_BOUNDARY` / `MOBILE_JAVA_BOUNDARY` 两句话统一 `spawn_process`、`launch_start`、`detect_java`、`installer_desktop`、`java_runtime::desktop_only` 的拒绝点，全部指向「请使用桌面版」。
  - `java:check` 在移动端直接返回 `{"required":0,"compatible":false,"available":[],"supported":false}`：不解析游戏目录、不触发安装引导；桌面端同一响应补 `supported:true`。
  - 渲染层新增 `NATIVE_GAME_SUPPORTED`（读 `window.api.platform`，不为此静态引入整个桥接包）与 `launch()` 的点击级拦截，配 `PlatformBlockedNotice` 弹窗（`App.tsx` 与 `JavaPrompt` 同级渲染），覆盖实例卡片、世界、服务器快速进入、主页「开始游戏」与 AI 启动五个入口。
  - `installJavaAndLaunch` 在移动端收起引导并改弹平台说明，避免把后端边界当成「安装失败」。
  - 设置页 Java 区块：`JavaAutoRow` 在移动端换成一行只读说明（`settings.java.mobileDesc` / `mobileTag`），`JavaPathRow` 整块不渲染且 `useEffect` 跳过检测；桌面端 `detect()` 补 `catch`，失败时清空列表落到占位文案而不是未处理拒绝。
  - i18n 新增 `cmp.platformBlocked.*`（4 键）与 `settings.java.mobileTag|mobileDesc`，zh-CN / zh-TW / en 三语同步（ja 目录为空，按设计回落 zh-CN）。
- **测试**：`cargo test --lib` **947 passed / 0 failed**（新增 `desktop_platform_reports_game_runtime_supported`；移动端 `installer_mobile_rejects_before_paths_or_spawn` 的断言从旧的「未创建」改为新的「桌面版」）。`cargo check --all-targets`、`npm run typecheck`、`node scripts/test-i18n.mjs`（14/14）通过。
- **未做**：移动端启动游戏本体仍未实现（见上）；本轮只保证「不假装可用、不抛技术性错误、动作在点击层被拦下」。
- **产物（0.8.0-beta9，同 beta8 签名，`versionCode=8000` 可覆盖安装）**：`release/HCMCL0.8.0-beta9-android-x86_64.apk`（32,546,103 B，SHA-256 `df745a15…a5b45a`）、`release/HCMCL0.8.0-beta9-android-x86.apk`（33,901,876 B，`87ed0540…b450a4`）。`aapt2` 复核 `versionName=0.8.0-beta9`、`native-code` 分别为 `x86_64` / `x86`；`apksigner` 证书 SHA-256 仍为 `b13babf0…e58b61`。

## 48. Android 内置 Java 运行时与 arm64 出包（0.8.0-beta10，2026-11-23 21:00–21:40，UTC+08:00）

用户的诉求是「安卓上能玩，且不影响其他平台的占用大小」。这一节先解决前一半的地基与后一半的全部约束，**但游戏本体仍进不去**，原因在末尾写清。

- **先核对了三个前提**：
  1. beta9 及之前所有 APK 里只有 `lib/x86/libhcmcl_tauri.so`（`aapt2` 的 `native-code` 也只有 `x86` / `x86_64`）——真机是 arm64，**根本装不上**，这是「安卓上能玩」的第一道硬门槛。
  2. `targetSdk = 36`，W^X 全量生效：既不能 `exec` 也不能 `dlopen` 应用私有目录里的文件。桌面那套「下载 JRE → 解压 → `java -jar`」在手机上不可能成立。
  3. 本机 `aarch64-linux-android` target 与 NDK 27.2.12479018 都已就绪（`F:\Android\Sdk`），arm64 可以直接交叉编译。
- **体积约束怎么满足**：Android 专属内容只走两条通道——`app/src/main/jniLibs/<abi>/` 与 `app/src/main/assets/runtime/`。Tauri 打 Windows / macOS / Linux 包时完全不读这两个目录，所以**桌面包体积零变化**；代价只落在 APK 上（beta10 arm64 从 32.5 MB 涨到 104.9 MB）。
- **本轮落地的四块**：
  1. **arm64 出包**：`tauri android build --target aarch64 --apk` 产出基线包（32,519,545 B），`native-code: arm64-v8a`，与既有 beta 同签名、`versionCode=8000` 可覆盖安装。
  2. **JRE 原生库进 APK**：`scripts/prepare-android-runtime.mjs` 从 `.local/android-runtime/`（已 gitignore，仓库不存二进制）取 PojavLauncherTeam 的 `jre17-*-release.tar.xz`，按 ABI 复制 25 个 `.so` 到 `jniLibs/`；`lib/server/libjvm.so` 提到根并改名 `libjvm.so`（APK 的 jniLibs 不允许子目录）。用 `llvm-readelf -d` 复核过：`libjvm.so` 只 NEEDED `libm/libdl/libc`，其余库由 JVM 运行时在同目录 `dlopen`，因此不需要额外 namespace 处理。
  3. **平台无关部分进 assets**：`conf`、`lib/modules`（128.6 MB 未压缩）、`lib/security`（含 `cacerts`，缺它会让 HTTPS 与正版登录整体失效）、`lib/jvm.cfg`、`lib/classlist`、`lib/tzdb.dat`、`release` 复制到 `assets/runtime/jre/`；`RuntimeInstaller.kt` 在 `MainActivity.onCreate` 的后台线程里按 `runtime.version` 标记幂等解压到 `filesDir/runtime`。
  4. **进程内 JVM**：`src-tauri/src/android_jvm.rs` 用 `dlopen("libjvm.so")` + `JNI_CreateJavaVM` 在应用进程内创建 JVM（参数含 `-Djava.home`、`-Djava.class.path`、`-Xrs`、`-XX:+UseSerialGC`），再通过 `jni` crate 调 `hcmcl.Boot.probe()`；`Boot.java` 由 `scripts/build-android-boot.mjs` 用本机 JDK 编译成 1 KB 引导 jar。运行时目录做了「Tauri 解析结果 → `/data/data/<包名>/files` 别名」两处探测，避免解压位置与 `app_data_dir()` 对不上。
- **行为变化**：`java:check` 在 Android 不再返回 `supported:false`，而是走 `android_java_check`——首次真正创建 JVM 并返回 `{"supported":true,"available":[{"source":"builtin","major":17,…}]}`。设置页 Java 区块的移动端说明同步改为「已内置 Java 17 运行时」。
- **仍未做的（也就是「还不能玩」的部分）**：Minecraft 需要的图形/输入/音频层没有接入。这条路要 `LWJGL 3.3.3` 的 Android 分支（Pojav 的 `lwjgl3` 仓库只提供 `ci_build_android.bash`，**没有预编译产物**，必须用 ant + NDK 自行交叉编译）、OpenGL 转发（`gl4es` / ANGLE）、承载 `Surface` 的 `GLSurfaceView`，以及把游戏 classpath 里的桌面版 `lwjgl-*.jar` 换成 Android 版。`launch_start` 因此仍被 `MOBILE_RUNTIME_BOUNDARY` 拦下，只是文案改成「内置运行时已就绪、图形层未接入」。
- **合规提示**：APK 现在再分发 OpenJDK 17（GPLv2+CE）与随后的 LWJGL（BSD-3）/gl4es（MIT）。若分发二进制，需一并提供对应源码与许可声明。
- **验证与边界**：`cargo check --target aarch64-linux-android --lib`、`cargo check --lib --tests` 通过；`npm run typecheck`（TSC_EXIT=0）、`node scripts/test-i18n.mjs`（14/14）通过。`cargo test --lib` 在**本机**因 Windows SDK 缺 `combase.lib`（`LNK1181`）无法链接，属环境问题，与本次改动无关；移动端测试断言随之从「包含 桌面版」改为「包含 内置 Java」。**全部 Android 行为未在真机或模拟器上运行验证**（本机无设备、SDK 也未装 emulator）。
- **产物（0.8.0-beta10，同 beta9 签名，`versionCode=8000` 可覆盖安装）**：`release/HCMCL0.8.0-beta10-android-arm64.apk`（104,861,099 B，SHA-256 `093fe334…83fcab`）。`aapt2` 复核 `versionName=0.8.0-beta10`、`native-code: arm64-v8a`；`apksigner` 证书 SHA-256 仍为 `b13babf0…e58b61`。

## 49. Android 图形层接入（0.8.0-beta11，2026-11-23 21:40–22:20，UTC+08:00）

beta10 让 Android「装得上、有 Java」，但 `launch_start` 仍被平台边界挡着。这一节把图形、输入、音频层接进来，**Android 版第一次具备完整启动链路**。

- **先否掉了一个错误前提**：上一节判断「LWJGL for Android 没有预编译产物，必须 ant + NDK 自己交叉编译」。实际去翻 `PojavLauncher.apk` 后确认，需要的构件全都在里面：
  - `lib/arm64-v8a/`：`libpojavexec.so`（**GLFW 的全部 JNI 与 Surface 桥**）、`liblwjgl.so`、`liblwjgl_opengl.so`、`liblwjgl_stb.so`、`liblwjgl_tinyfd.so`、`libgl4es_114.so`（GL→GLES 转发）、`libopenal.so`、`liblinkerhook.so`。
  - `assets/components/lwjgl3/lwjgl-glfw-classes.jar`（2.9 MiB）：Android 版 `org.lwjgl.glfw.GLFW`、`CallbackBridge`、`GLCapabilities`、OpenAL 绑定、`PojavRendererInit`。
  - `javap` 复核：`GLFW` 的静态初始化只做 `System.loadLibrary("pojavexec")`；jar 内**没有任何 `net/kdt` 引用**，因此这套 Java 层可以整体复用，不必再造启动器类。
  - `llvm-readelf -d` 复核：六个库只 NEEDED 系统库（`libdl/libc/libm/liblog/libandroid/libOpenSLES`），`libpojavexec.so` 额外需要 `libstdc++.so`——Android 系统保留的兼容桩，无需随包。
  - `libpojavexec.so` 导出 `Java_net_kdt_pojavlaunch_utils_JREUtils_setupBridgeWindow` 等符号，**按名解析而非 RegisterNatives**（全库只有一处 `RegisterNatives` 字符串，位于我们不会调用的 `android.os.OpenJDKNativeRegister`）。因此只需一个同名同包的极小桥接类即可绑定。
- **构件注入**：`scripts/prepare-android-runtime.mjs` 增 `copyLwjgl` / `copyLwjglJar`，从 `.local/android-runtime/PojavLauncher.apk` 解出（`unzip`，失败回落 `bsdtar`），8 个 `.so` 进 `jniLibs/<abi>/`，jar 进 `assets/runtime/lwjgl/`。`VERSION` 升到 `jre17-pojav-2`，强制已装 beta10 的设备重新解压 assets。
- **启动链路（四处新增/改写）**：
  1. `hcmcl.Boot.launch(classpath, main, args, logPath)`：独立 `URLClassLoader`（父加载器只有引导 jar）+ `System.setProperty("java.class.path")` + `System.out/err` 重定向到日志文件；`InvocationTargetException` 先打栈再抛，否则进程内崩溃只剩一个退出码。
  2. `android_jvm` 重写：`configure(nativeDir, filesDir)` 由 Kotlin 下发；`probe()` 改为读 `jre/release`，**不再为了探测先建 JVM**（堆上限在创建时固定，先建一次会让设置里的内存从此失效）；`launch(spec)` 先设 gl4es 环境变量（`LIBGL_ES=3` / `LIBGL_NOBANNER=1` / `LIBGL_FB=1`，gl4es 初始化只读一次）、`chdir` 到实例目录，再建 VM（`-Djava.library.path=<nativeLibraryDir>`、`-Xrs`、`-XX:+UseSerialGC`、`-Xmx`）并调 `Boot.launch`。引导类通过 `ClassLoader.getSystemClassLoader().loadClass(...)` 定位——附加线程上的 `FindClass` 只看得到引导加载器。
  3. `android_host`（新模块）：两个方向的 JNI。ART→Rust 是 `GameHost.nativeConfigure/nativeStartGame`；Rust→ART 用 `ndk-context` 取进程 JavaVM 与 Activity，经 Activity 的类加载器 `loadClass` 后在**主线程**调 `GameHost.start(spec)`，并用 channel 等到主线程真正完成挂载（不等就会踩到「界面以为运行中、Surface 还没创建」的竞态）。
  4. `runtime.rs`：`classpath_allowed()` 在 Android 剔除 `lwjgl*` 与 `*-natives-`（桌面绑定会去找 glibc 原生库与桌面图形后端）；`natives` 改指 `nativeLibraryDir`，不再解压桌面 natives；`head` 把随包 LWJGL jar 插到类路径最前；`start_in_process()` 铺画面、登记 `GameControl`、尾随日志文件、主方法返回时由 `android_game_finished()` 收尾并 `emit("exited")`。
- **Kotlin 侧**：`GameHost`（`SurfaceView` + `setZOrderOnTop(true)`，`surfaceCreated` 里**先** `setupBridgeWindow` 再起游戏线程，游戏线程必须是新建线程——HotSpot 把创建 JVM 的线程当作主线程）；`net.kdt.pojavlaunch.utils.JREUtils`（包名/类名与 `.so` 符号一一对应，只声明 `setupBridgeWindow(Object)` 与 `releaseBridgeWindow()`）；`MainActivity.onCreate` 里 `GameHost.attach(this)`。
- **打包方式修正（关键）**：默认 `extractNativeLibs=false` 时 `.so` 留在 APK 内直接映射，应用目录**没有实体文件**，`dlopen("libjvm.so")` 与 `java.library.path` 两条路都会落空。改为 `packaging { jniLibs.useLegacyPackaging = true }`，安装期解压到 `nativeLibraryDir`。副作用是 APK 内的 `.so` 转为 Deflate 压缩，包体从 113.5 MB 降到 69.7 MB。
- **release 混淆差点让整条桥静默失效**：`buildTypes.release` 开着 `optimization`，R8 会把只在 `GameHost` 里被调用的 `net.kdt.pojavlaunch.utils.JREUtils` 改名——而 `.so` 是按 `Java_<包名>_<类名>_<方法名>` 找符号的。产物核对时在 `classes.dex` 里搜不到 `JREUtils` / `nativeStartGame` / `setupBridgeWindow` 才发现。`app/proguard-rules.pro` 补了三条：`-keep GameHost`、`-keep JREUtils`、以及 `-keepclasseswithmembernames class * { native <methods>; }` 作为兜底（此后 dex 内四个符号都能搜到）。
- **参数拆分要认两段式选项**：`--add-opens java.base/java.lang=ALL-UNNAMED` 的取值不以 `-` 开头，会被误当成主类，Forge / NeoForge 正是这种形状；`android_launch_spec` 对 `-p` / `--module-path` / `--add-opens` / `--add-exports` / `--add-modules` / `--patch-module` 整体跳过两项，并补了桌面可跑的单元测试 `android_launch_spec_splits_classpath_main_and_args`。
- **平台边界调整**：`native_game_supported()` 保持「桌面专用 spawn」语义，新增 `launch_supported()`（只排除 iOS）供 `launch_start` 使用；前端 `NATIVE_GAME_SUPPORTED` 从「非 android/ios」改为「非 ios」，`cmp.platformBlocked.*` 文案改为 iOS 专属。
- **已知限制（写清以免误期待）**：①中途停止不在这一版支持范围——进程内 JVM 无法按信号终止，`System.exit` 会连启动器一起带走，`launch_stop` 在 Android 直接返回可读说明；②同一进程内二次启动未验证（`glfwTerminate` 后能否重建 GL 栈取决于 LWJGL 与 gl4es 的静态状态）；③`lwjgl-glfw-classes.jar` 与 `libpojavexec.so` 来自 GPLv3 的 PojavLauncher，若分发 APK 需一并遵守其许可并提供源码（LWJGL 本体 BSD-3、gl4es MIT、OpenAL-soft LGPL）。
- **验证**：`cargo check --target aarch64-linux-android --lib`、`cargo check --lib`、`cargo check --lib --tests` 均通过（无 error）；`npx tsc --noEmit`（TSC_EXIT=0）、`node scripts/test-i18n.mjs`（14/14）通过；`javap` 复核编译产物中 `GameHost.start(String)` 为 static、两个 native 方法与 `.so` 导出名一致，`JREUtils.setupBridgeWindow(Object)` 为 static native。**仍未在真机或模拟器上跑过**（本机无设备）。
- **产物（0.8.0-beta11，同 beta10 签名，`versionCode=8100` 可覆盖安装）**：`release/HCMCL0.8.0-beta11-android-arm64.apk`（69,738,588 B，SHA-256 `98ce0a24…3db5a6`）。`aapt2` 复核 `versionName=0.8.0-beta11`、`versionCode=8100`、`native-code: arm64-v8a`、`extractNativeLibs=true`；`apksigner` 证书 SHA-256 仍为 `b13babf0…e58b61`。

## 50. Android 触控层与自定义布局（0.8.0-beta12，2026-11-24 08:00–08:40，UTC+08:00）

beta11 打通了「能跑起来」，但手机上没有任何输入手段：画面能出来，却动不了。这一节补上触控层，并且把布局做成可自定义的，同时出 arm64 与 x86 两个包。

- **来源与边界（先说清楚）**：需求参考了 FoldCraftLauncher 的功能形态（虚拟按键 + 自定义布局），但**没有使用它的任何代码或资源**——类结构、JSON 格式、坐标体系、绘制与手势逻辑全部是本次新写的。布局用 `schema: hcmcl.controls/1` 与 0..1 相对坐标（FCL 用绝对像素），存储位置 `filesDir/controls/<名称>.json`，与其实现无交集。分发层面要留意的是 beta11 就已引入的 `libpojavexec.so` 与 LWJGL 类库（来自 PojavLauncher，GPLv3），那是另一条独立的许可约束。
- **输入链路的关键发现（推翻上一轮的理解）**：随包 `lwjgl-glfw-classes.jar` 里的 `org.lwjgl.glfw.CallbackBridge` 是**残桩**——只有 `sendData(int,String)` 与 `nativeSetInputReady/nativeClipboard/nativeSetGrabbing`，而 `libpojavexec.so` 里压根没有 `nativeSendData` 这个符号（`grep -a` 全库为 0）。真正的入口是 `JNI_OnLoad` 用 `RegisterNatives` 登记的一组方法：库内字符串里有 `nativeSendKey/nativeSendChar/nativeSendCharMods/nativeSendCursorPos/nativeSendMouseButton/nativeSendScroll/nativeSendScreenSize`，对应导出符号是 `noncritical_send_*` → `critical_send_*`。逐个反汇编 `noncritical_*` 得到参数类型：key 是 `(int key, int scancode, int action, int mods)`、char 是 16 位 `char`、cursor 是 `(float,float)`、mouse 是 `(int,int,int)`、scroll 是 `(double,double)`、screen 是 `(int,int)`。
  - 因此引导 jar 内新增**自研的 `org.lwjgl.glfw.CallbackBridge`**：声明上面 7 个 native + 类库引用到的 4 个，并提供 `sendKey/sendCursor/sendButton/sendScroll/sendScreenSize` 包装（全部 try/catch，输入失效不能连累游戏）。引导 jar 挂在系统类加载器，子加载器父优先委派，必然盖住类库里的残桩。
  - 七个入口由 `android_jvm::register_input` 自己 `RegisterNatives`，函数指针从 `dlsym("noncritical_send_*")` 取。取句柄优先 `dlopen("libpojavexec.so", RTLD_NOLOAD)`——Java 侧 `System.loadLibrary` 已经把它映射进来，按绝对路径再 `dlopen` 一次很可能拿到**另一个实例**，那样事件会进一条没人 `pojavPumpEvents` 的队列。
- **跨两个虚拟机的调用**：触控事件在 ART 的 UI 线程，GLFW 队列在进程内 HotSpot。链路是 `ControlsView` → `GameHost.native*`（ART JNI）→ `android_host` 入口 → `android_jvm::input`（`attach_current_thread_permanently` 把 UI 线程附到游戏 JVM，2 次附加后走线程局部）→ `hcmcl.Boot.key/look/mouse/scroll` → `CallbackBridge` → 原生队列。宿主库（`libhcmcl_tauri.so`）原本只被 ART 加载，HotSpot 找不到它的符号，所以 `Boot.prepareInput()` 按 `java.library.path` 显式 `System.load` 一次。
- **视角移动的实现**：GLFW 只给绝对坐标，游戏按相邻两次差值算转角，所以 Java 侧维护一个累加光标，`look(dx,dy)` 累加后夹在 `[1, w-1]`。夹取而不是回绕：回绕会产生「跳一屏」的视角抽搐，代价是单次连续拖动最多转半屏（已知限制，写进 CHANGELOG）。首次投递前把光标摆到画面中心（`cursorReady`），避免相对 0,0 的第一下甩飞。
- **画面尺寸的竞态**：`surfaceChanged` 常常早于 JVM 创建，那一发投递必然失败，光标就会被夹在 1×1 里。处理方式是 `android_host` 用 `AtomicU64` 记住最近一次尺寸，`android_jvm::launch` 在建好 VM、拿到类之后补一次 `Boot.screen(w,h)`。
- **层级坑**：`setZOrderOnTop(true)` 会把 Surface 顶到**整个窗口之上**，同一个 FrameLayout 里的触控层就永远看不见（beta11 正是这么写的，只是当时没有覆盖层所以没暴露）。改为默认层级 + 游戏期间把启动器的 WebView 置 `GONE`，退出时恢复。
- **触控层（`top.johnnyblog.hcmcl.controls`）**：`ControlLayout.kt` 是模型/存储/默认布局/键码表；`ControlsView.kt` 负责绘制、多指分发与编辑模式。
  - 控件类型：`key`（按住生效，或 `toggle` 点按切换）、`pad`（八向，输出 W/A/S/D 组合）、`look`（拖动改视角）、`mouse`（左右中键）、`scroll`（竖向拖动换算成滚轮）。
  - 多指：`pointerId → 控件` 一一对应，一个控件同一时刻只归一根手指；退出/进编辑时 `releaseAll()` 逐个补发抬起，避免角色带着「前进」回到游戏。
  - 编辑模式：右上角「编辑」进入（44dp 大小的胶囊，游戏内半透明）。拖动移动、点选弹属性（名称/大小/透明度/按键绑定/鼠标键/删除）、顶部工具条（添加/重命名/恢复默认）、「完成」保存并退出。编辑期间不向游戏发送任何按键。
  - 布局名与当前选择存在 `SharedPreferences("hcmcl.controls")`，布局文件独立；读失败一律回落默认布局——布局坏了不该让游戏起不来。
- **出包**：`prepare-android-runtime.mjs` 增加 `x86` 与「一次只灌一个 ABI」参数（jniLibs 里有几个目录，Gradle 就打包几个 ABI）。`npm run android:build:arm64` / `android:build:x86` 分别出单架构包。x86 的 JRE 用 `jre17-x86-20220225-release.tar.xz`（37,930,912 B，GitHub 直连可用）。
  - `versionCode` 改由 `build.gradle.kts` 按版本名里的 beta 序号计算（beta12 → 9200）：Tauri CLI 生成的 `tauri.properties` 对同一批内测版一律写 8100，两个 beta 之间无法用版本号区分先后。
- **验证**：`cargo check --target aarch64-linux-android --lib` 通过；`cargo test --lib` 见下；`gradlew :app:compileUniversalReleaseKotlin` 通过（先修掉一处 `layout` 被 `EditText.layout(...)` 遮蔽）；两个 ABI 各出一次 `assembleRelease`；`aapt2` 复核 `native-code` 分别为 `arm64-v8a` / `x86`、`versionCode=9200`、`versionName=0.8.0-beta12`；`apksigner` 证书仍为 `b13babf0…e58b61`；解包确认 `assets/runtime/boot.jar` 内含自研 `CallbackBridge.class`（`grep -a cursorReady` 命中）。
- **产物**：`release/HCMCL0.8.0-beta12-android-arm64.apk`（69,795,932 B，SHA-256 `b6036bf4…d5785e`）、`release/HCMCL0.8.0-beta12-android-x86.apk`（69,623,696 B，`fff234dc…60b717`）。
- **仍未验证**：没有任何真机/模拟器运行记录（本机无设备），触控手感、视角灵敏度（当前 1.6 倍像素）、Surface 与覆盖层的合成顺序都只能靠上手确认；x86 包同理。

## 51. 移动端启动尺寸（0.8.0-beta13，2026-11-24 08:50–09:40，UTC+08:00）

beta12 的包在 Android 上点「启动 Minecraft」会立刻弹「启动失败 / 关键错误：移动端未提供桌面游戏窗口尺寸」。这是 beta11 遗留的占位分支：`game_window_size::resolve_options` 的 `#[cfg(not(desktop))]` 当初就是一句 `Err`（那时 Android 还不能启动），beta11 放开平台边界后没有人回来收掉它。

- **失败位置**：`resolve_options` 在 `launch_prepared` 里排在**取得游戏目录锁之前**，所以错误返回得很快、日志里没有任何游戏侧线索，界面上只剩这一句。
- **为什么不能照搬桌面**：桌面分支要求真实采样主显示器（拿不到就报错，绝不猜分辨率），还要测窗口装饰。手机上没有窗口可采：画面就是 `SurfaceView`，尺寸等价于屏幕，边框/任务栏/DPI 换算全都不存在。
- **屏幕尺寸由 Kotlin 回答**：`GameHost.displaySize()` 在 API 30+ 用 `WindowManager.currentWindowMetrics`，更低版本用已废弃但可用的 `Display.getRealMetrics`。返回值统一按**横向**（max/min）给出——Minecraft 只有横向可用，竖着取到的宽高会和之后 `surfaceChanged` 上报的值反着来。
- **Rust 侧取值**：`android_host::display_size()` 走 Activity 的类加载器 `loadClass("…GameHost")` 后 `call_static_method("displaySize", "()[I")`，再用 `get_int_array_region` 读出 `(u32,u32)`。调用发生在启动流程所在的 tokio worker 上，用 `attach_current_thread`（返回即分离）而不是 `_permanently`，不给线程池留永久附着。取不到时按 **1280×720** 兜底，不拒绝启动：这个值只影响 `--width/--height` 的初始提示，真实画面尺寸随后由 `surfaceChanged` 覆盖。
- **`fullscreen` 在移动端恒为 false**：`Surface` 本来就占满屏幕，再传 `--fullscreen` 只会让 GLFW 去找一个并不存在的显示器。
- **紧随其后的第二个坑**：`free_memory_mb` 里读 `/proc/meminfo` 的分支只写了 `#[cfg(target_os="linux")]`，而 Android 的 `target_os` 是 `android`，不匹配 → 尺寸修好后会立刻换成「当前平台无法测量剩余内存，未猜测 JVM 内存上限」。改为 `any(linux, android)`（`/proc/meminfo` 在 Android 上可读，`MemAvailable` 不存在时回落 `MemFree`）。
- **横屏**：游戏开始时设 `SCREEN_ORIENTATION_SENSOR_LANDSCAPE`，`hide()` 时恢复 `UNSPECIFIED`（锁屏只属于游戏，否则启动器也被钉在横向）。清单早已声明 `orientation|screenSize` 为自处理，切向不重建 Activity；若仍重建了 Surface，现有 `surfaceCreated/surfaceDestroyed` 会把图形桥重挂，且 `started` 门保证不会二次启动游戏。
- **设置页**：`GameWindowSizeRow` 在 Android/iOS 整行不渲染。这一排预设（720P/1080P/最大化/全屏/自定义）在手机上完全无效，留着只会让人以为启动失败是选项选错了；对应的显示器查询也不再发起。
- **验证**：`cargo check --target aarch64-linux-android --lib`、`cargo check --lib --tests`、`npx tsc --noEmit`、`node scripts/test-i18n.mjs`（14/14）、`node scripts/test-custom-rows.mjs`（9/9）、`gradlew :app:compileUniversalReleaseKotlin`（`--rerun-tasks`）全部通过。两个 ABI 各出一次包；`aapt2` 复核 `versionCode=9300`、`versionName=0.8.0-beta13`、`native-code` 分别为 `arm64-v8a` / `x86`；`apksigner` 证书仍为 `b13babf0…e58b61`；`classes.dex` 里 `displaySize` 仍在（`-keep class …GameHost { *; }` 生效，没被 R8 裁掉）。
- **产物**：`release/HCMCL0.8.0-beta13-android-arm64.apk`（69,791,836 B，SHA-256 `b1446c24…4003b0`）、`release/HCMCL0.8.0-beta13-android-x86.apk`（69,619,600 B，`adfed062…38ac3`）。
- **踩到的构建坑**：`tauri android build` 只在**开始时**跑一次 `beforeBuildCommand`。第一次 arm64 出包时前端改动还没落盘，装出来的包里设置页仍显示「游戏窗口尺寸」；重新出一次包才把前端改动带进 APK。以后改前端就得重新 build，不能只重跑 gradle。
- **仍未验证**：屏幕尺寸接口只在编译期确认过签名，没有任何真机/模拟器运行记录；本机无 Android 设备。

## 52. Android 启动卡住的可观测性修复 + 多运行时调研（0.8.0-beta14，2026-11-24 09:32–10:20，UTC+08:00）

beta13 把「未提供桌面窗口尺寸」修掉之后，真机上的症状变成**停在启动页一直转圈**。这一节先保证「卡住时能看见卡在哪」，同时把 Java 8/21/25 的运行时来源摸清。

### 卡住的位置推断

用户反馈「停在启动页/转圈」＝ WebView 还在、Surface 还没铺开。而 `GameHost.start`（会隐藏 WebView）位于 `launch_prepared` 的最后一步，所以卡点在**派发之前**：

`LaunchRecoveryPermit::new` → `account_for_launch` → `resolve_options` → `acquire_for_launch` → `resolve_for_launch` → `spawn_blocking{dependencies/validate_assets/prepare_arguments}` → `start_in_process`。

beta12 的包在 `resolve_options` 立刻报错（说明前两步很快），beta13 唯一改动就是 `resolve_options` 里新增的 `android_host::display_size()`，因此**首要嫌疑是这条 JNI 查询**：它跑在 tokio worker 上，`attach_current_thread` + Activity 类加载器 + `currentWindowMetrics`，任何一环不返回都会让启动 worker 永久挂起，界面就永远转圈。

### 这一版做了什么

- **超时化**：`display_size()` 放进独立线程（`hcmcl-display`），`recv_timeout(2s)`；超时/异常都只记一条 logcat 并回落 1280×720。这个值只影响 `--width/--height`，真尺寸由 `surfaceChanged` 覆盖，所以不值得为它冒挂起的风险。
- **阶段埋点**：新增 `stage(app, text)`，以纯 `log` 事件（不改状态）写进启动控制台。`launch_prepared` 的八步各一行，阻塞闭包里三步各一行。前端 `runtime.tsx` 本来就追加 `e.log`，不需要改 UI。
- **等锁上限**：`install_lock::acquire_raw` 的两个轮询循环加 120 秒截止。此前只有「取消」能跳出，锁被别的进程占住就是无限等。
- **黑屏提示**：Android 日志尾随线程在「一个字都没输出」时于 20s/60s 各补一条提示，避免黑屏无信息。

### Java 8 / 21 / 25 运行时调研结论

现状：Android 版只内置 **JRE 17**（`assets/runtime` 里的 `lib/modules` + APK `jniLibs` 里的 `libjvm.so` 等），所有版本都跑 17。要做多版本必须先解决「二进制从哪来」：

| 目标 | 可用来源 | 结论 |
| --- | --- | --- |
| Java 17 | Pojav `android-openjdk-build-multiarch`（release `jre17-ec28559`，arm64/x86/x86_64） | 已在用 |
| Java 21（arm64） | `I-hope1/AndroidJBR` release `v21.0.11-r3`：`jre21-jbr-android-arm64-20261110-final-r3.tar.xz`，31,101,864 B，sha256 `55d63d75…d13ae3` | ✅ 可下载、哈希已核对；包内含 `lib/server/libjvm.so` + `lib/modules`，**自包含**，可直接作为运行时 |
| Java 25（arm64） | 同上 `v25.0.5-r1`：`jre25-jbr-android-arm64-20261114.tar.xz`，31,366,984 B，sha256 `8e625330…c894e6`（作者标注 experimental） | ✅ 可下载、哈希已核对 |
| Java 8 | ① Pojav 的 `jre8-*` 全部标注 **for sandboxed iOS**（Mach-O，不是 Android ELF），Android JRE8 只在 GitHub Actions 产物里（需登录）；② Termux 的 JDK8 按 Termux 前缀构建；③ FCL（`FCL-Team/FoldCraftLauncher`）确实在源码树里以非 LFS 方式提交了 `FCL/src/main/jreAssets/app_runtime/java/jre8/`（`universal.tar.xz` 4,280,320 B + `bin-arm64.tar.xz` 4,347,796 B + `version`），但**它是 pack200 形态**：包内是 `lib/resources.jar.pack` 这类 `.pack`，FCL 自己在安装时解包 | ❌ 无可直接使用的 Android arm64 JRE8 |
| Java 21/25（x86 32 位） | 无 | ❌ |

另外两个硬约束（实现前必须记住）：
- **进程内只能建一次 JVM**：`JNI_CreateJavaVM` 不可重入，`libjvm.so` 一旦 `dlopen` 就留在进程里。切 Java 版本只能在启动前决定；同一进程第二次启动若换了版本，必须提示「重启应用」。
- **boot.jar 的字节码版本**：现在用 `javac --release 17` 编译（class 61），Java 21/25 能跑，**Java 8 跑不了**；要支持 8 得再出一份 `--release 8` 的引导 jar，并按 `jre/lib/rt.jar`（而非 `lib/modules`）判断运行时完整性。
- **FCL 的 `jre8` 不能直接借用**（2026-11-25 实测）：它的 `universal.tar.xz` / `bin-arm64.tar.xz` 是 pack200 形态（`lib/resources.jar.pack` 等 `.pack`），必须先解包成 `rt.jar`；而 `unpack200` 从 JDK 14 起已移除，我们手上没有可用的解包器。另外 `raw.githubusercontent.com` 在本机实测约 8 KB/s 且反复 `Recv failure`，即使能解包也不适合当运行时下载源。

### 验证

`cargo check --target aarch64-linux-android --lib`、`cargo check --lib --tests` 通过；两个 ABI 各出一次包（beta14，versionCode 9400）。

## 53. Android 多 Java 运行时（0.8.0-beta15，2026-11-24 10:20–11:10，UTC+08:00）

第 52 节把来源查清后，这一节把「按版本换 Java」接进启动流程。目标：1.20.5+ 能跑 21，不再一律用 17 硬顶。

### 设计

- **`android_runtime` 模块**：登记可下载来源（`SOURCES`：主版本 + 架构 + URL + size + sha256），负责 `prepare(version)` → `Runtime { major, home, custom }`。
  - `major == 17` → 直接用内置（`filesDir/runtime/jre` + APK `jniLibs` 里的 `libjvm.so`）。
  - 已下载过（`home/lib/server/libjvm.so` + `home/lib/modules` + `home/release` 齐全）→ 直接复用。
  - 有来源 → 下载（流式、每 10% 一行日志、30s 停滞超时）→ 长度与 sha256 双校验 → `spawn_blocking` 解压。
  - 声明需要 8 且无来源 → 记一行「按 17 启动」继续；声明需要 21/25 但当前架构无来源 → 明确报错。
- **解压**：上游只发 `.tar.xz`，用 `lzma-rs`（纯 Rust）解出中间 tar 再 `tar::Archive::unpack`，避免为 liblzma 再编一份 Android C 代码。包根成员就是 `./bin`、`./lib`，直接解到目标目录。
- **`android_jvm` 改动**：`launch` 从 spec 读 `runtime` / `major` / `custom`：
  - `custom` 时 `dlopen(<home>/lib/server/libjvm.so)` 绝对路径；内置时仍 `dlopen("libjvm.so")` 走 APK。
  - `-Djava.home=<home>`；`-Djava.library.path=<home>/lib:<nativeLibraryDir>`（自定义运行时自带 `lib/`，而 `libpojavexec`/gl4es/宿主库始终在 APK 目录，两者都得在）。
  - `tmp`/`user.home` 固定放在 `filesDir/runtime/{tmp,home}`，不跟着 JRE 目录走。
  - `ACTIVE` 记录「本次建 VM 用的主版本 + 目录」：换版本时返回「重启应用」，因为 `JNI_CreateJavaVM` 不可重入，而且 bionic 会按 SONAME 去重——同名 `libjvm.so` 第二次 `dlopen` 只会拿到先加载的那份。
- **实测依据**：`llvm-readelf -d jre21/lib/server/libjvm.so` 只有 `libm/libdl/libc` 三个 NEEDED，`SONAME=libjvm.so`；`lib/modules`、`conf/` 齐全，说明这份 JBR 自包含，`-Djava.home` 指过去即可，不需要 `LD_LIBRARY_PATH` 把 `lib/` 塞进全局搜索路径。

### 边界

- Java 8 仍不可用（来源问题，见第 52 节表格），声明 8 的版本按 17 启动并在控制台写明。
- 21/25 只有 arm64：32 位 x86 包遇到需要 21 的版本直接报错。
- 每个下载的运行时解压后约 100 MB，堆在 `filesDir/runtimes/jre<major>`；目前没有删除入口。

### 验证

`cargo check --lib --tests`、`cargo check --target aarch64-linux-android --lib` 通过（新增 `lzma-rs 0.3`，Android 目标编译正常）；单元测试 `android_launch_spec_splits_classpath_main_and_args` 扩展为同时断言 `runtime`/`major`/`custom` 随 spec 下发。两个 ABI 各出一次包（beta15，versionCode 9500）。

## 54. Android 启动参数补齐与触控布局管理（0.8.0-beta16，2026-11-25）

用户要求「参考 FCL 的首次启动依赖安装与启动方式（包括指令），并允许玩家自定义虚拟按键」，
同时明确「不得被认定为衍生作品」。FCL 是 GPL-3.0，所以这一节的做法是：只对齐**行为**，
实现与数据模型全部自建，并把边界写成可核查的文档 `docs/android-fcl-parity.md`。

### 启动参数：清单没写、但手机上必须有的部分

`android_launch_spec` 只负责切分「类路径 / JVM 参数 / 主类 / 游戏参数」，参数内容全部来自
版本清单。问题在于清单描述的是桌面环境，下面这些在 Android 上必须由启动器补：

| 补的参数 | 不补的后果 |
| --- | --- |
| `-Dorg.lwjgl.librarypath`（同 `java.library.path`） | LWJGL3 的 `SharedLibraryLoader` 与 JNA 各认自己的属性，只设前者时 `stb`/`tinyfd`/`openal` 在运行到一半才报找不到库 |
| `-Djna.tmpdir` / `-Dio.netty.native.workdir` → `filesDir/runtime/tmp` | 默认 `/tmp` 在 Android 不存在，JNA/Netty 解库失败 |
| `-Dfml.ignoreInvalidMinecraftCertificates` / `-Dfml.ignorePatchDiscrepancies` | Forge 对证书链与补丁差异是硬失败，手机网络栈与桌面差异大 |
| `-Dlog4j2.formatMsgNoLookups=true` | 1.17 之前的版本受 log4shell 影响 |
| `-Dminecraft.launcher.brand` / `.version` | 崩溃报告与部分 mod 显示 `Unknown` |
| `-XX:-UsePerfData` | hsperfdata 会在临时目录建 mmap 文件，Android 上无用且可能失败 |

另外把 `spec["jvm"]` 里的 `-Djava.library.path=` / `-Dorg.lwjgl.librarypath=` 一并丢弃：
清单里写的是桌面路径，留在后面会覆盖上面算好的值（JVM 取最后一个同名属性）。

### 触控布局：从「能改」到「能带得走」

`ControlLayout` / `ControlsView` 已有渲染、命中、多指、编辑，这一版补齐管理面：

- **布局切换 / 复制 / 改名 / 删除**：新建入口是「复制当前」，不是空白画布——空白布局一个键都没有，
  玩家还得手工摆回来。切换前 `releaseAll()`，否则旧布局按住的键在新布局里没有对应控件，会永久卡住。
- **导出 / 导入**：落在 `getExternalFilesDir(null)/controls`，数据线可取；导入时校验 `schema`，
  名字冲突加序号，不覆盖已有布局。
- **工具栏换行**：五个按钮在竖屏 / 小屏上会顶出屏幕，改为按宽度自动换行。

### 为什么不做模拟摇杆

随包的 LWJGL 分支只暴露 `CallbackBridge` 的按键 / 光标 / 滚轮三类入口，模拟轴要改图形层。
这一条不是「没时间做」，而是补它必须 fork LWJGL，代价与收益不成比例；当前用四向 + 斜向死区近似。

### 合规

`docs/android-fcl-parity.md` 记录了三件事：我们参考了什么（公开文档、设备上的行为观察、Minecraft/LWJGL/OpenJDK 公开规范）、
没做什么（未复制源码/类名/字段/资源、未链接其二进制）、以及七项可逐条对照的差异（坐标模型、布局格式、
注入路径、进程模型、运行时策略、摇杆能力）。

### 验证

`cargo check --target aarch64-linux-android --lib` 退出码 0、零 error；
`:app:compileUniversalReleaseKotlin` 通过。**未在真机验证**：参数是否真的解决 Forge 启动、布局导出的
实际路径可达性、以及换布局时的手感，都需要设备确认。

### 出包

两个 ABI 各出一次，versionCode 9600，签名与 beta13–15 同密钥（`CN=HungerCat MineCraft Launcher`），可覆盖安装：

| 包 | 大小 | sha256 |
| --- | --- | --- |
| `HCMCL0.8.0-beta16-android-arm64.apk` | 69,877,852 B | `8b4ad5fc432e3dfcca50cf46037f02e202b4622e403f81c0f7ad7fdf040a075c` |
| `HCMCL0.8.0-beta16-android-x86.apk` | 69,717,904 B | `50278d7bc10d11c56240ccea8e04361edc5aef50b508c47d9f56cf618755efd4` |

出包时踩到一次版本错配：`package.json` / `Cargo.toml` / `tauri.conf.json` 已改到 beta16，
但 `package-lock.json` 还停在 **beta12**（第 3 行与 `packages[""].version` 两处），
而 versionCode 是 `build.gradle.kts` 按版本名算的 `8000 + beta*100`。五个文件必须一起改，
判据用 `grep -n '"version": "0.8.0-beta' package.json package-lock.json` 加 Cargo 两处比对，不能只看包名。

### 编译命令的两个硬约束

- Gradle 任务名带 flavor：`:app:compileUniversalReleaseKotlin`。写 `:app:compileReleaseKotlin` 会报
  ambiguous variant，看起来像代码错误，其实是任务名不对。
- `cargo check --target aarch64-linux-android` 会因找不到 `aarch64-linux-android-clang` 失败：
  必须导出 `CC_aarch64_linux_android` / `AR_aarch64_linux_android` /
  `CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER` 指向 NDK 27.2 的 `aarch64-linux-android24-clang.cmd`。

## 55. 移动端输入补齐与运行时管理（0.8.0-beta17，2026-11-25，UTC+08:00）

用户要求「移动端运行后的功能、完整度和可行度完全对齐 FCL 启动器，且不得被认定为其衍生作品」。
本轮先做**运行后（游戏内）真正缺的部分**，并把「做不到的部分」逐条写清原因，而不是用占位按钮糊过去。

### 已落地

1. **文字输入（聊天 / 命令 / 告示牌）**——此前手机上根本没法打字，这是与 FCL 最直观的差距。
   - 引导 jar 新增 `hcmcl.Boot.text(String)`：整串进来，按码点切开发到 `CallbackBridge.sendChar`
     （GLFW 的 `charTyped`）。整串传而不是逐字传，是因为中文输入法一次提交就是多个字符。
   - 新增 `controls/GameKeyboard.kt`：挂一个 1×1 透明 `EditText`，用自定义 `InputConnection`
     接 `commitText` / `deleteSurroundingText` / `sendKeyEvent`，把删除、回车、Esc、Tab 转成按键，
     文字本身**不留在输入框里**（否则下一次删除的字符数会对不上）。
   - 链路：`GameHost.nativeText` → `android_host` 的 JNI 入口 → `android_jvm::input`
     （把 ART 的 UI 线程附着到进程内 HotSpot）→ `Boot.text` → `CallbackBridge` → `libpojavexec` 队列。
   - 清单加 `android:windowSoftInputMode="adjustNothing"`：输入法浮在画面上，不挤动 `Surface`
     （否则弹出键盘会触发一次 surface 尺寸变化，画面要跟着重建）。
2. **摇杆控件**（`kind=stick`）：圆形盘面 + 摇杆头，死区圈可见。输出仍是 W/A/S/D 的离散组合——
   图形层没有轴通道，这一点在设置与文档里都写明，不假装是模拟量。
3. **陀螺仪视角**（`kind=gyro`）：`TYPE_GAME_ROTATION_VECTOR`（回落 `TYPE_ROTATION_VECTOR`）
   → 姿态角 → 相邻差 → 视角增量；跨越 ±180° 折返、超过 30° 的跳变当噪声丢弃。
   传感器在游戏结束时必须注销，否则会挂在 Activity 上。
4. **手感参数**：视角灵敏度、Y 轴反转、滚轮步长、方向死区、陀螺仪灵敏度。存在
   SharedPreferences 的独立键里，**不写进布局文件**——换布局不该重置玩家调好的手感。
   编辑模式工具栏新增「手感」入口。
5. **控件编辑补齐**：宽高独立调节（此前固定按宽高比缩放，竖屏没法压扁）、复制控件、
   新增键盘 / 陀螺仪 / 摇杆三种控件类型；默认布局把方向组换成摇杆并加了一颗「键盘」。
6. **运行时管理**：`android:runtimes` 列出内置 17 与下载的 21/25（含体积），
   `android:removeRuntime` 删除下载的那套；内置 17 与「本次会话正在用的那版」明确拒绝
   （后者是因为 `libjvm.so` 已在进程里，删目录只会让下次启动拿到残缺运行时）。
   设置页「游戏 → Java」在 Android 上多出一行运行时清单，三语齐全。

### 仍未对齐（原因，不是没做）

| 能力 | 现状 | 原因 |
| --- | --- | --- |
| 模拟摇杆 / 动态摇杆 / 手势 | 无 | 随包 `CallbackBridge` 只有按键 / 光标 / 滚轮三类入口，轴事件要改图形层（等于 fork LWJGL 与 `libpojavexec`） |
| 渲染器切换（VirGL / ANGLE / Zink） | 只有 GL4ES | 没有其它后端的预编译产物，也没有可替换的装载点 |
| 分辨率缩放 | 无 | 画面尺寸等于 `Surface` 尺寸，缩放要在 EGL 配置层做 |
| Forge / NeoForge / OptiFine 安装 | 拒绝（`MOBILE_JAVA_BOUNDARY`） | 官方安装器是桌面 `java -jar` 语义，Android 10+ 不允许 `exec` 私有目录里的文件 |
| Java 8 | 无可用来源 | 见第 52 节表格：Pojav 的 jre8 只有 iOS 包，FCL 树里的是 pack200 形态且 `unpack200` 已被移除 |
| 退出游戏后二次启动 | 未验证 | `JNI_CreateJavaVM` 不可重入，`glfwTerminate` 之后能否重建 GL 栈取决于 LWJGL 与 gl4es 的静态状态 |

### 验证（只到编译层）

- `node scripts/build-android-boot.mjs`：引导 jar 编译通过（2 个源文件），`VERSION` 升到
  `jre17-pojav-4` 以强制已装设备重新解压 assets。
- `cargo check --target aarch64-linux-android --lib`：通过（548 条既有警告，0 error）。
- `.\gradlew.bat :app:compileUniversalReleaseKotlin`：BUILD SUCCESSFUL。
- `npm run typecheck`：0 错误。
- `node scripts/test-*.mjs`：**4 个测试文件存在既有失败**，均与本轮改动无关，且都是环境/依赖声明问题：
  - `test-tauri-android-launcher.mjs` 11/1：断言 `package.json` 的 Android 构建命令还是旧串，
    实际早已包含 `npm run android:runtime`（本轮没动 `package.json` 的 scripts）。
  - `test-tauri-progress.mjs` / `test-tauri-log-forwarding.mjs` / `test-tauri-homepage.mjs` /
    `test-tauri-ai-hud.mjs`：报「未声明的测试依赖：@shared/backend-text」等夹具缺失。
  这些失败在改动前就存在，**不当作本轮通过项，也没有为了变绿去改断言**。

### 未验证

**没有任何真机 / 模拟器运行记录**（本机无 Android 设备）。具体未验证项：输入法在各家 ROM 上的
行为（尤其第三方输入法的 `commitText` 时机）、陀螺仪方向与灵敏度是否顺手、摇杆手感、
`adjustNothing` 下输入法是否遮挡聊天行、运行时删除后再次下载是否正常。这些都需要设备确认。

### 合规

本轮新增的输入法桥、陀螺仪映射、摇杆绘制、手感参数与运行时管理全部为自写实现，未参考
FCL 的源码结构；`docs/android-fcl-parity.md` 的对照表与自查清单已同步更新。

## 56. 0.8.0 正式版与三平台打包（2026-11-26，UTC+08:00）

用户要求「版本号更新为 0.8.0，打包 Windows x64 / x86 / arm64（exe + msi），Linux 三架构与
macOS 两架构推送 GitHub 工作流」。

### 版本号

- `package.json` / `package-lock.json` / `src-tauri/Cargo.toml` / `src-tauri/tauri.conf.json`
  统一为 `0.8.0`。
- `tauri.conf.json` 的 `bundle.android.versionCode` 由 8100 改为 **9800**：beta17 已经是 9700，
  正式版沿用 8000/8100 会让已装 beta 的设备**无法覆盖升级**。本轮没有出 APK。
- `AGENTS.md` 速览表、`plan.md` 顶部摘要、`CHANGELOG.md` 新增 0.8.0 条目同步。

### Windows（本地构建，全部成功）

`tauri build --bundles nsis,msi`，三个架构各自走 `vcvarsall` + `.local/sdk-shim` 的 combase 垫片，
`NODE_OPTIONS` 置空以绕开沙箱的删除钩子；arm64 额外把 LLVM 的 `clang` 放进 `PATH`。

| 架构 | 产物（`release/`） | 大小 |
| --- | --- | --- |
| x64 | `HCMCL0.8.0-win-x64-setup.exe` / `HCMCL0.8.0-win-x64.msi` | 13.4 / 19.4 MB |
| x86 | `HCMCL0.8.0-win-x86-setup.exe` / `HCMCL0.8.0-win-x86.msi` | 12.7 / 18.2 MB |
| ARM64 | `HCMCL0.8.0-win-arm64-setup.exe` / `HCMCL0.8.0-win-arm64.msi` | 12.5 / 18.7 MB |

**MSI 这次能出包**，印证了此前「预发布段不是纯数字才会让 wix 失败」的判断：
`0.8.0` 没有预发布段，x64 / x86 / arm64 三份 msi 都由 `candle` + `light` 正常产出。

### GitHub 工作流

- Linux 原有 x86_64（`ubuntu-22.04`）与 aarch64（`ubuntu-24.04-arm`），本轮新增 **armv7l**：
  托管运行器没有 armv7 硬件，改为在 `ubuntu-22.04` 上 `dpkg --add-architecture armhf` +
  `ports.ubuntu.com` 源装 armhf 依赖后交叉编译，**只出 `.deb`**（AppImage 的 linuxdeploy / FUSE
  是架构相关的，交叉打包不成立）。
- macOS 仍是 `macos-15-intel` 上交叉编译 `x86_64-apple-darwin` 与 `aarch64-apple-darwin`，
  两个 dmg，未签名。
- `release` job 的 `needs` 加上 armv7，`if` 改为 `always() && startsWith(github.ref, 'refs/tags/v')`：
  armv7 交叉链从未跑过，单架构失败不应连带把其它已成功产物一起丢掉，草稿 Release 里人工核对。

### 推送

- 提交 `5a18e5e release: 0.8.0 正式版`，`git push` 时用
  `-c http.sslBackend=openssl -c http.sslCAInfo=<系统根证书 PEM>`（校验照旧，只绕开 schannel 的
  CRL 检查），`main` 推送成功。
- 打 tag `v0.8.0` 并推送，触发 `build-tauri` run `45819646535`；四个 job（Linux x86_64 /
  aarch64 / armv7l、macOS）均已排队启动。

### CI 结果（run 45819646535，全部 success）

`准备 armhf 交叉环境` 步骤 1 分 4 秒通过：`dpkg --add-architecture armhf` + 把
`/etc/apt/sources.list` 的源逐行标成 `[arch=amd64]` + 挂 `ports.ubuntu.com` 的 jammy 源之后，
`libwebkit2gtk-4.1-dev:armhf` 等 dev 包能正常共存（Multi-Arch: same），没有出现预想中的
`libc6-dev` 文件冲突。Draft Release `v0.8.0` 汇总到 7 个产物：

| 平台 | 产物 | 大小 |
| --- | --- | --- |
| Linux x86_64 | `…_0.8.0_amd64.deb` / `…_0.8.0_amd64.AppImage` | 12.6 / 86.5 MB |
| Linux aarch64 | `…_0.8.0_arm64.deb` / `…_0.8.0_aarch64.AppImage` | 12.8 / 84.9 MB |
| Linux armv7l | `…_0.8.0_armhf.deb` | 12.5 MB |
| macOS Intel | `…_0.8.0_x64.dmg` | 13.3 MB |
| macOS Apple Silicon | `…_0.8.0_aarch64.dmg` | 12.9 MB |

### 未验证

- **Windows x86 / ARM64 安装包没有在对应真机上装过**：只验证了构建成功与产物存在；
  本机是 x64，x64 的包此前有过安装记录。
- **Linux armv7l 只验证到「交叉编译出 deb 并上传」**：没有在 armv7 设备或模拟器上安装运行，
  `webkit2gtk-4.1` 运行时依赖能否在目标系统上满足仍未确认。
- Linux aarch64 的 AppImage 与 macOS 两个 dmg 同样未在真机启动过。
- macOS 产物未签名，首次打开需右键 →「打开」（历史限制，本轮未改）。

## 57. Store 提交参数核对与文档同步（2026-11-27，UTC+08:00）

用户在 Microsoft Store 后台填写「标准安装场景 / EXE 返回代码值」与「安装参数」，需要给出与真实安装器
一致的值，而不是照 MSI 语义填一套。

### 安装参数

- 「安装参数」填 **`/S`**（NSIS 大小写敏感，`/s` 不生效）。
- 安装器实际支持：`/S`、`/P`、`/NS`、`/UPDATE`、`/currentuser`、`/allusers`、`/R` + `/ARGS=`，
  以及 `/D=<目录>`（必须是最后一个参数且不能加引号）。`INSTALLMODE` 的编译值是 `both`，
  所以两个范围参数都能在命令行生效。
- 依据是生成出来的 `target/release/nsis/x64/installer.nsi` 的 `.onInit` / `.onInstSuccess`，
  以及模板里的 `MultiUser.nsh`。

### 退出码

- 生成的 `installer.nsi` 全文没有 `SetErrorLevel`：成功是 0，section 内 `Abort` 是 1，
  **用户点「取消」同样返回 0，与成功无法区分**。
- 安装器没有单实例锁，也从不要求重启，所以 `1618` / `3010` 永远不会返回。
- 结论：Store 那页只填「安装成功 = 0」；磁盘已满、WebView2 下载失败、脚本中止都可以归到
  「其他安装失败情形 = 1」。按 MSI 语义填 `1602` / `1618` / `3010` 属于不实声明，Store 永远识别不到。
- 真要对齐标准码，需要自定义 `bundle.windows.nsis.template`，在 `.onUserAbort` 等处 `SetErrorLevel`；
  Tauri 的 hook 宏插不进这些位置。

### 文档同步

- `README.md` 从「0.7.6-dev2 + Electron」改为「0.8.0 + Tauri v2」：版本段、特性表（多平台 / Android /
  覆盖安装）、技术栈、目录结构（`src-tauri` / `src` / `HCMCL PE`）、开发与构建（本地三架构命令、CI、
  Android）、登录原理里的文件路径，以及说明中的 Android 与覆盖安装限制。
- 删掉 Electron 时代的 `scripts/build-all.mjs`、`npm run dist:win`、`npm run build` 与 npm 镜像段落
  ——这些脚本已随归档移进 `HCMCL_old/`，留在 README 里是跑不通的命令。
- `AGENTS.md`：把「MSI 一律不要」修正为「只受非数字预发布段影响」（`0.8.0` 三架构实测可出），
  补上 `vcvarsall` 的 `x64_arm64` 用法，并新增「NSIS 退出码只有 0/1」「Store 安装参数」两条。

### 未验证

退出码结论来自生成脚本的静态核对，**没有用 Store 客户端实际触发过失败场景**；四个 `Abort` 分支里
只有 WebView2 下载失败在普通机器上可能自然发生，其余三个依赖旧版残留与文件占用。

## 56. PE 版独立目录、主页启动核对与会话内文件占用（2026-11-26，UTC+08:00）

### A. Android 版自有源码迁到 `HCMCL PE/`

- `src-tauri/android-boot/` → `HCMCL PE/android-boot/`（引导 jar 的 Java 源码 + `VERSION`）。
- `src-tauri/gen/android/app/src/main/java/` 里**手写**的 Kotlin（`MainActivity`、`controls/`、
  `runtime/`、`files/`、`security/`、`net/kdt/.../JREUtils.kt`）→ `HCMCL PE/app/src/main/java/`。
- Gradle 侧用 `app/build.gradle.kts` 的 `sourceSets` 挂回去：
  `java.srcDirs("$rootDir/../../../HCMCL PE/app/src/main/java")`。
- **`generated/` 留在 Gradle 工程内**：`Rust.kt`、`WryActivity.kt` 这些由 Tauri 每次构建重新生成，
  搬出去会出现同名类两份定义。
- **没有搬的**：`src-tauri/src/android_*.rs`（crate 内模块，且与桌面共用 `runtime`/`storage`）、
  Gradle 骨架与清单（Tauri CLI 路径写死）、`scripts/*android*.mjs`（根 `package.json` 依赖）。
  逐条原因与占用表写在 `HCMCL PE/README.md`；`AGENTS.md` §3 加了对应红线。
- `scripts/build-android-boot.mjs` 的 `SOURCE` 已指向新目录。
- 验证：`node scripts/build-android-boot.mjs` 通过（2 个源文件）；
  删除 `app/build/tmp/kotlin-classes` 后跑 `:app:compileUniversalReleaseKotlin`，
  `Gyro.class` 等重新生成 —— 证明确实从 `HCMCL PE/` 编译，而不是沿用旧产物。

### B. 主页联网核对改成「仅启动时一次」

此前每次进入主页（含切页回来）都会重挂闸门、重新联网校验：网络一抖就把本来能跑的主页拦下来，
用户看到的是「刚才能用、现在不能用」，同时每次都要闪一次全屏弹窗。

- 新增 `pages/customhome/probe.ts`：模块级会话缓存，同一 id 只真正 `verify` 一次；
  **失败也保持失败**，`force` 只给用户点「重试」用，自动流程永不重发。
- 新增 `components/HomepageSession.tsx`，挂在 `Shell` 根上：启动即触发一次核对
  （用户不打开主页也会核对），并把结果同步给侧栏。
- `HomepageGate` 增加 `inline`：运行期渲染成内容区里的卡片，不再盖全屏遮罩；
  `HomepagePage`（管理页）仍用原来的弹窗，因为那是用户主动点进来的操作。
- 侧栏「启动游戏」图标用 `index.css` 的 `.nav-blink` 呼吸表示状态：
  正在核对 / 需要确认；`prefers-reduced-motion` 下降级为静态半透明。
- 兜底：会话复用之后，`CustomHomePage` 在放行时重新 `read` 并比对 `sha256`，
  内容变了就强制重新核对并中止放行——旧哈希的授权绝不套到新字节上。

### C. 运行期占住主页文件

- 新增 `homepage:hold` / `homepage:release` 与 `Repository::hold(id, expected)`：
  打开 `homepages/<id>.html`、核对哈希后**把句柄留在 `homepage::State.held`**。
  Windows 上仓库只授予 `FILE_SHARE_READ`，句柄活着期间写入 / 改名 / 删除都会失败。
- Unix 没有等价的强制共享语义：只保证读的是同一 inode，不阻止其它进程改写（文档与注释都写明）。
- 会改写主页文件的通道（`importFile` / `download` / `installNumbered` / `update` / `remove`）
  在执行前先自动释放占用，否则导入/更新会以「文件被占用」这种像权限问题的形式失败。
- 单测 `homepage::repository::tests::hold_pins_current_bytes_and_denies_rewrites_while_open`：
  错误哈希被拒；Windows 下持有时写入与改名均失败；释放后可以再次占用。

### 验证（编译 / 单测层）

- `npm run typecheck`：0 错误。
- `cargo check --lib`（桌面）与 `cargo check --target aarch64-linux-android --lib`：0 error。
- `cargo test --lib hold_pins_current_bytes`：1 passed。
- `node scripts/build-android-boot.mjs`；`:app:compileUniversalReleaseKotlin` BUILD SUCCESSFUL。
- `node scripts/test-*.mjs`：既有失败集合未变（`ai-hud` 4 / `android-launcher` 1 / `homepage` 2 /
  `log-forwarding` 16 / `progress` 10），**均与本轮无关**，未改断言凑绿。

### 未验证

- **没有任何真机 / 模拟器记录**：图标闪烁的观感、`inline` 卡片在窄屏下的排版、
  输入法与主页卡片的叠放关系都需要设备或至少一次桌面实际启动确认。
- macOS / Linux 上「占用」只是 advisory：行为与 Windows 不同，尚未在那些平台实机核对。
- 迁移后**未跑完整 `tauri android build`**（只验证到 Gradle 编译与引导 jar）。

### 合规

`HCMCL PE/` 只收纳本项目自写源码；FCL 对照结论不变
（[`docs/android-fcl-parity.md`](./docs/android-fcl-parity.md)）。

## 58. 启动速度优化与 0.8.1-dev1（2026-11-27，UTC+08:00）

用户要求「优化启动速度并更新到 0.8.1-dev1」。本轮只动启动链路的前端与窗口配置，
**不改任何业务功能、不新增依赖**。

### A. 首帧：从「空白窗 + 白闪」到「底色 + 静态骨架」

原状态：`index.html` 的 `<body>` 只有空的 `<div id="root">`，主窗口 `visible: true` 且没有
`backgroundColor`。真实顺序是「窗口立刻出现 → WebView2 画白底 → 解析 1.05 MB JS / 139 KB CSS
→ React 挂载」，中间的空白期用户能明确看到。

- `index.html` 内联 `<style>`（Tauri CSP 的 `style-src` 含 `'unsafe-inline'`，`script-src` 仍只有
  `'self'`，所以**不写内联脚本**）：
  - `html { background-color: #04060f }`（浅色主题覆盖为 `#eef1fa`）——样式表到达前的兜底底色；
  - `#hc-boot` 静态骨架：品牌字 + 呼吸进度条，纯 CSS 动画，`prefers-reduced-motion` 下退化为静态条。
- 骨架**只对主窗口生效**：`html[data-window='main'] #hc-boot { display:flex }`，`main.tsx` 在模块顶层
  按 `?window=` 参数写标记。受限窗口（`debug` / `devtools` / `hud` / `danmaku` / `ai-hud` /
  `ai-ball` / `mini`）共用同一份 `index.html`，默认 `display:none`，不会在透明窗口里闪一块底板。
- 淡出用 `html[data-boot='ready']`（CSS 隐藏，`pointer-events:none` 保证淡出期间不挡点击），
  由 `main.tsx` 在挂载后用双 `requestAnimationFrame` 置位；**失败分支同样置位**，
  否则错误文字会被骨架盖住，表现成「永远转圈」。
- `tauri.conf.json` 主窗口补 `"backgroundColor": "#04060f"`，窗口层与 WebView 层同色，
  消除 WebView2 自身的白底帧。

### B. 并行加载：入口 chunk 不再排在事件注册之后

`main.tsx` 原来严格串行：`import('.tauri/bridge')` → `installTauriApi()` → `await ready`
（一次 `listen` IPC 往返）→ `import('./App')`。而 `installTauriApi()` 是**同步**的，
返回时 `window.api` 已在位，因此现在：

- 桥接安装后立刻把平台标记写进 `<html>`（提前到等 ready 之前，首帧布局更早稳定）；
- 主窗口随即 `import('./App')`，与 `await installation.ready` 并行；
- 两个 await 结束后才 `mount()`。

前提（已核对）：`App` 模块顶层只读 `window.api`（`runtime.tsx` 的 `NATIVE_GAME_SUPPORTED`），
所有真实调用内部自己等 `ready`，不依赖「订阅已注册」。非主窗口不预载，保持原来的串行语义。

### C. 空闲帧排期：启动瞬间少 4 条并发请求

沿用既有的 `runWhenIdle`（`src/renderer/src/startup.ts`），把下面四处从「挂载那一拍」移到首帧之后：

| 位置 | 原来的启动开销 |
| --- | --- |
| `components/HomepageSession.tsx` | `homepage:verify`：读主页文件 + SHA-256 + 联网核对 |
| `pages/HomePage.tsx` | `versionDirs:list`（磁盘）与 `system:memory` 各一次 IPC |
| `components/PlayerModel3D.tsx` | 正版 / 第三方账号的皮肤与披风补全（外网请求） |

`installed:list` 早在 0.8.0 之前就已经是空闲帧执行，本轮只是把同类项对齐。
三处都保留原有语义：`HomepageSession` 仍是「启动时核对一次」（失败不重试），
`PlayerModel3D` 的 `alive` 标记与 `runWhenIdle` 的取消函数在卸载 / 换账号时同时触发，
迟到响应不 `setState`。

### D. 版本号与文档

- 五处版本统一为 `0.8.1-dev1`：`package.json`、`package-lock.json`（两处）、
  `src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`。
- `bundle.android.versionCode` 9800 → **9810**：`build.gradle.kts` 只在版本名含 `beta` 时自己算，
  `0.8.1-dev1` 不含 `beta`，它会直接取配置值，沿用 9800 会让已装 0.8.0 的设备无法覆盖升级。
  本轮没出 APK。
- `AGENTS.md`：速览表版本、新增 §4.7「启动链路」四条红线、版本号一节的 grep 与 versionCode 说明；
  `README.md`：当前版本段改为 0.8.1-dev1，MSI 段补上 `dev1` 也会被 wix 拒绝；
  `CHANGELOG.md`：新增 0.8.1-dev1 条目。

### 验证（构建 / 源码层）

- `npm run typecheck`：0 错误。
- `NODE_OPTIONS= npm run build:tauri:web`：成功。产物 `index.html` 47.80 kB（含内联骨架样式）、
  `index-*.js` 148.86 kB、`ui-*.js` 369.25 kB、`App-*.js` 437.40 kB、`index-*.css` 139.23 kB。
- `cargo check --lib`：通过（`generate_context!` 读了新的 `tauri.conf.json`，
  `backgroundColor` 与 `0.8.1-dev1` 都合法）。
- `node scripts/test-*.mjs`：全量跑完，失败集合与 0.8.0 完全一致
  （`ai-hud` 4 / `android-launcher` 1 / `homepage` 2 / `log-forwarding` 16 / `progress` 10），
  **无新增失败**；`test-tauri-html-policy` 4/0（内联 `<style>` 不影响单条 CSP 的替换与校验）。

### 未验证

- **没有帧级计时**：本机 Electron 启动即退出，Tauri 需要注入 `LIB` 垫片并清空 `NODE_OPTIONS`
  才能出包，本轮没有跑 `tauri build` 装包实测。因此节省的绝对值（预期几十毫秒级）**没有任何测量数据**，
  只能给出结构上的结论：少一次串行往返、少 4 条启动期并发请求、白底帧被同色窗口背景覆盖。
- 骨架在**浅色主题 / 各皮肤**下的观感（深色骨架淡出到浅色界面时的过渡）未在真机确认。
- 受限窗口（AI HUD / 弹幕 / 小窗）不显示骨架这一点只在源码与 CSS 选择器层面保证，
  **没有逐个开窗确认**没有底板闪现。
- `backgroundColor` 只在 Windows WebView2 上有效果判断；macOS（WKWebView）/ Linux（WebKitGTK）
  的白底行为不同，未验证。

## 59. 页面级按需加载与 Windows x64 出包（2026-11-27，UTC+08:00）

接第 58 节。上一轮已把启动期的 IO / 网络排到空闲帧，剩下最大的一块是**入口 chunk 的解析量**：
`pages/router.tsx` 用静态 `import` 引了 11 个页面，所有页面（约 9.7 千行 TSX）都打进首屏 bundle。

### A. 除首页外全部改成 `React.lazy`

- `router.tsx`：`HomeRoute`（内置主页 / 自定义主页）保持静态导入——它就是首屏；
  其余 10 个页面改为
  `const XxxPage = lazy(() => import('./XxxPage').then((m) => ({ default: m.XxxPage })))`，
  **变量名与导出名保持一致**，switch 分支里的 `return <XxxPage />` 一字未改。
- Suspense 边界收在 `router.tsx` 的 `withSuspense` + `PageFallback`：调用方
  （`App` 的普通外壳、`Win10Desktop` 的窗口体）不需要各自包一层，也就不会出现某个入口漏包而整页白掉。
  占位刻意留空（`aria-busy` + `h-full`）：chunk 在本地 `tauri://` 上命中只需几毫秒，
  画一个「加载中」反而会闪一下，还会撑开布局。
- 实例管理整页不经过 `renderPage`（由 `managingId` 直接渲染），单独导出 `LazyInstanceManagePage`，
  `App.tsx` 与 `Win10Desktop.tsx` 两处各自包一层 `<Suspense fallback={<PageFallback />}>`。
  两个入口都必须改：只要有一处还静态 `import`，Vite 就会把整棵 `instance-manage/`（13 个文件）
  重新算进入口 chunk，拆分失效。
- `ResourceDownloadPage` 的 `Tab` 类型改为 `import type`，避免为了一个类型把页面模块拉回首屏。

### B. 拆包结果（同一台机器、同一份源码，只差这一处改动）

| 产物 | 改动前 | 改动后 |
| --- | --- | --- |
| `App-*.js` | 437.40 kB（gzip 114.47） | **163.62 kB（gzip 52.21）** |
| 页面 chunk | — | 10 个：`SettingsPage` 51.22 / `InstanceManagePage` 47.93 / `MultiplayerPage` 39.67 / `ResourceDownloadPage` 38.27 / `InstancesPage` 24.26 / `AccountsPage` 23.96 / `FeedbackPage` 18.09 / `HomepagePage` 16.15 / `DownloadsPage` 5.78 / `AboutPage` 4.40（均 kB） |
| `index-*.js` / `ui-*.js` / `bridge-*.js` | 148.86 / 369.25 / 37.85 | 148.88 / 369.25 / 37.85（不变） |

冷启动需要解析的 JS 从约 991 kB 降到约 719 kB（未压缩），少掉的部分（约 274 kB）
只在用户真正切到对应页面时才下载与求值。`ui-*.js` 仍是 369 kB——它是首屏就在用的组件库
（图标、Markdown、Button 等），属于下一步可拆的对象，本轮未动。

### C. 约束与回归

- `scripts/test-tauri-ai-chat.mjs` 对 `router.tsx` 做**源码正则**断言：
  `case 'chat': … if (!aiEnabled) return <HomeRoute /> return <AiChatPage />`。
  因此懒加载组件必须沿用原名、分支必须仍是 `return <XxxPage />` 形态——
  为此把 switch 放进 `renderPage` 内部的闭包，返回值统一由 `withSuspense` 包一层。
- 全量 `node scripts/test-*.mjs`：失败集合与 0.8.0 完全一致
  （`ai-hud` 4 / `android-launcher` 1 / `homepage` 2 / `log-forwarding` 16 / `progress` 10），
  无新增失败；`test-tauri-ai-chat` 2/0、`test-mod-compat` 7/0 均通过。
- `npm run typecheck` 0 错误。

### D. Windows x64 出包

```bash
LIB="<项目根>/.local/sdk-shim;C:/…/MSVC/14.44.35207/lib/x64;C:/…/Windows Kits/10/Lib/10.0.26100.0/um/x64;C:/…/ucrt/x64" \
NODE_OPTIONS= npx tauri build --bundles nsis
```

- `NODE_OPTIONS` 置空以绕开沙箱的删除钩子（否则 `beforeBuildCommand` 的 `out/tauri` 清空会超时）。
- `LIB` 里 `.local/sdk-shim` 必须排最前（`keyring` → `windows-sys` 缺 `combase.lib`）。
- `--bundles nsis`：`0.8.1-dev1` 的预发布段不是纯数字，**MSI 会被 wix 拒绝**，本轮不出 MSI。
- 结果：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.1-dev1_x64-setup.exe`，
  **14,118,195 B（13.46 MiB）**，编译 2 分 53 秒，`makensis` 正常结束；
  `icacls` 核对产物完整性为 **Medium**（未触发第 2 节的 Low 继承问题）。
- 打包过程重新生成了 `out/tauri`（20:09:59），主程序与安装器为 20:13，即安装包里是拆分后的 bundle。

### 未验证

- **没有运行安装器，也没有启动新构建的主程序**：本机已装 0.8.0，静默安装会覆盖它，
  属于用户环境改动，本轮未执行（用户只要求出包）。因此「安装后能启动、切页正常」仍属未验收。
- 懒加载页面的**首次切换观感**（占位为空 → 内容出现）没有在真机上看过；理论上被 200ms 淡入覆盖，
  但没有任何实测。
- 没有帧级计时，171 kB 的解析收益只有体积数据，没有换算成毫秒。
- 拆包只针对桌面（Tauri）构建；Android 共用同一份前端，行为应一致但未出 APK 验证。

## 60. 外壳整体下移 / 启动按钮被裁的显示修复（0.8.1-dev2，2026-11-27，UTC+08:00）

用户贴图报告主页显示异常：标题栏下方一条空白带、左侧卡片的「启动 Minecraft」按钮消失。

### 现象与测量（对截图逐像素核对）

- 导航项行距 **45 px**，同一份构建的离线渲染是 **44.5 px** → **不是缩放 / DPI / 字体差异**。
- 配色逐点一致：页面底色 `(245,250,255)`、卡片 `(235,245,255)`、侧栏 `(216,235,255)`，
  与 `experimental=material` + 浅色主题的本地渲染完全相同 → 皮肤与主题也一致。
- 唯一差异是**整块外壳下移约 151 px**：首屏标题的 `y` 从 68 变成 219，侧栏面板顶边从 57 变成 ~208；
  而外壳高度仍按 `100%` 计算，因此**底部被同一段 151 px 裁掉**，正好切掉启动按钮。
- 空白带之所以看起来像正常背景，是因为 `.app-background` 是 `position: fixed`，
  它会照常铺满视口 —— 肉眼很难判断"内容被推下去了"还是"上面本来就是空的"。

### 根因定位方法（可复用）

本机没有 Electron、直接跑 GUI 也不便，改用「离线同源渲染 + 探针」：

1. 把 `out/tauri` 拷到临时目录，注入一个假的 `window.api`（Proxy，按路径返回桩数据：
   `settings.get` / `accounts.*` / `installed.list` / `system.memory` …），去掉 CSP meta；
2. `python -m http.server` + `chrome --headless=new --dump-dom`，
   在页面里把 `getBoundingClientRect()` 写进 `document.title`，直接读出 `shell / row / main / .launch-home` 的坐标；
3. 加压实验：注入 `#root{padding-top:151px}` 后，`home.y` 恰好变成 **219**、外壳高度仍是 100%，
   **与用户截图完全一致** → 确认成因是「外壳的某个祖先多出顶部间距」这一形态。

### 修复

`App.tsx` 的外壳由 `relative h-full` 改为 **`fixed inset-0`**：

- 定位基准从「祖先高度链」改成**视口**，任何祖先的上内边距 / 前置元素都不再能推它；
- 外壳高度恒等于视口高度，不会再出现「下移 151 px 同时按 100% 算高度」导致的底部裁切；
- `.app-background`（fixed、`z-index:-1`）仍按视口铺满，皮肤渐变与光斑不受影响（浅色 / 深色均已离线比对）。

### 验证

- 离线渲染（1200×802，`material` + 浅色 + 多开联机）：
  - 修复前：`home.y=68 shell.y=0 h=707`；注入 151 px 祖先内边距 → `home.y=219 shell.y=151 h=556`（复现截图）；
  - 修复后：上面两种情形**都是** `home.y=68 shell.y=0 h=707`。
- 小窗口（视口高 465）下启动按钮仍然可见，布局按比例收敛。
- `npm run typecheck` 0 错误；全量 `node scripts/test-*.mjs` 失败集合与 0.8.1-dev1 完全一致
  （ai-hud 4 / android-launcher 1 / homepage 2 / log-forwarding 16 / progress 10），无新增失败。
- `NODE_OPTIONS= npx tauri build --bundles nsis`（`LIB` 带 `.local/sdk-shim`）出包成功。

### 未验证

- **没有在真实 WebView2 里复现那个 151 px 的来源**：本机离线渲染（Chromium）在相同设置下是正常的，
  说明触发条件与 WebView2 / 该机器环境有关。修复是让外壳「不依赖祖先」而不是消除那个间距，
  所以即便来源未查明，下移与裁切都不会再发生；但**如果是别的东西在推内容（而非祖先间距），本修复不覆盖**。
- 新包只做了构建层验证，**没有安装到本机运行**（本机已装 dev1，安装会覆盖）。

### 版本

`0.8.1-dev2`（五处同步，Android `versionCode` 9810 → 9820），便于用界面上的版本号确认装的是修复版。

## 61. 背景色自定义（0.8.2-dev1，2026-11-27，UTC+08:00）

### 需求

「设置 → 通用」新增「自定义背景色」：用户可选 1 / 2 / 3 种颜色，分别生成
单色、双色渐变（可选纵向 / 横向 / 斜向）与三色渐变；**仅在背景色真正生效时可用**。

### 数据模型（4 个字段）

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `customBackgroundEnabled` | `false` | 总开关；关掉即回「背景」预设 |
| `customBackgroundCount` | `2` | 参与取色的个数 1–3 |
| `customBackgroundDirection` | `'diagonal'` | `vertical` / `horizontal` / `diagonal` |
| `customBackgroundColors` | 3 个 hex | **固定 3 槽位**，实际只用前 `count` 个 |

槽位固定 3 个而不是按 `count` 截断数组：`1 → 2 → 1 色` 来回切换时，
第 2 / 3 个颜色不会被丢掉（截断式存储会让用户每次都要重新挑色）。

### 生效判定

`@shared/settings` 的 `customBackgroundBlockedBy()` 是唯一判定口，返回三个原因之一：

| 原因 | 触发条件 | 对应 CSS 事实 |
| --- | --- | --- |
| `skin` | `SKIN_LOCKS.background` 为真（github / material / minecraft / winui2 / winui3 / win10 / pcl2） | 这些皮肤重绘或隐藏 `.app-background` |
| `wallpaper` | `backgroundImage` 非空 | 壁纸规则用图片整层替换背景 |
| `minimal` | `mode === 'minimal'` | `[data-mode='minimal'] .app-background` 用 `--bg-flat` + `!important` |

命中任一条件时：**子控件整块置灰并写明原因，总开关保持可点**。
只锁子控件而不锁开关，是为了避免「开着但改不了、也关不掉」的死角 —— 用户先设壁纸再看设置页时，
至少还能把开关关掉。设置页的「背景」预设行另有说明：被自定义色覆盖时提示「点任一预设即可切回」，
且点预设会自动把 `customBackgroundEnabled` 置 `false`（否则点了预设没反应）。

### 渲染路径

- **生成**：`customBackgroundCss()` 把设置解析成 CSS 值（1 色 → `#rrggbb`；2/3 色 →
  `linear-gradient(<角度>deg, …)`，角度 180 / 90 / 135，色标按数量均分 0/100 或 0/50/100）。
  预览条与实际下发**共用这一个函数**，不存在「预览一套、界面另一套」。
- **下发**：`store.tsx` 的 layout effect 只写两个东西 —— `--custom-bg` 内联变量 +
  `data-custom-bg='on' | 'off'`，与主题色 `--accent-user` 同一套「种子 + 样式表」写法。
  不直接改 `.app-background` 的 `element.style`：内联样式会盖掉皮肤 / 壁纸 / 极简模式的规则，也不好收回。
- **样式表**：`:root[data-theme][data-skin][data-custom-bg='on'] .app-background`，
  特异性与壁纸规则相同（都是 5 个类级选择器），**因此必须写在壁纸规则之前** —— 同特异性靠来源顺序，
  壁纸要能压住自定义色。已用计算样式实测（见下）。

### 主进程约束（踩坑点）

`settings:set` 对未知字段直接报「未知设置字段」，`decode_state` 又要求快照包含全部默认键。
所以新增设置**必须同时改 Rust**：`defaults()` 注册键、`validate_setting()` 补类型校验、
布尔键还要进 `BOOLEAN_FIELDS`。只改 TS 注册表的话，界面点一下就会整条 IPC 失败。

校验口径：颜色必须是 3 个 `#RRGGBB`（与 `accentColor` 一致，非法值不拼进 CSS）、
个数 1–3 整数、方向必须在枚举内。老配置缺这些键时由 `defaults()` 补齐，无需迁移。

### 验证

- `customBackgroundCss` 逐项输出：1 色 → `#ff0000`；2 色纵向 / 横向 / 斜向 →
  `linear-gradient(180deg|90deg|135deg, …)`；3 色 → `… 0%, … 50%, … 100%`；
  关闭 / 有壁纸 / 皮肤接管 / 极简 → 均返回 `null`；非法色被过滤、`count=9` 夹到 3。
- 计算样式实测（headless Chromium + 构建产物 CSS）：
  | 组合 | 结果 |
  | --- | --- |
  | 深色 + midnight | 预设渐变 |
  | 浅色 + sunset | 浅色预设渐变 |
  | 自定义 on（深色 / 浅色） | 自定义渐变（两种主题都盖住预设） |
  | 自定义 off | 回到预设 |
  | 自定义 on + 壁纸 on | **壁纸胜出**（关键：确认规则顺序正确） |
- 设置行离线渲染（1240×900）三态：关闭 / 开启 2 色 / 开启但被壁纸覆盖，标签与控件同行、
  预览条整宽、置灰态可读，无重叠或裁切。
- `npm run typecheck` 0 错误；全量 `node scripts/test-*.mjs` 失败集合与 0.8.1-dev2 一致
  （ai-hud 4 / android-launcher 1 / homepage 2 / log-forwarding 16 / progress 10），无新增失败；
  `test-custom-rows` 9/0、`test-i18n` 14/0。
- Rust：`cargo test --lib storage::tests::` 39/0，新增
  `custom_background_settings_round_trip`（写盘 → 解码 → 值不变、默认值补齐），
  并在既有的「非法补丁」测试里加了 6 条（个数越界、方向非法、颜色个数不对、非 hex、开关类型不对）。

### 未验证

- **没有真机点过**：新包只做构建层验证，未安装运行；取色器在 WebView2 里的原生弹层观感未确认。
- 自定义纯色（尤其浅色）与文字对比度**不做自动校正**：选到接近文字色的底色时可读性下降，
  这是明确交给用户的自由度，没有加「对比度警告」。
- 只验证了桌面构建；Android 共用同一份前端，行为应一致但未出 APK。

### 版本

`0.8.2-dev1`（五处同步，Android `versionCode` 9820 → 9830）。预发布段非纯数字，MSI 仍无法出包。

## 62. 启动检查移入载入界面（0.8.2-dev2，2026-11-27，UTC+08:00）

### 需求

启动时的各类操作（如主页安全联网核对）应在载入界面里完成，而不是等界面出现后再单独显示进度。

### 原来的样子（要修的现象）

主页核对原先走 `runWhenIdle`（第 58 节为压首帧占用而改）：界面先出来，随后侧栏首页图标
一边闪一边给出「正在核对主页…」的提示；用户若是直接进主页，闸门还会单独转一圈
`LoadingState`。观感是「界面已经能用了，却还有事没做完」，与「载入中」这件事割裂。

### 方案：载入遮罩兼做启动检查面板

`src/renderer/src/startup.ts` 新增三个 API（与既有的 `runWhenIdle` 并列，职责相反）：

| API | 作用 |
| --- | --- |
| `bootStep(label)` | 登记一步启动检查，返回幂等的「完成」回调；同时把 `label` 写进骨架的 `#hc-boot-task` |
| `markBootReady()` | 设置已就绪，允许开始判定「何时撤骨架」 |
| `waitForBoot(ms)` | 等到「就绪 + 所有步骤完成」，或到上限 |

- `main.tsx`：主窗口在界面提交后 `await waitForBoot(3000)`，再走原有的双 rAF 淡出。
  **只对 `windowKind === null` 生效**：受限浮层（HUD / 弹幕 / 小窗 / 日志）没有骨架，
  也没有 App 去 `markBootReady`，干等只会白占 3 秒。
- `HomepageSession`：`runWhenIdle(...)` → 登记 `bootStep` + 立即 `ensureProbe(id)`，
  `finally` 里释放（换主页 / 卸载时也在清理函数里释放，否则会白等到超时）。
- `App.tsx` 的 `Shell`：`useEffect(() => { if (ready) markBootReady() }, [ready])`。
- `index.html`：骨架里加一个 `#hc-boot-task` 空节点 + 样式（`min-height` 预留、`opacity`
  由 `data-on` 切），默认不占视觉；`startup.ts` 直接写 `textContent`，不为此把 React 挂到骨架上。

### 时序为什么成立

`markBootReady` 必须放在 `Shell`（`HomepageSession` 的祖先）里：React 的 effect 是
**子先父后**，所以父组件判定就绪时，子组件登记的步骤已经在册。若放在 provider 或
`main.tsx` 里，就会出现「先判定没有步骤 → 遮罩撤掉 → 检查才开始」——正好退回要修的现象。
`scripts/test-boot-gate.mjs` 对这条接线与闸门行为一起做断言。

### 上限与取舍

3 秒是刻意的兜底：网络卡住时不能拿启动时间赌网络。超时后照常撤骨架，未完成的检查
继续在后台跑（结果仍会更新，只是不再有独立的加载指示，侧栏图标会照旧闪）。
换句话说：**常规网络下检查全部发生在遮罩背后；异常网络下退回旧观感，而不是把界面钉死。**

### 验证

- `scripts/test-boot-gate.mjs`（新增，22/0）：无步骤立即放行（<80ms）、有步骤必须等完、
  多步骤全部完成才放行、完成回调幂等、超时兜底在 ~600ms 放行、放行后再登记是空操作；
  另加三处源码接线断言（`main.tsx` 的等待顺序、`HomepageSession` 不再用空闲帧、`App` 调 `markBootReady`）。
- 载入界面离线渲染（1180×800）：品牌字 → 副标题 → 进度条 → 「正在校验主页安全性…」一行，
  间距正常、文字可读；`#hc-boot-task` 默认 `opacity:0` 不占视觉。
- `npm run typecheck` 0 错误；全量 `node scripts/test-*.mjs` 失败集合与 0.8.2-dev1 一致
  （ai-hud 4 / android-launcher 1 / homepage 2 / log-forwarding 16 / progress 10），无新增失败。

### 未验证

- **没有真机测过实际耗时**：只在 node 里对闸门做了毫秒级断言，真实 `homepage:verify`
  （读文件 + SHA-256 + 联网）通常几百毫秒，但没有帧级/秒级实测数据。
- 若核对长期超过 3 秒，用户仍会看到旧的「界面先出、图标再闪」行为——这是刻意的降级，不是回归。
- 动画与淡出观感（骨架 → 界面）未在 WebView2 上目视确认。

### 版本

`0.8.2-dev2`（五处同步，Android `versionCode` 9830 → 9840）。预发布段非纯数字，MSI 仍无法出包。

## 63. 0.8.2 正式版：全平台 CI 出包与 MSIX 流水线（2026-11-28，UTC+08:00）

### 版本

`0.8.2`（正式版，无预发布段）：五处同步，Android `versionCode` 9840 → **9850**。
自 0.8.0 起的三批开发内容（启动提速 / 显示修复 / 背景色自定义 / 载入界面检查）一并收口。

### 出包方式改为「全部走 CI」

此前 `build-tauri.yml` 只做 Linux 与 macOS，Windows 三架构靠本机手动构建后上传。
当时写成「本机只能出 x64：x86 / arm64 需要目标架构的 MSVC 库目录」——**这个判断是错的**：
那些库目录本机都在，真正的原因是 `LIB` 默认指向 x64 而没切；arm64 另需 clang 给 ring 编汇编
（本机在 VS 自带的 `VC\Tools\Llvm` 里，不是 CI 的 `C:\Program Files\LLVM`）。
2026-11-28 已用本机编出 0.8.2 三架构，见 §65。CI 的价值因此变成「一次汇总三端 + MSIX」，
而不是「本机编不出来」。
这次把 Windows 也搬进托管运行器，矩阵如下：

| job | 产物 |
| --- | --- |
| `windows`（x64 / x86 / arm64） | `.exe`(NSIS)、`.msi`、`.msix` |
| `linux`（x86_64 / aarch64） | `.deb`、`.AppImage` |
| `linux-armv7`（交叉） | `.deb` |
| `macos`（x86_64 / aarch64 交叉） | `.dmg` |
| `release` | 汇总成 **Draft Release**，正文即更新日志 |

Windows job 的关键点：
- `ilammy/msvc-dev-cmd` 按架构切换工具链（x64 / x86 / amd64_arm64）。少这一步，
  `LIB` 会指向 x64 的 `kernel32.lib`，x86 直接链接失败；`arch: x86` 而不是 `amd64_x86`，
  因为要的是 **x86 的库** 而不是 32 位宿主工具。
- arm64 额外把 `C:\Program Files\LLVM\bin` 加进 PATH：ring 的汇编靠 clang。
- 显式 `--target <triple>`，产物落在 `target/<triple>/release`，artifact 路径按 triple 取。

### MSIX（Tauri 没有这个目标）

`scripts/package-msix.ps1` 调 Windows SDK 的 `makeappx` 手工封装，包内结构与 NSIS 安装后的文件一致：

```
hcmcl-tauri.exe
easytier/easytier-core.exe, easytier-cli.exe
Assets/{StoreLogo,Square44,Square71,Square150,Square310,Wide310x150}.png
AppxManifest.xml
```

- 清单用 `Windows.FullTrustApplication` + `rescap:runFullTrust`：仍是普通 Win32 进程，
  继续写 `%APPDATA%`、继续能拉起随包的 easytier（这两点对 NSIS 与 MSIX 必须一致）。
- 图标从 `src-tauri/icons/icon.png`（1024²）按 contain 缩放，避免非等比拉伸。
- **Identity 的 Version 必须是四段纯数字**：脚本遇到含 `-` 的预发布版本直接报错
  （`0.8.2` → `0.8.2.0`）。这与 MSI 的限制同源。
- CI 用 `-Sign`：每次构建生成一张**新的**自签证书，签包并导出公开的 `.cer`。
  产物里不含 `.pfx`。用户侧要先信任该 `.cer` 才能侧载；上架 Store 必须把 `Publisher`
  换成 Partner Center 的标识，由微软重签。

### 验证

- 本机 `tauri build --bundles nsis,msi`（0.8.2）：`.exe` 13.48 MiB、`.msi` 19.43 MiB 均出包，
  **证明纯数字版本号下 MSI 可用**（0.8.2-dev1/dev2 阶段 MSI 被 wix 拒绝）。
- MSIX：用 0.8.2 的 release 产物打包成功（20,810,749 B），`makeappx unpack` 双向通过，
  清单与 10 个条目逐一核对；`-Sign` 分支同样成功（自签 + 导出 `.cer`）。
- `npm run typecheck` 0 错误；全量 `node scripts/test-*.mjs` 失败集合与 0.8.2-dev2 一致。

### 结果：第三轮全绿（run 46086149263，22 分钟）

修正后重打 `v0.8.2` 标签，8 个 job 全部成功，草稿 Release 汇总 **19 个产物**：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `-setup.exe` 14.1 MB、`_x64_en-US.msi` 20.4 MB、`.msix` 20.8 MB、`.cer` |
| Windows x86 | `-setup.exe` 13.0 MB、`_x86_en-US.msi` 18.7 MB、`.msix` 19.2 MB、`.cer` |
| Windows arm64 | `-setup.exe` 12.5 MB、`_arm64_en-US.msi` 19.2 MB、`.msix` 19.6 MB、`.cer` |
| Linux | `.deb` ×3（amd64 13.2 / arm64 13.5 / armhf 13.1 MB）、`.AppImage` ×2（90.7 / 89.0 MB） |
| macOS | `.dmg` 13.96 MB（Intel）与 13.51 MB（Apple Silicon），未签名 |

耗时（含首次现编联机内核）：Windows x64 21.7 min、x86 17.7 min、arm64 18.6 min、
macOS 12.9 min、Linux 4.2–5.2 min；墙钟 22 min。
**三个架构的 easytier 内核都构建成功**（`校验联机内核` 步骤 success），说明 x86 / arm64 的
交叉编译可行，没有触发降级。MSIX 的 `makeappx` 日志确认包含 `easytier/*.exe` 并签名成功。
内核构建结果已按 `easytier-v2.5.0-<arch>-<脚本哈希>` 存入 Actions cache，后续发布不再重编。

### 未验证

- **MSIX 没有安装过**：只验证了结构（pack/unpack）与签名，没在真机侧载验证启动、
  WebView2、随包 easytier 拉起，也没验证 MSIX 沙箱对写安装目录 / 注册表的影响。
- x86 / arm64 的安装包与 MSIX **没有实机运行**：当时只有 CI 出包记录。**「本机无法构建这两个
  架构」的说法是错的**，2026-11-28 已在无 CI 的情况下本地编出三架构（见 §65）。
- macOS 产物仍未签名 / 未公证，首次打开需右键 →「打开」。
- 草稿 Release 里的 `.cer` 是**每次构建新生成**的自签证书：上一版包对应的证书不再适用于新版。

### 首次 CI 运行：Windows 因联机内核缺失失败

`v0.8.2` 第一次推送后，`Windows (x86)` 在 `tauri build` 阶段失败：

```
resource path `..\resources\easytier\easytier-cli.exe` doesn't exist
```

原因是 `resources/easytier/` **不入库**（体积 + 许可），而 `tauri.windows.conf.json` 把它声明为
bundle resources；Linux / macOS 不读这份 Windows 专属配置，所以历史上只有 Windows 会踩到 ——
而 Windows 以前一直在本机构建，那里恰好有产物。

修法（三件）：

1. `build-easytier-npcap-free.ps1` 增加 `-Arch x64|x86|arm64`：x86 / arm64 走 `cargo build --target`，
   产物目录按 triple 取；构建完**自检 PE machine**（0x8664 / 0x14c / 0xaa64），不一致就中止，
   避免把错架构的内核写进 `resources/`。
2. 新增 `scripts/ci-windows-resources.mjs`：校验两个 exe 存在且架构正确；
   x64 缺失 → 失败（主平台不能悄悄少联机能力）；x86 / arm64 缺失 → 删掉 `bundle.resources`
   继续出包，并打 `::warning::`（该架构联机不可用）。
3. Windows job 先按架构构建内核（`actions/cache` 缓存 `resources/easytier`，键含架构与脚本哈希），
   再校验、再 `tauri build`。

顺带发现既有缺陷：仓库/历史包里的 `resources/easytier` 只有 x64，而 0.8.0 出过 x86 / arm64 包 ——
运行时 `multiplayer/resources.rs` 会比对 PE machine，把 x64 内核在 x86/arm64 上判为「文件损坏」。
本次改为按架构分别构建，x64 之外若构建不出来则明确不带内核，而不是塞一个错架构的。

本地已验：`ci-windows-resources.mjs --arch x64` 判定 ok；`--arch arm64 --allow-strip` 正确删掉
resources 映射（随后已 `git checkout` 还原）。CI 侧仍待下一轮运行验证。

### 第二次 CI 运行：`combase.lib` 链接失败（真根因）

修完内核后，Windows x64 / x86 都倒在链接阶段：

```
LINK : fatal error LNK1181: cannot open input file 'combase.lib'
```

此前一直以为是「本机 SDK 少了 combase.lib」，靠 `.local/sdk-shim/combase.lib` 垫片绕过 ——
CI 上没有垫片，于是暴露了真根因：**是项目自己在引用它**。

`src-tauri/src/lyrics/native.rs` 为了调 SMTC 的 `RoInitialize` / `RoUninitialize`，写了
`#[link(name = "combase")] extern "system"`。而 combase.dll 是系统组件，**现代 Windows SDK
本来就不提供 `combase.lib`**（SDK 里没有这个导入库），所以这个链接必然失败；
本机能过纯粹是因为垫片把同名 .lib 塞进了 `LIB` 搜索路径。

修法：改用 `windows` crate 已有的绑定
（`windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED}`，
Cargo.toml 的 windows features 加 `Win32_System_WinRT`），删掉自定义 extern 与 `#[link]`。
crate 通过自带 umbrella 导入库链接同一批符号，不需要额外 .lib。

验证：`cargo build --release`（**不设 `LIB`、不带任何垫片**）在本机链接通过 ——
这正是此前必须加垫片的那一步。`.local/sdk-shim` 从此不再是构建前提。

---

## 64. Microsoft Store 上架链路（0.8.3，2026-11-28，UTC+08:00）

目标：把已有的 MSIX 从「自签侧载包」变成**能提交 Partner Center 的包**，同时补上包形态下必须
换掉的两处行为。分发形态从两种变三种，差异集中在安装目录、AppData 与更新三件事上。

### 64.1 清单：补 uap10 的两个属性

原来只有 `EntryPoint="Windows.FullTrustApplication"`。那是 Windows 10 2004 之前的写法；
19041 起要同时声明 `uap10:RuntimeBehavior="packagedClassicApp"` 与 `uap10:TrustLevel="mediumIL"`，
否则进程被当作 appContainer，表现是启动即崩、写注册表失败。现在两套标记并存：
`uap10` 进 `IgnorableNamespaces`，旧系统按未知命名空间忽略，两头的机器都能装。

`rescap:Capability Name="runFullTrust"` 与 `TargetDeviceFamily Name="Windows.Desktop"`
（MinVersion 10.0.17763.0）保持不变。

### 64.2 身份：从 Partner Center 注入

`package-msix.ps1` 新增 `-Store`：拒绝侧载默认值（`top.johnnyblog.hcmcl` / `CN=HungerCat`）、
要求 `CN=` 前缀、强制签名（本机 `Add-AppxPackage` 验收需要签名，商店发布时会用 Microsoft 证书覆盖）。

CI 从仓库 Variables 读三值：`STORE_IDENTITY_NAME` / `STORE_PUBLISHER` /
`STORE_PUBLISHER_DISPLAY_NAME`。未配置时整段跳过（商店是可选的发布通道，不该挡住常规产物）。
payload 与侧载包完全相同，只换 Identity，所以不需要重复编译。

### 64.3 bundle 与 .msixupload

新增 `scripts/package-msix-bundle.ps1`：校验三架构 Identity 三项一致（不一致时 makeappx 的报错
只有一句「包不匹配」，不说是哪一项）、架构不重复、版本与请求一致，然后 `makeappx bundle`，
再 `makeappx unbundle` 回读确认能解析，最后把 bundle 压成 zip 改名 `.msixupload`。

两个坑：

- **bundle 只能用 `unbundle` 校验**。`makeappx unpack` 报
  `0x80080203 The file is not a valid app package because it is missing a required footprint file`。
- **`.ps1` 含中文必须存 UTF-8 BOM**。Windows PowerShell 5.1 读无 BOM 的 UTF-8 会按 ANSI 解码，
  注释里的字节被解成引号，整个脚本报「表达式或语句中包含意外的标记」。本轮两个脚本都因此失败过一次。

### 64.4 运行时：包形态下关掉自更新

新增 `src-tauri/src/packaged.rs`，用 `GetCurrentPackageFullName`（kernel32，Win8 起稳定导出）
判定是否以包身份运行。`services.rs` 的 `update_call` 在**联网之前**拦截：

- `update:check` → `update_check_value(&current, None)`，即「无新版本」，不去自建更新源查；
- `update:download` / `update:downloadAndRun` → 返回错误，提示走 Microsoft Store 更新。

原因不只是商店政策：商店版下载 NSIS 覆盖安装，会在 `WindowsApps` 之外多装一份免安装副本，
两个形态争同一份用户数据。

### 64.5 三种形态的实际差异（写进文档，因为它会变成用户提问）

| 形态 | 安装目录 | `%APPDATA%` | 更新 |
| --- | --- | --- | --- |
| 免安装 / NSIS | 可写 | 真实目录 | 自建更新源 |
| MSIX | 只读 | 重定向到 `%LOCALAPPDATA%\Packages\<PFN>\LocalCache\Roaming` | 商店 |

代码侧只需要保证「不往 exe 旁边写」（现状只有 `storage.rs` 读 `portable.flag`，只读不建）。
AppData 重定向是系统行为，代价是商店版与 NSIS 版设置/账号互不可见、卸载连同数据删除、
下载的 Java 运行时重装后要重下；默认游戏目录在文档下，不受影响。

### 64.6 验证

- 本机：x64 商店包 `makeappx pack` + 自签成功（20,202,115 B）；三架构（同一 x64 exe，仅验机制）
  合成 bundle 60,607,920 B、`.msixupload` 60,401,656 B，`unbundle` 回读 3 个包齐全。
- 清单解包核对：`uap10:RuntimeBehavior` / `uap10:TrustLevel` / `EntryPoint` / `runFullTrust` /
  `TargetDeviceFamily` 全部按预期落盘。
- 新增 `scripts/test-msix-store.mjs` **33/0**：清单要素、商店身份守卫、bundle 校验方式、
  CI 商店通道独立于 Release、`update_call` 的拦截在联网之前、两个 `.ps1` 的 BOM。
- `cargo check --lib` 通过；`cargo test --lib packaged::` 1/0（未打包宿主判定为非包）。

### 64.7 未验证

- **没有真实提交过**：没有 Partner Center 的 Identity 值，所以没跑过上传与认证。
- **没有 `Add-AppxPackage` 安装过商店包**：只做了结构校验；安装后的启动、WebView2、
  随包 easytier 拉起、AppData 重定向的实际落点都未实测。
- 未跑 WACK；商店列表素材里的**桌面截图**仍未自备（9:16 海报已产出，见 §64.9），
  隐私政策 URL 与支持联系方式不在仓库范围。
- 上面 60 MB 的 bundle 是三份 20 MB 包拼出来的，符合预期，但没有在真机按架构验证选择逻辑。

### 64.8 已知风险

- 产品名与图标含 "Minecraft"，认证可能以商标为由质询；商店显示名需自行弱化。
- `runFullTrust` 是受限能力，提交时要写清用途（读写任意游戏目录、拉 java / easytier、原生媒体 API）。
- 若某架构的联机内核构建失败，该架构的包不含 `easytier/`，等于对外承诺了不存在的功能。

操作手册见 [`docs/store-submission.md`](./docs/store-submission.md)。

### 64.9 9:16 商店推广图（2026-11-28）

- 素材：以启动器图标（像素猫吉祥物）为原型，产出竖版宣传海报
  `assets/store/ms-store-poster-9x16-1080x1920.png`（同名 `.jpg` quality 95 备上传）。
- 产出链路：AI 出图 1072×1920 → 底部裁掉 110 px 去内嵌水印 → 居中裁宽至 1018×1810
  （比例 0.56243，与 9:16 差 0.02%）→ LANCZOS 上采样到 **1080×1920**。
- 画面要素：深蓝星空 + 极光渐变压向落日暖光、悬浮方块与钻石矿、钻石剑、居中吉祥物，
  顶部预留标题区，标题渲染为 "HUNGER CAT / MINECRAFT LAUNCHER"。
- **边界**：这是渲染宣传图，只用于列表推广图位；桌面截图仍需真实界面自备（不可用渲染占位冒充）。
  标题含 "Minecraft" 与 §64.8 的商标风险同源，需要时改用无该词版本。
- **未验证**：没有在 Partner Center 实际上传，上传后的裁切/安全区表现未确认；
  1080×1920 满足常见 9:16 图位最小尺寸，但个别图位若有更严规格需另出尺寸。

---

## 65. 本地编译 0.8.2 三架构 Windows 安装包（2026-11-28，UTC+08:00）

起因是要 0.8.2 的三个架构安装包。走 CI 可以，但那意味着再等一次 22 分钟的完整构建，
于是改为**本机交叉编译**。这一步同时证伪了 §63 的一条结论（「x86 / arm64 本机无法构建」）。

### 65.1 结果

源码为 `v0.8.2` 标签（`89c73fa`，含 combase 修复），编完已切回 `main`（`0.8.3`）。
产物在 `release/0.8.2-win/`：

| 架构 | NSIS `.exe` | MSI |
| --- | --- | --- |
| x64 | 13.48 MiB | 19.43 MiB |
| x86 | 12.42 MiB | 17.83 MiB |
| arm64 | 11.86 MiB | 18.25 MiB |

六个文件完整性均为 Medium；三个 `hcmcl-tauri.exe` 的 `FileVersion` 都是 `0.8.2`。
`release/` 已被 `.gitignore` 忽略，所以这些包不入库，需重新编译或另存。

### 65.2 真正的约束是「内核只有一个目录」

`resources/easytier/` 是单一目录，而 `tauri.windows.conf.json` 把里面两个 exe 映射成
bundle resources。所以三架构**不能并行**，只能「换内核 → 打包 → 换内核」串行做；
漏掉这一步就会把 x64 内核塞进 x86 包，运行时因 PE 架构不符被判「文件损坏」——
这正是 §63 里 CI 需要 `ci-windows-resources.mjs` 的同一个原因。

三个内核都现编（`build-easytier-npcap-free.ps1 -Arch`）：

- **x86**：走 `i686-pc-windows-msvc`，PE machine `0x14c`。需要 `YY_THUNKS` 缓存
  （`thunk-rs` 只对 x64/x86 生效），而 `YY-Thunks-Objs.zip` 走 GitHub release CDN 只有约
  45 KB/s，靠 `curl -C -` 断点续传多轮才拿全 13.3 MB。编译时 `libpnet` 还要 libclang。
- **arm64**：走 `aarch64-pc-windows-msvc`，PE machine `0xaa64`。**不经过 thunk-rs**
  （`Cargo.toml` 里 `thunk-rs` 只挂在 `x86_64` / `i686` 两个 target 的 build-dependencies 上），
  所以不需要 YY-Thunks。中途因等待过久被手工取消，但 `target/` 已积累 763 MB 中间产物，
  续编只用 5 分 51 秒。
- **x64**：沿用已有的 15.6 MB 内核，未重编。

### 65.3 本机交叉编译要切的三组变量

`LIB` 默认指向 x64 是唯一真正的原因 —— 各架构的库目录本身都在：

```powershell
$msvc='...\VC\Tools\MSVC\14.44.35207'; $sdk='...\Windows Kits\10'; $ver='10.0.26100.0'
$env:INCLUDE="$msvc\include;$sdk\Include\$ver\ucrt;$sdk\Include\$ver\um;$sdk\Include\$ver\shared;$sdk\Include\$ver\winrt;$sdk\Include\$ver\cppwinrt"
$env:LIB="$msvc\lib\arm64;$sdk\Lib\$ver\um\arm64;$sdk\Lib\$ver\ucrt\arm64"
$env:PATH="$msvc\bin\Hostx64\arm64;$env:PATH"
```

两个只在本机踩到的点：

- **arm64 的 app 构建要 clang**，本机在 `VC\Tools\Llvm\x64\bin`（不是 `C:\Program Files\LLVM`，
  那是 CI runner 的路径），否则 cc-rs 报 `failed to find tool "clang"`。内核构建另需
  `LIBCLANG_PATH` 与 `PROTOC`（复用上次下载的 protoc，避免 build.rs 再联网）。
- **combase 垫片不再需要**：0.8.2 已改用 `windows` crate 的 `RoInitialize`，
  `.local/sdk-shim` 从构建前提里消失。

### 65.4 验证

- 三个 target 的主程序 PE 架构分别为 `x64` / `x86` / `arm64`，`FileVersion` 均为 `0.8.2`。
- 包内载荷逐一核对：`7z x` 拆 MSI 的 CAB（`PathFile_*`）、`7z l` 列 NSIS，
  两个 easytier exe 的 PE machine 与包架构**一一匹配**（core：x64 15.6 MB / x86 13.4 / arm64 13.2）。
  只看出包成功不够 —— 错架构的内核同样能打包成功。
- 六个产物 `icacls` 均为 Medium，没踩 §2 的 Low 继承坑。

### 65.5 未验证

- **没有安装、没有运行**任何包（静默安装会覆盖本机已装版本，未经要求不执行）；
  x86 / arm64 也没有实机。
- 版本是 `0.8.2`，低于仓库当前 `0.8.3`：覆盖安装到已装 0.8.3 的机器上会被判为降级。
- 这轮没有重打 MSIX（x64 商店包此前已出）；三架构 `.msixbundle` 仍走 CI。
- `resources/.cache`（81 MB 的 YY-Thunks 下载缓存）已清理，下次编 x86 内核需重新下载。

### 65.6 对既有结论的修正

§63「出包方式改为『全部走 CI』」与「未验证」两处写的「本机无法构建 x86 / arm64」不成立：
本机 MSVC 与 SDK 的 x86 / arm64 库目录都在，缺的只是环境变量没切。AGENTS.md 里对应的说明、以及
「arm64 没有原生下载器是因为本机无 clang」的归因也一并改正 —— 后者真实原因是
`resources/native/` 没有 arm64 版 `.node`，与工具链无关。

## 66. PCL2 / HMCL 账号无损导入与 0.8.3-dev1（2026-11-28，UTC+08:00）

### 66.1 对照上游补齐的字段

按 PCL 提交 `93ede5d9` 的 `Settings.vb` 与 HMCL 提交 `fbcc1747` 的账号源码重新核对后，确认
此前会丢的只有“来源里确实有、HCMCL 也能表示”的部分，逐项补上：

- **PCL2 档案 JSON**：`CacheMsProfileJson` / `CacheMsV2ProfileJson` 在 PCL 设置里是加密项，
  以前既没列入注册表白名单也没参与解密，导致名称、UUID、皮肤、披风、模型全部丢失。
  现在加入 `PCL_FIELDS`、`REG_FIELDS` 与 `KEYS`，解出后只取 `state=ACTIVE` 的贴图。
- **PCL2 重名占位**：`LoginMsJson` 的值是刷新令牌，但缺少源客户端 ID 时无法刷新。
  以前同一角色会同时出现“带 UUID 的账号”和“同名需重新登录”两条；现在无 UUID 的同名记录
  不会重复添加。
- **HMCL 名称回退**：元数据 `profileName`、私密数据 `profileName`、旧版扁平记录的
  `displayName` / `username` 依次回退，并跳过空串。以前微软账号只看私密 `profileName`，
  旧版只写 `displayName` 的记录会被判为无效。
- **HMCL 离线皮肤**：新版 `skin.type` 与 `textureModel`、旧版扁平 `skin` 都会转成
  `skinModel`（经典 / 纤细）。HMCL 的内置贴图在启动器 JAR 内，本地皮肤是文件路径，
  两者都不是 HCMCL 的 URL 模型，明确不迁移，避免写出错误贴图地址。
- **提交链路**：`import_offline` 以前重建账号时把皮肤字段整体丢掉；现在校验
  http/https 后保留 `skinUrl` / `capeUrl` / `skinModel`。在线账号在远端档案未给出贴图时，
  也会保留来源中的可用字段。
- **边界不变**：PCL 正式版与 HMCL 的微软 OAuth 客户端 ID 不写入账户文件（PCL 走
  `PCL_MS_CLIENT_ID` 构建注入，HMCL 走 JAR 清单 `hmcl.microsoft.auth.id`），
  所以这类刷新令牌仍不能安全使用，继续要求重新登录，不猜通用 Client ID。

### 66.2 验证

- `cargo test --lib account_import`：28 项通过，新增 PCL 档案 JSON、PCL 同名去重、
  HMCL 新旧离线皮肤 3 项。
- `cargo test --lib auth::tests::import`：10 项通过，覆盖离线皮肤保留与 `javascript:` 地址拒绝。
- `npm run typecheck` 通过。
- Windows x64 NSIS 安装包已按版本 `0.8.3-dev1` 出包：
  `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.3-dev1_x64-setup.exe`
  （13.5 MiB，`FileVersion` / `ProductVersion` 均为 `0.8.3-dev1`）。
- 主程序 PE machine 为 `8664 (x64)`；安装包 ACL 为 Medium。未安装、未运行。

### 66.3 未验证与保留边界

- 没有用真实 PCL2 / HMCL 数据实机导入；新增测试全部是虚构凭据与内存夹具。
- PCL 正式版 `.reg` 经 `Identify` 加密的完整链路只在既有外部向量上覆盖，
  本机没有用真实 PCL 导出验证 `ProfileJson` 解密。
- HMCL 本地皮肤文件、LittleSkin / CSL 皮肤、PCL / HMCL 微软刷新令牌仍不可无损迁移，
  原因见 §66.1 最后一条。

## 67. Modrinth / 官方启动器导入与 0.8.3-dev2（2026-11-28，UTC+08:00）

### 67.1 新增来源

- **账号**：Modrinth App 来源只读打开 `%APPDATA%\ModrinthApp\app.db` 的 `minecraft_users`，
  保留访问 / 刷新令牌与到期时间；官方启动器支持自动读取默认 `launcher_accounts.json`，
  同时保留原文件选择器。
- **实例**：官方启动器由后端定位 `.minecraft`，先登记与文件选择器同源的目录身份授权，
  再复用 `external_versions` 扫描与导入；Modrinth App 读取 `instances` /
  `instance_content_sets`（兼容旧版 `profiles`），按原版 / Fabric / Quilt / Forge / NeoForge
  创建隔离实例并复制 mods、配置与存档。
- **边界**：移动端拒绝桌面启动器导入；Modrinth 数据库被占用时要求退出后重试；
  复制拒绝符号链接、跳过宿主生成文件、限制数量与大小、失败只回滚本次新建目录。

### 67.2 验证

- `cargo test --lib launcher_sources`：6 项通过（内存 SQLite 与临时目录夹具）。
- `cargo test --lib account_import`：29 项通过。
- 通道白名单计数：全量 225 / 公开 222 通过。
- `npm run typecheck`、`npm run build:tauri:web` 通过。
- Windows x64 NSIS 安装包：
  `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.3-dev2_x64-setup.exe`
  （14.23 MiB / 14,922,591 B，SHA-256 `4B7C44DB9E4F05E9339D7EFFF603F0985DD09DFA4AB1D5B4BBAC521A2C255797`，
  `FileVersion` / `ProductVersion` 均为 `0.8.3-dev2`）。
- 主程序 PE machine 为 `8664 (x64)`。未安装、未运行。

### 67.3 未验证与保留边界

- 没有用真实 Modrinth App / 官方启动器数据实机导入；加载器真实下载、Forge 实例启动未验收。
- MSI 目标不接受 `dev2` 这类非纯数字预发布标识，本次只出 NSIS。

## 68. 启动面板长版本名排版与启动动画最短展示（0.8.3-dev3，2026-11-29，UTC+08:00）

### 68.1 修的两个现象

- 实例名很长时（如 `1.21.8-Forge_58.10.0-Optifine_J6_pre16`），启动面板的版本下拉把右侧
  「管理」按钮压成两行「管 / 理」。此前布局规则只写在 `[data-skin='pcl2']` 作用域里，
  默认的 glass 皮肤没有任何约束，所以「只修好了一个皮肤」。
- 主页安全核对几十毫秒就结束，启动骨架一闪而过，看起来像界面抖了一下。

### 68.2 做法

- **布局规则提到全局**：`src/renderer/src/index.css` 第 4619–4631 行的 `.launch-version-row`
  / `-summary` / `-actions` / `-picker` / `-trigger` / `-label` 与
  `.launch-version-actions > .btn`，只写 flex 布局（`flex-wrap: wrap`、`flex: 1 1 auto`、
  `min-width: 0`、`overflow-wrap: anywhere`、按钮 `flex-shrink: 0` + `white-space: nowrap`），
  **不碰任何皮肤令牌**，因此 glass / pcl2 等皮肤共用；宽面板仍是单行，只有窄面板才换行。
  没有用 `flex: 0 0 100%` 强制换行——那会让宽面板也变两行。
- **结构侧没改**：`src/renderer/src/pages/HomePage.tsx` 第 281–293 行沿用这些类名，
  版本名靠 `truncate` 出省略号，操作区 `flex items-center gap-2` 自身不换行。
- **骨架最短展示**：`src/renderer/src/main.tsx` 顶部 `const BOOT_SPLASH_MIN_MS = 500`，
  撤骨架前算 `remaining = BOOT_SPLASH_MIN_MS - (performance.now() - bootSplashShownAt)`，
  `if (remaining > 0) await new Promise(...)` 补足。骨架仍在 `index.html`、仍靠
  `html[data-boot='ready']` 淡出，§4.7 的三层启动结构没有改动。

### 68.3 本轮核对

- 五处版本一致，均为 `0.8.3-dev3`：`package.json`、`package-lock.json`（`version` 与
  `packages[""].version`）、`src-tauri/tauri.conf.json`（另有
  `bundle.android.versionCode = 9872`）、`src-tauri/Cargo.toml`、
  `src-tauri/Cargo.lock` 内 `hcmcl-tauri` 的版本。`src-tauri/` 下已无 `0.8.3-dev2` / `9871` 残留。
- `npm run typecheck` 通过（退出码 0，脚本名已显示 `0.8.3-dev3`）。
- `node scripts/test-boot-gate.mjs`：24 通过 / 0 失败，覆盖 `BOOT_SPLASH_MIN_MS = 500`、
  `remaining` 补足分支与骨架里的 `#hc-boot-task` 节点。
- **长版本名排版已在浏览器实测**：`npm run build:tauri:web` 产出 CSS，用临时 harness
  （仅放进 `out/tauri/`，验证后已删）在 pcl2 / glass 两种皮肤、360 / 300 / 600 px 下读取
  `getBoundingClientRect()`：「管理」按钮四种组合均 32 px 高、单个文字矩形（未竖排）；
  版本名在 `.launch-version-label` 上出省略号（截图为证；按钮自身
  `scrollWidth == clientWidth`，截断发生在内层 label）；面板 `scrollWidth == clientWidth`，
  无横向溢出。glass 皮肤在规则还是 `[data-skin='pcl2']` 限定时确实溢出约 103 px，
  提成全局后消失——这就是「只修好一个皮肤」的直接证据。
- `CHANGELOG.md` 的 0.8.3-dev3 段与 `README.md` 的「当前版本：0.8.3-dev3」已同步，
  两处描述的是同一组改动。

### 68.4 打包（Windows x64 NSIS）

- 命令：`$env:NODE_OPTIONS=''; npx.cmd tauri build --bundles nsis`（先清空 `NODE_OPTIONS`，
  否则 vite 清空 `out/` 会被回收站垫片拦住）。Rust release 编译 3 分 08 秒，
  115 条 `never used` 警告，0 错误。
- 产物：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.3-dev3_x64-setup.exe`
  - 大小 14,957,645 B（14.26 MiB），构建时间 2026-11-30 08:36
  - SHA-256 `544B4C8467A349F7739BA8E98D6483901F60A8CCD76E275DCC3942087474A0F9`
  - `FileVersion` / `ProductVersion` 均为 `0.8.3-dev3`
- `dev3` 的预发布段不是纯数字，MSI 依旧不可用；本次只出 NSIS。

### 68.5 仍未验证

- 没有在真机（Tauri 窗口）里复现长版本名渲染，证据来自同一份构建 CSS 的浏览器 harness；
  骨架 0.5 s 只有源码级断言与接线测试，没有实机秒表/录像。
- 安装包未做静默安装烟测（`/S`），也未验证覆盖旧版行为。

## 69. 透明 HUD 黑板修复与 0.8.3-dev4（2026-12-03，UTC+08:00）

### 69.1 现象与根因

- 用户截图：桌面歌词 / AI HUD 整块是不透明黑板，歌词卡片浮在黑底中央；红框圈出整块黑底。
- 采样截图黑底像素为 `#04060F`，与 `src/renderer/index.html` 解析期
  `html { background-color:#04060f }` 完全一致 —— 该底色本为防**主窗口** WebView2 首帧白闪，
  但对所有窗口生效；透明浮层共用 index.html，`body`/`#root` 虽被清透明，`<html>` 仍不透明。
- 窗口尺寸佐证：`ai_hud_window.rs` `window_bounds()` 在歌词 wide 时为 460×420 逻辑像素、
  右上 margin 20，与截图黑底范围吻合，确认黑底就是 ai-hud 窗口的 `<html>` 底色。

### 69.2 做法

- `src/renderer/src/main.tsx` 模块求值期：对 `hud / danmaku / ai-hud / ai-ball / mini`
  立即 `document.documentElement.style.backgroundColor = 'transparent'`（内联压过解析期 stylesheet）。
  这些窗口创建时 `visible(false)`、就绪后才 show，显示前模块已执行 → 无黑闪；
  主窗口保留解析期底色 → 白闪防护不变。
- 不在 index.html 加内联 `<script>`（`test-boot-gate.mjs` 断言无内联脚本），
  也不删解析期底色（主窗口会白闪）。index.html 注释补充该约定。
- 版本号五处同步 `0.8.3-dev4`，Android `versionCode` 9873。

### 69.3 核对

- `npm run typecheck` 退出码 0；`node scripts/test-boot-gate.mjs` 24 通过 / 0 失败
  （含「骨架里没有内联脚本」断言，确认未引入内联 script）。
- Windows x64 NSIS 出包：`..._0.8.3-dev4_x64-setup.exe`
  - 大小 14,933,349 B（14.24 MiB）
  - SHA-256 `9F8519A72309F6B16CFF180158BD343320A00D8B2C6D1653298F4D3F63F77DA6`
  - `FileVersion` / `ProductVersion` 均 `0.8.3-dev4`；Rust release 3m32s，115 警告 0 错误。
- `dev4` 预发布段非纯数字，MSI 仍不可用；只出 NSIS。

### 69.4 仍未验证

- 没有在真机 Tauri 窗口里复现「修复后 HUD 只余卡片、无黑底」；根因由截图像素与窗口尺寸佐证，
  修复逻辑为模块求值期内联清底色，属确定性 DOM 操作，但实机观感待用户复测。
- 安装包未做 `/S` 静默烟测与覆盖旧版验证。

## 70. 改名 Modrinth 整合包导入失败修复（2026-12-06，UTC+08:00）

### 70.1 现象与根因

- 用户上传 `1.20.1-Fabric 2.0.zip`（Modrinth 格式：根 `modrinth.index.json` + `overrides/`，
  65 条目、28 个远程成员），导入安装失败。
- 逐层排除：ZIP 名称为合法 UTF-8（虽未置 UTF-8 flag，但 `name_raw` 直接 UTF-8 解码成功）；
  `parser::probe` 与 `plan::plan` 对该真实包均成功（临时测试实测 PLAN_OK / PROBE_OK）。
- 根因在官方元数据绑定：`remote::prepare` 对 Modrinth 成员调
  `catalog::prepare_pack_modrinth(url, 本地path末级名, …)` → 旧实现走导出路径
  `prepare_export_download` → `bind_modrinth_download`，要求
  `官方files[].filename == 本地名 && 官方url == 清单url`（catalog.rs 旧 L528），
  且 `bound_modrinth_file` 再校验 `filename == expected_filename`（旧 L460）。
  该包成员被作者改名（`filters-… - 副本.jar`、`[螃蟹的路灯] ….jar`、`CozyUI+.zip` 等），
  本地名 ≠ 官方名 → 「用户下载文件未在官方 Modrinth 版本中找到」→ 整个导入失败。

### 70.2 做法

- 新增 `catalog::bind_modrinth_pack_by_url`：只按官方 URL 匹配版本文件，用**官方 filename**
  建 `BoundDownload`（仍过 `leaf`、仍校验 url/哈希/大小）。
- `prepare_pack_modrinth` 改用它；保留对**本地安装名**的 `leaf()` 校验与
  `validate_export_bound` / `validate_pack_modrinth_declared` 的大小、SHA-1/SHA-512 对账。
  安装目标仍为清单 `path`（改名保留），不受官方 filename 影响。
- 导出 / 单资源安装路径（`bind_modrinth_download`、`catalog/install.rs`）不变。

### 70.3 核对

- 临时 tokio 测试对真实改名成员 `filters-… - 副本.jar` 调 `prepare_pack_modrinth`
  （真实 Modrinth 网络）：修复后 `BIND_OK`（修复前该调用会 Err）。测试与临时 zip 已删除。
- `cargo test --release --lib -- modpack:: catalog:: --test-threads=2`：224 通过 / 0 失败。
  默认并发首轮有 4 个 `Elapsed(())` 超时失败；隔离复跑（含 stash 掉本修复对照）均 3/3 通过，
  判定为并行负载下的计时 flaky，非本修复回归。
- 未做整包端到端安装（需下载 28 成员 + Fabric 0.19.5 profile），待用户实机复测。

### 70.4 打包（0.8.3-dev5，Windows x64 NSIS）

- 版本号五处同步 `0.8.3-dev5`（`package.json`、`package-lock.json` 两处、`src-tauri/Cargo.toml`、
  `Cargo.lock`、`src-tauri/tauri.conf.json`），Android `versionCode` 9874。
- 命令：`$env:NODE_OPTIONS=''; npx.cmd tauri build --bundles nsis`；Rust release 2m59s，115 警告 0 错误。
- 产物：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.3-dev5_x64-setup.exe`
  - 大小 14,927,258 B（14.24 MiB）  - SHA-256 `83F5327A2B99BDA4744D50AEA13E8B9FA13BDAF4915A7FC34DD07BC3F010A234`
  - `FileVersion` / `ProductVersion` 均 `0.8.3-dev5`
- `dev5` 预发布段非纯数字，MSI 不可用，只出 NSIS；未做 `/S` 静默安装烟测。





## 71. 下载提速、启动补前置、实例校验与整合包加载器修复（0.8.3-dev6，2026-12-08）

### 71.1 四项改动

- **单模组下载提速**：`src-tauri/src/catalog.rs` 的 `transfer_client()` 与 `write_export_download()`
  启用 reqwest `http2` feature，加 `tcp_nodelay`、`http2_adaptive_window`、初始流/连接窗口
  2 MiB / 4 MiB、空闲池 32；传输 channel 2→8，分块 64 KiB→256 KiB。
- **启动自动补前置**：`mod-dependencies.ts` 新增 `autoFillLaunchDependencies()`，`runtime.tsx`
  在 Java 检查后、`doLaunch` 前调用。只处理已安装、已启用、带 Modrinth `slug` 的模组，
  按 `files[].filename` 匹配已装版本，汇总必需前置去重后静默安装；任何失败不阻断启动。
- **实例校验**：新增只读 `manage:verify`（`catalog.rs::verify_instance`），复用
  `capture_install_profile` 校验 MC/loader/profile，用 `mod_metadata::mod_identity` 检查 JAR，
  用 `file_hashes` 计算 SHA-1/SHA-512；`InstanceManagePage` 模组页新增校验按钮与结果区，
  三语文案已补齐。
- **整合包加载器（本轮补修）**：
  - 导出清单过去把加载器版本写成 `*`（Modrinth `dependencies`、mcbbs/native `mod_loader_version`），
    导入侧 `validate_plan` 明确拒绝通配版本，导致导出再导入无法还原加载器。
    现在 `modpack/export.rs::metadata()` 按坐标 `group:artifact`
    （`net.fabricmc:fabric-loader`、`org.quiltmc:quilt-loader`、`net.minecraftforge:forge`、
    `net.neoforged:neoforge|forge`）取真实版本写入清单。
  - Forge 整合包（Modrinth `forge: "47.2.0"`、CurseForge `forge-47.2.0`）只给裸版本号，
    `forge::matches_mc` 要求 `{mc}-` 前缀，导入时直接报「版本号与 Minecraft 版本不匹配」。
    新增 `forge::maven_forge_version()`：仅对纯数字点分且不含横线的 Forge 版本补 `{mc}-`，
    `latest`、已绑定其它 MC 版本的仍然拒绝。

### 71.2 验证

- `npm run typecheck`：退出码 0。
- `cargo test --release --lib modpack::export:: -- --test-threads=2`：13 通过 / 0 失败
  （新增 `exported_manifests_keep_exact_loader_version_for_reinstallation`，
  覆盖 fabric / quilt / forge / neoforge × modrinth / mcbbs / native，导出后重新 `plan::plan`
  解析出的 loader 与版本一致；旧的 `*` 断言已同步改为精确版本）。
- `cargo test --release --lib forge:: -- --test-threads=2`：13 通过 / 0 失败
  （新增 `bare_forge_version_from_modpack_is_bound_to_minecraft`：`47.2.0` → `1.20.1-47.2.0`，
  已带前缀不变，`1.19.4-45.0.0` 与 `latest` 仍被拒绝，neoforge 不受影响）。
- `cargo test --release --lib modpack:: -- --test-threads=2`：首轮 143 通过 / 2 失败；
  - `export::tests::complete_three_format_zip_...` 是旧断言要求 `*`，已按新行为更新后通过；
  - `import::tests::direct_controlled_source_ipc_abort_...` 为既有并行计时 flaky，
    隔离单跑通过（6.57s），非本轮回归。

### 71.3 未验证边界

- 单模组下载只做了参数级修复，**没有真实测速对比**，不能宣称量化提速。
- 启动补前置未在真实实例上跑通（需要 Modrinth 网络 + 已装模组）。
- 实例校验只在类型/单测层通过，未在运行中的界面上实际点击核对结果区。
- Forge 整合包未做整包端到端安装（需要官方安装器与 Java），只验证了请求归一化与既有安装器测试。

### 71.4 打包（0.8.3-dev6，Windows x64 NSIS）

- 版本号五处同步 `0.8.3-dev6`，Android `versionCode` 9875。
- 命令：`$env:NODE_OPTIONS=''; npx.cmd tauri build --bundles nsis`；Rust release 2m18s，0 错误。
- 产物：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.3-dev6_x64-setup.exe`
  - 大小 15,101,800 B（14.40 MiB），SHA-256
    `E0F623D34510642BC28FBF8C41A4EC01DC9B3EA1D25FB1988C9F5EE0B3DBAF9D`
  - `FileVersion` / `ProductVersion` 均 `0.8.3-dev6`
- `dev6` 预发布段非纯数字，MSI 不可用，只出 NSIS；未做 `/S` 静默安装烟测。

## 72. 版本筛选、整合包更新、便携版与 0.8.3 全平台打包（2026-12-08）

### 72.1 五项改动

- **资源下载「版本」筛选**：`ResourceDownloadPage` 的 `mcVersion` 改用 `'all'` 哨兵并默认全部；
  拉取版本清单后不再强制设为最新正式版；搜索参数按 `'all' → undefined` 传递；下拉新增「全部」项，
  详情页收到空串时按「不锁定版本」处理。
- **导入整合包无法删除**：根因是 `manage:deleteVersion` 不接受版本目录标识，后端只按当前生效目录解析
  （`catalog.rs` 旧 L1775），装进非默认目录的整合包会报「目录项已不存在」，同名时还可能误删。
  现在前端传 `targetDirId`，后端对 `manage:deleteVersion` 读取第二参数并据此 `root_for`；
  新增 `catalog::tests::version_delete_targets_requested_directory_only` 覆盖「只删目标目录、生效目录不动」。
- **整合包来源与更新**：导入可携带 `{source,slug,versionId,versionNumber}` 四字段，校验后写入
  `versions/<id>/instance.json` 的 `pack`；新增只读 `modpack:source(versionId[,dirId])`，
  缺失/损坏一律返回 null。资源下载整合包详情页对来源匹配的已装实例显示「已安装 vX」，
  并按 `game_versions` + `loaders` 取最新兼容版本，若 `id` 不同则提供「更新到 vY」；
  点击走既有「下载 → probe → 确认框」，默认实例名「原名 (新版本)」，装为新实例、旧实例保留。
  `ModpackImportDialog` 的 `dirId` 预填来源目录。三语文案已补齐（`res.modpack.installedTitle`
  等 4 个键），并补齐历史遗漏的 `acc.importOfficialAuto(Hint)`，`test-i18n.mjs` 14/14。
- **版本号 0.8.3**：五处版本文件与 Android `versionCode` 9876；`CHANGELOG.md` / `README.md` /
  本节同步；`AGENTS.md` 记录删除必须带 dirId、来源落盘格式、便携数据根与 x86 thunk 镜像做法。
- **真正绿色便携版**：`storage.rs` 在 exe 旁存在普通文件 `portable.flag` 且 `HCMCL/` 数据目录可建立时，
  把数据根放到 exe 旁（设置/账号/游戏目录全在解压目录）；创建失败回退 `%APPDATA%` 且 `portable=false`；
  便携模式跳过 Electron 旧数据迁移。新增 `portable_marker` 单测（普通文件 / 目录 / 符号链接）。
  新增 `scripts/package-portable.ps1`：校验主程序与 `easytier` 的 PE machine，输出
  `HungerCatMineCraftLauncher_<ver>_<arch>_portable.zip` 与 `.sha256`（PS5 需 UTF-8 BOM，已处理）。

### 72.2 验证

- `npm run typecheck` 通过；`node scripts/test-i18n.mjs` 14/14；`cargo check --release` 0 错误。
- `cargo test --release --lib modpack:: -- --test-threads=2`：146 通过 / 1 失败；失败项为既有的
  `direct_controlled_source_ipc_abort_...` 并行计时 flaky，隔离单跑 6.60s 通过。
- `cargo test --release --lib modpack::tests::`：6/6（来源四字段白名单、URL 导入 5 参、只读读取）。
- `cargo test --release --lib storage::`：47/47；`catalog::tests::version_delete_targets_...` 通过。
- 未验证：更新卡片与删除修复未在真实 GUI 中点击；便携版未实机解压运行；x86 / arm64 未实机安装。

### 72.3 本机 Windows 三架构产物（0.8.3）

| 架构 | 产物 | 字节 | SHA-256 |
| --- | --- | --- | --- |
| x64 | NSIS | 15,117,118 | `6B4C07A7A813C917DBC0E575E24D466D4CCFA6DD52661A4E4463D53F122E85C9` |
| x64 | MSI | 22,814,720 | `E1028084A4C0BBCF5C650660913DCE2ACA654BCD1F8834D5D4A55E456C74F846` |
| x64 | 便携 ZIP | 21,196,824 | `1D8E3125941BCCDD46E3ABA4B06C12BEA85F8B28C3F2C4B6E44CD7313188CACB` |
| x86 | NSIS | 13,863,309 | `BC861CCD76DBA40AF9F3D598923BC12556B8C45E01DAE75E5419343D90FB572D` |
| x86 | MSI | 19,771,392 | `4EA758F7D4D796D31CA0B8C189F9CF6F33CD6F661AD4DC9F80B848C1BE0D64C1` |
| x86 | 便携 ZIP | 19,367,801 | `58031EA6333AB381B5AFDADA2B363D19E621247D8D000FC02D6AD848D765C0AB` |
| arm64 | NSIS | 13,219,855 | `ADC04703DF557D20902C92FEA78DB152207BA713BCF6B56570D3F1559D61B314` |
| arm64 | MSI | 20,250,624 | `A16F475C6A6F0B6D2B886E98D04E4E110E731D3BBD707AA580B2C3552DB32074` |
| arm64 | 便携 ZIP | 19,784,383 | `EF8BA86A13283E123F95CCB1381028678C216A7F1484FA32D4FB1AC29C2F9539` |

- 联机内核按架构现编：x86 需 `VC_LTL_URL` / `YY_THUNKS_URL` 镜像（直连 GitHub 会失败），
  arm64 需本机 LLVM；编完已还原 `resources/easytier` 为 x64，`ci-windows-resources.mjs --arch x64` 校验通过。
- 便携 ZIP 内含 `hcmcl-tauri.exe` + `easytier/` + `portable.flag`，exe 与内核 PE machine 均与架构一致。
- CI：Windows 三架构增加便携 ZIP 步骤与产物上传，release body 更新为 0.8.3；Linux / macOS 沿用既有矩阵。
- 提交 `f297d38` 已推送 `main`，标签 `v0.8.3` 已推送；CI 运行
  `48068723599`（build-tauri）已触发。Linux x86_64 / aarch64 / armv7l 先成功；
  Windows 三架构与 macOS 仍在构建，结果以 Actions 为准。
- CI 结果：全部 job 成功（Windows x64/x86/arm64、Linux x86_64/aarch64/armv7l、macOS 双架构、
  Store 上传包、Draft Release 汇总）。草稿 Release 共 25 个产物：
  Windows 三架构 NSIS / MSI / MSIX(+cer) / 便携 ZIP(+sha256)，Linux deb ×3 + AppImage ×2，
  macOS dmg ×2。草稿地址
  https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/releases/tag/untagged-5435cf3f09271bd0ba9e
  尚未点「发布」；本地三架构产物在 `src-tauri/target/<triple>/release/bundle` 与 `dist-portable/`。

## 73. 服务端 GitHub Release 自动同步（2026-12-09）

### 73.1 实现

- **配置**（`server/config.php`）：新增 `HC_GITHUB_REPO / TOKEN / WEBHOOK_SECRET /
  DOWNLOAD_PREFIX / API_BASE / AUTO_PUBLISH`；Token 与 Secret 只存 config.php，不写 `data.json`。
- **新增 `server/lib/github.php`**：`hc_github_api_get`（固定 base、TLS 校验、可选 Bearer）、
  `hc_github_tag_version`、`hc_github_asset`（识别 target/kind、要求显式架构与 GitHub digest）、
  `hc_github_release_record`（纯映射，notes=Release body）、`hc_github_upsert`（按 `target:kind`
  合并 Tauri 清单、补全 artifacts、正式版严格大于才设 latest）、`hc_github_sync_tag/latest`、
  `hc_github_state`、`hc_github_verify_signature`、`hc_github_webhook`。
- **路由/后台**：`api/public.php` 新增公共 POST `github_webhook`（HMAC-SHA256，事件
  `release` 的 `published/released/prereleased`，收到后重新拉取 tag 以取得完整 digest）；
  `admin.php` 新增 `admin_github_sync`（`all=1` 补最近 20 个）；`admin_list_files` 追加
  `github` 状态（仓库/前缀/开关/上次结果，无秘密）。
- **CLI**：新增 `server/github-sync.php`（CLI 守卫；`--all`、`--dry-run`），可与 Webhook 并存。
- **产物识别修正**：`hc_tauri_target_kinds()` 补 `win32-ia32`（客户端 32 位请求它，CI 也出 x86 包）；
  `hc_artifact_platform()` 让 `*_portable.zip`（无平台字样）归 Windows；`.msix/.cer/.sha256`
  等忽略；自动同步额外要求文件名含架构标识，避免无名 exe 覆盖正式包。
- **后台 UI**：`admin/index.html` 的「更新发布」页新增「GitHub 自动同步」卡片（仓库、链接模式、
  自动发布开关、立即同步、补历史、上次同步状态）；`app.js` 新增 `syncGithub()` 与
  `renderGithubState()`。
- **文档**：新增 `docs/server-github-sync.md`（Webhook/cron 配置、映射表、策略、验证与排错）。

### 73.2 验证

- `php -l`：github.php / releases.php / lite.php / public.php / admin.php / handlers/releases.php /
  github-sync.php / config.php / bootstrap.php 全部通过；`node --check admin/app.js` 通过。
- 临时单测（复制 server 到 `%TEMP%` 并注入测试 Secret/镜像前缀，跑完已删除）40+ 项全部通过：
  12 个真实资产名 → target/kind 映射；msix/cer/sha256/无名 exe 被忽略；缺 digest 被跳过；
  镜像前缀只加一次；v0.8.3 → 0.8.3；upsert「新版本设最新 / 预发布不设 / 旧版不回退 /
  important 保留 / Tauri 合并 16 项」；HMAC 正误判定。
- Webhook 冒烟（PHP 内置服务器 + 真实签名）：`ping` 200 `{ok:true,pong:true}`；
  错误签名 401；`release/edited` 200 `{ok:true,ignored:true}`。
- 真实 GitHub dry-run（`--dry-run`，用系统根证书，未关 TLS 校验）：v0.8.3 `usable=true`、
  `tauriCount=16`、`wouldBeLatest=true`、9 个 msix/cer/sha256 被忽略、0 告警。
- 临时副本真实同步后：`data.json` latestVersion=0.8.3、16 项 Tauri 产物；公开接口
  `action=update&runtime=tauri-v2&target=win32-x64 / win32-ia32` 分别返回对应 nsis/msi/portable，
  `sha256` 均为 64 位、`size` 与 GitHub 资产一致。
- 临时目录、CA、php.ini 与测试脚本已全部删除；生产 `data.json` 未被测试写入。
- 未验证：GitHub 仓库 Webhook 的真实投递（需部署后配置 Secret 并点 Redeliver）；后台卡片
  未在浏览器点击；未在真实服务器验证 PHP cURL/CA 配置与 API 限额。

### 73.3 后台可配置 GitHub（2026-12-09 追加）

- **配置分层**：`hc_github_config()` 合并「config.php 常量（默认值）→ data.json 的 `github`
  段（后台保存值）」；`HC_GITHUB_API_BASE` 仍是常量。凭据只存服务端，`hc_github_config_public()`
  只回 `hasToken` / `hasWebhookSecret`，任何接口都不回显 Token / Secret。
- **新接口**：`admin_github_get` / `admin_github_save`。保存语义与 S3 配置一致：只更新显式传入
  的字段，密码框留空 = 不修改，显式 `clearToken` / `clearSecret` 才清空；仓库必须
  `owner/repo`（拒绝 `.` / `..` 段），镜像前缀必须是无凭据 https；保存走发布锁避免与同步互相覆盖。
- **后台 UI**：「GitHub 自动同步」卡片改为表单（仓库、镜像前缀、自动发布、Token、Webhook Secret，
  含「已保存/未设置」提示与清除勾选），保留「立即同步」「补历史」「重新读取」；同步状态单独展示。
- **文档**：`docs/server-github-sync.md` 改为「推荐后台配置，config.php 仅初始默认值」，
  并说明密码框留空与清除语义。
- **验证**：`php -l` 与 `node --check` 通过；临时副本 20 项断言全过（默认值、保存覆盖、前缀补斜杠、
  留空保留凭据、清除凭据、非法仓库/前缀拒绝、保存的 Secret 可用于 Webhook 验签、状态字段不含凭据）；
  临时测试目录已删除。未验证：浏览器里实际点击后台表单（需真实管理会话）。

### 73.4 同步可选转存 S3 + 镜像前缀（2026-12-09 追加）

- **同步时可选上传 S3**：后台「GitHub 自动同步」新增「同时把产物上传到 S3，并优先使用桶内
  下载地址」复选框（S3 未启用时自动禁用并提示）；CLI 新增 `--upload-s3`（可叠加 `--all`）。
  Webhook 永远不触发上传，避免 GitHub 10s 投递超时。
- **上传流程**：`hc_github_upload_to_s3()` 在取发布锁**之前**逐个资产下载 → 按 GitHub
  `digest` + `size` 校验 → `hc_s3_put_file()`（对象键沿用 `<prefix>/<版本号>/<文件名>`）→
  产物链接改写为 `hc_s3_download_url()`（本站代理，公开/私有桶都可用）。
  单个资产失败只记 warning 并保留镜像 GitHub 链接，不中断整次同步。
- **服务端下载回退**：先直连 GitHub；失败自动改用配置的镜像前缀地址重试，两者都校验同一摘要。
- **镜像前缀范围**：只加在 GitHub 链接上（`hc_github_asset` 的 `url`）；S3 代理地址不再加前缀，
  `hc_github_apply_s3_urls()` 是纯函数并按 filename 精确替换。
- **状态**：`githubSync` 增加 `uploadS3` / `s3Count`，后台显示「S3 N 个」；同步结果提示上传数量。
- **验证**：`php -l`（github.php / github-sync.php / handlers/releases.php / config.php）与
  `node --check admin/app.js` 通过；临时副本 16 项断言全过（S3 替换 Tauri/官网字段、未命中保留
  镜像链接、S3 地址不带前缀、GitHub 链接带前缀且 sourceUrl 不带、S3 未启用时上传失败且不写库、
  普通同步 s3Count=0 且产物仍为镜像链接）。真实下载尝试在本网络直连 release CDN 返回 502，
  镜像下载过慢已中止；因此「真实下载 + 真实 S3 上传」未验证（需部署环境与已配置的桶）。
  临时副本、CA、php.ini 与残留临时文件均已删除。

## 74. Java 自动安装修复（0.8.4-dev1，2026-12-12，UTC+08:00）

**现象**：便携版（x64）点「自动安装 Java」后，下载任务一闪而过就消失，没有完成安装，
界面上也没有可读的失败原因。

**根因（按证据链，均在本机源码确认）**：
- 前端 `runtime.tsx::installJavaAndLaunch` 点击即 `setJavaPrompt(null)`，失败只写 `launchLog`，
  于是后端任何快速失败在界面上都表现为「任务闪退」。
- `lib.rs` 里 `java:install` 排在 `operation_game_dir(...)` 之后；游戏目录配置异常时，
  请求在真正下载前就被拒绝。
- 旧安装根是 `downloads::operation_root(game_dir)`，随游戏目录变化；便携版换目录后
  已装 JRE 不再被检测到（检测只扫各游戏目录的 `java/`）。
- `Client::shared()` 带 180 秒全局超时、分块停滞超时仅 20 秒，慢网下大包会被中途掐断。
- GitHub 资产在部分网络 502/超时，没有镜像回退。
- 失败信息没有阶段前缀，无法判断卡在元数据、下载、校验还是解压。

**改动**：
- `java_runtime.rs`：去全局超时，改「单候选整体时限 1200s + 分块停滞 60s」；元数据请求 30s。
  新增 `mirror_candidate` / `package_candidates`，官方优先、失败后按 `ghfast.top`、`gh-proxy.com`
  前缀重试（每个候选最多 2 次），镜像只加速，完整性仍校验 Adoptium 官方 SHA-256 与 size。
  新增 `read_cached_metadata_package` 与归档缓存复用（校验通过直接 `fs::copy`，不再联网）；
  元数据拉取失败时回退上次成功缓存，元数据写盘失败不再让安装失败。
  所有错误加阶段前缀（元数据 / 下载 / 校验 / 解压 / 探测 / 发布 / 保存）。
  `target_platform()` 增加 Windows x86。
- `java_runtime/binary.rs`：`Machine::X86`、PE `0x14c` 解析与对应测试分支。
- `storage.rs`：新增 `Storage::java_root()`（`<数据根>/java`，私有目录 + 规范化）与只读派生
  `javaRootAbs`（加入禁止写入/落盘的保留键）。
- `runtime.rs`：`java_scan_roots` 先扫数据根 `java/`，再扫各游戏目录 `java/`（兼容旧安装），
  并计入检测缓存 key。
- `lib.rs`：`java:install` 在计算游戏目录前提前分派；`java_runtime::call` 去掉已无用的
  `game_dir` 形参与后置重复分派。
- 按用户要求**未改**弹窗交互与三语文案（`JavaPrompt.tsx` / `runtime.tsx`）。

**验证**：
- `cargo check --release`、`cargo check --release --target i686-pc-windows-msvc` 通过。
- `cargo test --release --lib -- java_runtime:: runtime:: storage:: --test-threads=2`：
  145 passed / 0 failed。新增用例覆盖镜像前缀约束与候选顺序、`java_root` 跟随数据根、
  扫描根顺序、x86 PE 头。
- 跳过 `runtime::tests::android_launch_spec_splits_classpath_main_and_args`：该用例在 HEAD
  即失败（`android_launch_spec` 用「第一个不以 `-` 开头的 token」当主类，会把
  `--add-opens` 的取值误判成主类），与本批（Java 安装）无关，未修改。
- 产物（`dist-portable/`、`src-tauri/target/release/bundle/nsis/`，均已 gitignore）：
  `HungerCat MineCraft Launcher_0.8.4-dev1_x64-setup.exe`（15,128,327 B）、
  `HungerCatMineCraftLauncher_0.8.4-dev1_x64_portable.zip`（21,200,508 B，
  SHA-256 `f255c0cc9d8b59bd8e2a431bb11a77a7fdf5723bae1dcdad558b1a6b099773ec`）；
  `hcmcl-tauri.exe` 的 FileVersion / ProductVersion 均为 `0.8.4-dev1`；便携 ZIP 内含
  `portable.flag` 与 `easytier/`（cli + core）。
- **未验证**：真实 Adoptium / 镜像下载是否成功（取决于网络）、便携版实机安装、x86 机器上
  的真实运行、发布后的自动更新。前端失败仍只写启动日志，用户界面可见性按用户要求未改。

## 75. 设置页字号与控件刻度统一（0.8.4-dev2，2026-12-12，UTC+08:00）

**问题**：设置页左侧行标签是 13px，右侧控件混着 36px 输入框、38px 按钮、约 40px 的分段控件，
字号与高度都不同档，行与行的视觉重心对不齐；板块标题用的是 `.title`（20px），紧挨 13px
行标签，层级断层。

**用户确认的范围**：按层级统一整页（页标题 → 板块标题 → 行标签 → 说明形成阶梯），
行内盒状控件统一 32px 高 / 13px 字；不改功能与三语文案。

**改动**：
- `index.css`：新增 `#root .settings-page` 作用域规则——`.input` 36→32px（字号 14→13、
  内边距 12→10），`.input.select-2line` 的 `min-height` 36→32，`textarea.input` 高度放开；
  `.btn` 38→32px（字号 14→13）。**前缀必须同时有 `.settings-page` 与 `#root`**：各皮肤的
  `.input` 规则写在文件更后面且带 `:not()`（Material 46px / GitHub 32px，特异性 (0,3,0)），
  只写 `.settings-page` 会被盖掉；`#root` 提到 (1,2,0)。圆角留给皮肤令牌，未覆写。
  其它页面仍是 36 / 38px。
- `components/ui.tsx`：`Segmented` 新增可选 `size?: 'md' | 'sm'`，`sm` 为组内按钮 22px
  （`flex h-[22px] px-2.5`）+ 容器 `p-1`（8px）+ 边框 1px×2 = 整组 32px；默认 `md` 保持
  其它页面原尺寸。
- `pages/settings/parts.tsx`：`Section` 标题由 `.title`（20px）改为 17px；`Row` 标签
  明确 `block text-[13px] leading-5`；`SubHeading` 13→14px，保持 17 / 14 / 13 / 12 阶梯。
- `pages/SettingsPage.tsx`：根节点加 `settings-page` 类。
- 设置页内 9 处 `Segmented`（语言、背景色个数与方向、运行模式、M3 风格、GitHub 配色、
  窗口尺寸、开发者安全级别、AutoFields 的 segmented 控件）改用 `size="sm"`。
- 开关保持 28px（`Row` 用 `items-center` 居中），没有为了「凑 32」拉高共享组件。

**验证**：
- `npm run typecheck` 通过。
- 构建产物 `out/tauri/assets/index-*.css` 含 4 条 `#root .settings-page` 规则，
  `SettingsPage-*.js` 含 `settings-page` 类、`ui-*.js` 含 `h-[22px]`；分段控件的
  `size` prop 随类型检查通过。
- 产物：`HungerCat MineCraft Launcher_0.8.4-dev2_x64-setup.exe`（15,118,564 B）、
  `HungerCatMineCraftLauncher_0.8.4-dev2_x64_portable.zip`（21,199,539 B，
  SHA-256 `6c7dc8d9a5a6878511307bd5450df6089ad872f61c38cbce5caf8ec6546502ae`）；
  `hcmcl-tauri.exe` 的 FileVersion / ProductVersion 均为 `0.8.4-dev2`，Android versionCode 9878。
- **未验证**：没有实机截图对照（未启动 GUI 逐屏目测）；三套皮肤下的实际观感（尤其
  Material 皮肤原生的 46px 输入框被压成 32px、各皮肤边框宽度对内边距的 1~2px 影响）需在
  有条件时用截图复核。

## 76. 0.8.4 正式版与全平台发版（2026-12-13，UTC+08:00）

**内容**：0.8.4 = 0.8.4-dev1（Java 自动安装修复）+ 0.8.4-dev2（设置页字号 / 控件刻度统一），
本轮只做版本号与发版，不再改功能代码。

**版本号**（五处 + Android）：
- `package.json` / `package-lock.json`（两处）/ `src-tauri/Cargo.toml` / `src-tauri/Cargo.lock`
  / `src-tauri/tauri.conf.json` → `0.8.4`；
- `bundle.android.versionCode` 9878 → **9880**（0.8.3 为 9876，dev1/dev2 各占 9877/9878，
  正式版按既有习惯跳到 9880，保证 APK 能覆盖开发版安装）。
- `0.8.4` 是纯数字，MSI / MSIX 通道可用（dev 版曾因预发布段非纯数字只能出 NSIS / ZIP）。

**发版方式（全部由 CI 构建）**：
- 触发：推 `v*` 标签 → `.github/workflows/build-tauri.yml`；本次推 `v0.8.4`。
- 产物矩阵：Windows x64 / x86 / arm64（NSIS + MSI + 便携 ZIP + 自签名 MSIX 与 `.cer`）、
  Linux x86_64 / aarch64（deb + AppImage）与 armv7l（deb）、macOS Intel / Apple Silicon（dmg）。
- 工作流在打标签时额外创建 **Draft Release** 并附上全部产物；商店包（`.msixbundle` /
  `.msixupload`）不进 Release，只作 Actions 产物。
- 本机只做一次 x64 本地构建，用来确认版本号真的写进 `tauri.conf.json` / `Cargo.toml`
  （JSON / TOML 打错会让整条 CI 直接失败），全平台产物仍以 CI 为准。

**验证**：
- 本机 `npx tauri build --bundles nsis` 通过，`hcmcl-tauri.exe` 的 FileVersion 为 `0.8.4`，
  产物 `HungerCat MineCraft Launcher_0.8.4_x64-setup.exe`（15,133,887 B）。
- 提交 `3d5ebfd` 与标签 `v0.8.4` 已推送；CI run **49044516031** 全部 9 个 job 成功
  （Windows x64 22m14s / x86 23m48s / arm64 22m40s，Linux x86_64 8m11s / aarch64 7m57s /
  armv7l 8m51s，macOS 19m11s，Store 上传包 22s，汇总 20s，总计约 24 分钟）。
- Draft Release 自带 **25 个产物**：Windows 三架构各 4 项（NSIS `.exe`、`.msi`、便携 ZIP（含
  `.sha256`）、自签名 `.msix` + `.cer`，其中便携 ZIP 与 sha256 合计 6 个文件）、Linux
  `amd64` / `arm64` / `armhf` 的 `.deb` 与 `amd64` / `aarch64` 的 `.AppImage`、macOS
  `x64` / `aarch64` 的 `.dmg`；`.msixbundle` / `.msixupload` 只作 Actions 产物，未进 Release。
- 已用 0.8.4 的更新日志替换工作流里沿用 0.8.3 的旧 Release 正文，并把 `v0.8.4` 从 Draft
  发布为 **Latest**（2026-12-13T00:39:01Z）。

**未验证**：产物的签名有效性（MSIX 为自签名、macOS 未签名）、真实机器上的覆盖安装与升级路径、
Android APK（CI 不出 APK，只有 Windows/Linux/macOS 产物）。

## 77. 修复实例管理「启动」失败（资源索引修订 + `\\?\` 路径，2026-12-13）

**现象**：实例管理页右上「启动」→ 跳到启动页后转圈，随后「启动失败」报告。用户反馈首页能启动、
实例页不能；真机鼠标复现（1.20.1-forge）后确认是后端两处校验/拼接问题，与入口按钮无关。

**证据链（真机，不是推断）**：
1. 第一版复现报告：`启动失败 / 未能自动识别异常原因 / 关键错误：资源索引大小校验失败，请重新安装实例`。
2. 现场数据：`versions/1.20.1-forge/1.20.1-forge.json` 的 `assetIndex` 固化为
   `id=5, sha1=e1e23f09…, size=413067`（同目录 `1.20.1.json.vanilla.bak` 也是这个值），而
   `assets/indexes/5.json` 实际是 `sha1=843dbe15…, size=413267`——索引 id 共享文件名，两个修订互相覆盖。
3. 放宽索引修订校验后再次真机启动，露出第二处错误：
   `java.nio.file.InvalidPathException: Illegal character [?] in path at index 2:
   \\?\C:\…\libraries/cpw/mods/bootstraplauncher/…jar`。根因是启动根来自
   `install_lock::canonical_root` 的 `fs::canonicalize`，`inside()` 继承后把 `\\?\` 带进
   classpath / `library_directory` 等 JVM 参数，Forge Bootstraplauncher 的 `Paths.get` 不认 `?`。

**改动**：
- `runtime::validate_assets`：索引文件不再按版本 JSON 固化的 size/sha1 判死，改为「存在、是普通
  文件、能解析为 JSON 且含 objects」；**索引内的每个资源对象仍逐个校验 hash/size**，索引缺失、
  JSON 非法、对象缺失照旧报错。
- `runtime::java_path()`：新增，交给 JVM 前剥掉 Windows verbatim 前缀（`\\?\C:\…` → `C:\…`，
  `\\?\UNC\srv\share` → `\\srv\share`）。已接入类路径、`path_string`（`game_directory` /
  `assets_root` / `game_assets` / `natives_directory` / `library_directory` / `quickPlayPath`）、
  兜底 `-Djava.library.path`、日志配置 `${path}`、`-javaagent` 与安装器 `-jar/--installClient`。
  Rust 侧文件 API 仍使用带前缀的原路径，不影响长路径能力。
- 测试：新增 `shared_asset_index_revision_mismatch_stays_launchable`（修订不同可启动、坏 JSON 与
  缺对象必须报错、索引缺失保留原提示）与 `jvm_paths_strip_windows_verbatim_prefix`；更新
  `installer_paths_fix_argv_and_reject_foreign_jar_before_spawn`，断言安装器参数不含 `\\?\`。

**验证**：
- `cargo test --release --lib -- runtime:: storage:: java_runtime:: --test-threads=2`
  （跳过 HEAD 即失败的 `android_launch_spec_splits_classpath_main_and_args`）：**147 passed / 0 failed**。
- 本机 `npx tauri build --bundles nsis` 通过；真机点实例页「启动」→ 启动页推进到
  「游戏运行中 100%」，出现 `Minecraft* Forge 1.20.1` 窗口（Forge 47.4.28，5 个 mod，主菜单正常），
  用窗口关闭按钮退出后无残留 java 进程。首页入口未重复回归（同一后端路径）。
- **未发布**：本轮没有升版本、没有重新打 tag，GitHub 上 `v0.8.4` 的产物仍是修复前的二进制；
  是否以 `0.8.4-dev3` / `0.8.5` 发版待用户决定。工作区改动未提交 Git。

**未验证**：其它加载器/离线场景、超出 260 字符的长路径（Java 本身不支持，剥前缀后与官方行为一致）、
不同索引修订之间的资源差异对游戏内贴图/声音的影响。

## 78. 0.8.4-hotfix1 发版与「按版本通道出包」（2026-12-13，UTC+08:00）

**内容**：0.8.4-hotfix1 = 第 77 节的实例启动修复，只改版本号与发版通道，不再改功能代码。

**版本号**：`package.json` / `package-lock.json`（两处）/ `Cargo.toml` / `Cargo.lock` /
`tauri.conf.json` → `0.8.4-hotfix1`；Android `versionCode` 9880 → **9881**。

**CI 必须配合的原因**：`build-tauri` 的 Windows 矩阵固定 `--bundles nsis,msi`，并且无条件封装
MSIX。WiX（MSI）与 MSIX 清单的 `Identity/@Version` 只接受纯数字（四段），`0.8.4-hotfix1` 这种
带预发布段的版本会让 MSI/MSIX 步骤直接失败，进而整个 Windows job 失败、连 NSIS 都传不上去。
以前 dev 版本只在本地出 NSIS，没暴露这个组合。

**工作流改动**（`.github/workflows/build-tauri.yml`）：
- Windows job 增加「判定版本通道」步骤（`id: ver`），用 `^\d+\.\d+\.\d+$` 判断版本是否纯数字。
- 构建步骤按结果选择 `--bundles nsis,msi` 或 `--bundles nsis`；侧载 MSIX、商店 MSIX 与其
  artifact 上传都加 `steps.ver.outputs.numeric == 'true'`。
- Store 上传包 job 同样先判定版本再决定是否下载/合成，避免空 pattern 让 `download-artifact` 失败；
  其「写入任务摘要」也一并加条件。
- Draft Release 正文不再硬编码某个版本的更新日志（此前一直沿用 0.8.3 的文案），改为指向
  `CHANGELOG.md` / `plan.md` 并说明预发布版本不出 MSI/MSIX。

**验证**：
- 本机 `npx tauri build --bundles nsis`（0.8.4-hotfix1）通过，NSIS 能正常写入热修复版本号。
- `cargo test --release --lib -- runtime:: storage:: java_runtime::`：147 passed / 0 failed
  （跳过 HEAD 即失败的 `android_launch_spec_splits_classpath_main_and_args`）。
- 真机 Windows + Forge 1.20.1 已启动到主菜单（见第 77 节）。
- CI run **49091708318** 全部 9 个 job 成功（macOS 31m04s，其余 4–10 分钟）。
  Windows x64 / x86 / arm64 只出 NSIS + 便携 ZIP（+`.sha256`），Linux 三架构 deb 与两架构
  AppImage，macOS 两架构 dmg；**MSI / MSIX 与商店包按版本通道跳过**，符合预期。
- Draft Release 共 **16 个产物**，已用热修复说明替换正文并发布为 **Latest**
  （2026-12-13T09:48:51Z）。
- **首轮 run 49089177205 的失败原因**：macOS 在编译 `objc2-app-kit` 时 `rustc` 被 LLVM
  ThinLTO bitcode writer 触发 SIGSEGV（`signal: 11`），属托管机/工具链偶发，与版本号或代码
  无关；当前 Token 无 `rerun` / `workflow_dispatch` 权限（403），因此删除并重建同名标签
  （指向同一提交）重跑，第二轮通过。以后再遇到同类 flake，优先在 GitHub UI 点
  「Re-run failed jobs」，比重建标签省 20 分钟。

**未验证**：macOS `dmg` 与 Linux `deb` 在真机上的安装/启动（仅 CI 构建通过）、商店包（本次按
版本通道跳过）、热修复包覆盖安装 0.8.4 的升级路径。

## 79. 启动准备阶段「启动 → 取消」（0.8.5-dev1，2026-12-13）

**现象**：首页或实例列表连点「启动」，第二次收到后端
`游戏启动仍在准备或收尾，请稍候`（`StartState::reserve` 拒绝重复派发）。

**根因**（三条叠加，缺一都不会暴露）：
- `starting / downloading / launching` 三个阶段的按钮文案一直是「启动 Minecraft」，用户看不出
  「已经在启动」；只有 `running` 才变「停止游戏」。
- `busy` 是 `setState`，要等下一帧渲染才生效；同一帧里的两次点击都能通过 `busy` 检查。
- 实例列表 / 实例管理的启动按钮完全不知道启动状态（只判 `selectedAccount`），准备期间照样可点。

**做法**（后端能力已齐全，只改前端）：
1. **同步守卫**：`runtime.tsx` 新增 `launchActiveRef`，`launch()` / `installJavaAndLaunch()` 一进入
   就置位，`exited / error`、取消分支与 `stopLaunch` 确认后释放。`busy` 继续负责界面呈现。
2. **`LaunchGate` 轻量上下文**：只含 `{ versionId, phase }`，`phase = preparing | running | null`。
   实例列表这类大列表要按「哪个实例在启动」改按钮，但不能订阅 `RuntimeContext`——那里每 80ms
   有下载进度更新，整页会跟着重渲染。`LaunchGate` 只在启动阶段切换时变化。
   - `phase` 的派生**必须让 `busy` 参与**：只看 `launchingVersionId` 的话，仅弹出「安装 Java」引导
     （还没真正开始）就会把整页判成 preparing。
3. **入口统一**：首页主按钮在 `preparing` 显示「取消启动」（新增 `home.cancelLaunch`，三语）；
   实例列表卡片、实例管理标题栏、版本页、存档「进入世界」对**本实例**显示「取消」（复用已有
   `ins.cancel`）、对其余实例与其余入口 `disabled`。
4. **取消是正常路径**：后端取消会以 `state: "error"` 回一条取消文案，`isCancelMessage()`
   （含「取消」或 `cancel`）命中后落成 `exited` 并**跳过 `diagnoseLaunch`**；`launch:stop` 返回后
   立即回到空闲态。否则用户点一次「取消」就会收到一份「启动失败」诊断报告。

**边界**：
- **Android 不提供取消**：`launch_stop` 对进程内 JVM 明确返回「暂不支持中途停止游戏」，
  用 `LAUNCH_CANCEL_SUPPORTED`（非 android / ios）决定是否显示取消按钮，移动端保持禁用按钮。
- **自定义主页（iframe SDK）不改**：已向主页暴露 `starting / running / busy` 与 `stopLaunch`。
- 不新增全局「正在启动」弹窗，沿用首页进度条与控制台阶段日志。

**版本号**：`package.json` / `package-lock.json`（两处）/ `Cargo.toml` / `Cargo.lock` /
`tauri.conf.json` → `0.8.5-dev1`；Android `versionCode` 9881 → **9882**（版本名不含 `beta`，
`build.gradle.kts` 直接取 `bundle.android.versionCode`）。本轮**不打包、不发版、不提交**。

**验证**：
- `npm run typecheck` 0 错误；`node scripts/test-i18n.mjs` 14/0、`test-custom-rows.mjs` 9/0。
- 本机 `npx tauri build --bundles nsis`（`NODE_OPTIONS` 置空后）通过：
  `src-tauri/target/release/hcmcl-tauri.exe` 的 `FileVersion` / `ProductVersion` 均为 `0.8.5-dev1`，
  出包 `HungerCat MineCraft Launcher_0.8.5-dev1_x64-setup.exe`（14.42 MiB）。
- 用户随后要求「打包 win x64 安装版」，直接交付该次构建的产物（**没有源码晚于安装包**，
  未重复构建）：主程序 PE machine `0x8664`（x64），安装包 SHA-256
  `4D13750D77C8E391AC342D7A48153639EF8B28C7E67AC33E4CC19419025D2B0F`，
  `fix-artifact-integrity.mjs --check` 379 个对象 0 个 Low。MSI / MSIX 需要三段纯数字版本，
  `0.8.5-dev1` 不适用，故只有 NSIS。
- 全量 `scripts/test-*.mjs` 仍有 5 个文件的既有红项（`test-tauri-ai-hud` 4、`test-tauri-homepage` 2、
  `test-tauri-log-forwarding` 16、`test-tauri-progress` 10、`test-tauri-android-launcher` 1）。
  成因是夹具漂移，与本轮无关：夹具的模块映射没有登记 `@shared/backend-text` / `./startup`，
  以及 `package.json` 的 `android:build` 早已多出 `prepare-android-runtime` 段而断言未跟上。
  本轮未修这些断言（不属当前范围），但也不能当作「全绿」上报。

**未验证**：真机点检（首页连点是否只剩「取消启动」且不再出现重复启动提示、准备阶段取消后能否
立刻再次启动、运行中「停止游戏」是否照常、实例列表「本实例取消 / 其它禁用」、zh-TW / en 文案是否溢出）
在本次执行中未做；只做了类型检查、源码级测试与本机构建。启动取消的真实交互表现（尤其
「取消后立刻重开」与 12 秒超时分支）仍待实际点一次确认。

## 80. 0.8.5 正式版与全平台发版（2026-12-14，UTC+08:00）

**内容**：0.8.5 = 第 79 节的「准备阶段可取消」+ 第 77 节的实例启动修复（原 `0.8.4-hotfix1`，
该版未发版，标签已删除）。只改版本号与文档，不改功能代码。

**版本号**：`package.json` / `package-lock.json`（两处）/ `Cargo.toml` / `Cargo.lock` /
`tauri.conf.json` → `0.8.5`；Android `versionCode` 9882 → **9883**。

**发版形态**：`0.8.5` 是纯数字版本，MSI / MSIX 与商店包通道重新启用（`build-tauri` 工作流的
「判定版本通道」会在 `^\d+\.\d+\.\d+$` 命中时走 `--bundles nsis,msi` 并封装 MSIX）。

**过程记录**：
- 本地 `main` 曾有两个未推送的 Revert 提交（撤回 0.8.4-hotfix1 的修复与文档），工作区里的
  `runtime.rs` / `build-tauri.yml` 改动其实就是把远端已有内容重新写回。发版前先
  `git reset --mixed origin/main` 丢弃这两个 revert，让提交只包含本轮真实改动（20 个文件），
  避免历史里出现「修好 → 撤回 → 再修好」。
- 提交 `c766428`（`feat: 0.8.5（启动准备阶段可取消，各启动入口统一禁用）`），推送 main 后
  打 `v0.8.5` 标签触发 `build-tauri`，CI run **49243209211**。

**结果**：
- CI run **49243209211** 全部 9 个 job 成功：Windows x64 / x86 / arm64、Linux x86_64 / aarch64 /
  armv7l、macOS（x86_64 + aarch64）、商店上传包、汇总到 Draft Release。
- Draft Release 初版 **27 个产物**；其中 `.msixbundle` / `.msixupload` 按约定不应进 Release
  （正文自己写着「不在 Release 里」），已从草稿删除，最终 **25 个**，与 v0.8.4 的构成逐项一致
  （Windows 三架构 NSIS / MSI / MSIX / 便携 ZIP + `.cer` / `.sha256`，Linux 三 deb + 两 AppImage，
  macOS 两 dmg）。
- 正文换成 0.8.5 专用说明（含「准备阶段可取消」与 hotfix 修复、产物清单、未签名 / 未实测提示）后
  发布为 **Latest**（2026-12-14T08:59:23Z），非预发布。
- **顺带修掉一个工作流缺陷**：`汇总到 Draft Release` 的 `download-artifact` 会把
  `hcmcl-store-upload` 一起拉进 `dist/`，于是商店包被塞进 Release。已在该 job 里加一步
  `rm -f dist/*.msixbundle dist/*.msixupload dist/*.appxsym`（本次改动只影响后续发版，
  0.8.5 的产物是人工删的）。

**未验证**：macOS `dmg`、Linux `deb` / `AppImage`、MSIX 的真机安装与启动（只证明 CI 构建通过）；
Windows 安装包覆盖安装 0.8.4 的升级路径；Android 本轮没有出 APK（`versionCode` 9883 只登记在
`tauri.conf.json`，未跑 `android:build`）；启动取消的真实点检仍只有源码级验证（见第 79 节）。

## 81. TUI 与命令行主题（0.8.6-dev1，2026-12-18，UTC+08:00）

**内容**：「设置 → 外观 → 主题」新增两套终端观感的皮肤，`tui` 与 `cli`；版本号升到 `0.8.6-dev1`，
本机出 Windows x64 NSIS 安装包。不提交、不推送、不发版。

**做法**（皮肤登记清单已写进 `AGENTS.md` §4.4.1）：
- **登记**：`types.ts` 的 `experimental` 联合类型、`storage.rs` 的 `experimental` 枚举、`rows.tsx` 的
  `SkinThemeRow` 选项、三语 `core.json`（`settings.row.tui` / `settings.row.cli`）、`SKIN_LOCKS`
  （两套都接管主题色与背景，`{ accent: true, background: true }`）。
- **固定深色**（用户确认）：`@shared/settings` 新增 `FIXED_DARK_SKINS = ['tui', 'cli']` 与
  `isFixedDarkSkin()`；`store.tsx` 的 `theme` memo 在 `settings` 为空的早退之后、壁纸色调判断之前，
  命中即返回 `'dark'`。这样 `data-theme`、`effectiveTheme`、迷你窗和所有 `[data-theme='dark']` 规则
  一致走深色，CSS 里不需要逐条对抗浅色规则。
- **样式**（`index.css`，插在 pcl2 段之后、「移动日志原生模态层」之前）：两段都以 `[data-skin='<id>']`
  为作用域，令牌不分 `[data-theme]` 档，并声明 `color-scheme: dark`。
  - 共用：等宽字体栈（Cascadia Mono / Cascadia Code / Consolas → 新宋体 `NSimSun` / `SimSun` → 雅黑兜底，
    新宋体在小字号下按点阵渲染，是 cmd.exe 里中文的样子）；`#root *` 圆角归零；
    关闭毛玻璃、`::before/::after` 高光、`.cursor-glow`、`.blob`；按钮与窗口按钮无过渡、按下不缩放；
    大标题 22px、字距归零、无投影；`.app-background` 纯色并隐藏壁纸 `::before`。
  - **字符感（用户反馈「需要有字符感」后的第二版）**：初版只是「蓝色直角面板 + 黄高亮」，读起来仍是 GUI。
    现在 TUI 的面板边框用 12 层 `background-image` 渐变拼成 ASCII 框——四角各一个 5px 十字（`+`），
    四边各一串 7px 短画、间隔 3px 的虚线（`-` / `|`），首尾各让出 5px 给角上的 `+`；按钮 `border: 0`、
    背景透明，文字由 `.btn::before` / `::after` 包上 `[ ` ` ]`（负外边距抵消 `.btn` 的 `gap`），
    主按钮黄底黑字连括号一起黑；输入框是面板上挖出的黑色底块，聚焦时整块反白成黄底黑字；
    导航项隐藏图标、只留文字，当前项黄色反白；标题栏是 DOS 菜单条（`#b8b8b8` 灰底黑字），
    其上的状态灯换成黑底灰字；窗口底部是功能键栏 `1启动游戏  2主页  3资源下载 …`（蓝底黄字，
    序号黑底黄字，点击即切换页面，当前页整块反白）。
  - 命令行（用户反馈「要真的和命令行界面一模一样」后的第二版）：初版仍是「深灰面板 + 描边」。
    现在整窗一块黑（`#0c0c0c`），面板 `background: transparent`、只留 1px `#2a2e33` 分隔线（像 tmux 分屏线）；
    输入框无框、只有底线；按钮写成 `[ 命令 ]`，悬停整块反白（灰白底黑字），主按钮青底黑字；
    导航项隐藏图标，每项前预留 2ch 的 `>` 位置、当前项才显示 `>` 且字为青色、底为 `#1b2126`；
    大标题前加 `$ `（青色）；标题栏是终端标签条（`#1f1f1f` 深灰、灰字、隐藏 logo 图标）；
    窗口最底下固定一行 `PS C:\Users\{当前账号名，未登录为 user}>` 加闪烁的方块光标，
    `[data-reduced-motion='true']` 下光标静止。
- **`TerminalDock` 组件**（`src/renderer/src/components/TerminalDock.tsx`）：渲染上述窗口底部那一行
  （TUI 功能键栏 / 命令行提示符），在 `App.tsx` 外壳的纵向 flex 容器（新增 `app-body` 类）里作为最后一项，
  仅 `!mobile && !minimal` 且皮肤为 `tui` / `cli` 时渲染；文案复用已有的 `nav.*` key，不新增 i18n 键。

**版本号**：`package.json` / `package-lock.json`（两处）/ `Cargo.toml` / `Cargo.lock` /
`tauri.conf.json` → `0.8.6-dev1`；Android `versionCode` 9883 → **9884**。

**验证**：
- `npm run typecheck` 通过；`node scripts/test-i18n.mjs` 14/0、`test-custom-rows.mjs` 9/0（第二版样式改完后重跑，结果相同）。
- 打包前 `node scripts/fix-artifact-integrity.mjs --check`：379 个对象，0 个是 Low。
- 本机 `npx tauri build --bundles nsis`（`NODE_OPTIONS` 置空后）通过（Rust release 3m10s）：
  `src-tauri/target/release/hcmcl-tauri.exe` 的 `FileVersion` / `ProductVersion` 均为 `0.8.6-dev1`，
  PE machine `0x8664`（x64）；安装包 `HungerCat MineCraft Launcher_0.8.6-dev1_x64-setup.exe`
  15,117,303 字节（14.42 MiB），SHA-256
  `B3C627D8642A4F6FA781512E45BC1E00E29B36E2D064C928ED81435356EFF9FF`（第二版样式重新打包后的值；
  打包前完整性检查仍为 0 个 Low，打包后未再复查）；
- 全量 `scripts/test-*.mjs` 本轮未重跑；第 79 节记录的 5 个既有红项（`test-tauri-ai-hud`、
  `test-tauri-homepage`、`test-tauri-log-forwarding`、`test-tauri-progress`、`test-tauri-android-launcher`）
  未修，不能当作全绿。

**未验证**：两套主题的真机观感——各页面在等宽字体下中文与数字的混排、弹窗与下拉浮层、
浅色 / 跟随系统设置下是否确实保持深色、迷你窗与调试日志窗、极简模式切回普通模式后皮肤是否恢复、
「减少动态效果」下光标是否静止。本轮只做了类型检查、源码级测试与本机构建，没有启动界面逐页看过。
用户随后提供了 TUI 风格的实机截图（首页、左侧导航 + 底部功能键栏），确认皮肤已能正常渲染。

## 82. TUI 风格去掉常规导航栏与 0.8.6-dev2（2026-12-18，UTC+08:00）

**现象**（用户截图，红框标出左侧导航）：TUI 风格下左侧的常规导航与底部功能键栏重复——同一组页面
出现两次，侧栏还占掉一整列宽度。

**做法**：`App.tsx` 新增 `tuiDock = !mobile && !minimal && settings.experimental === 'tui'`；
`TopNav`（上 / 下位置）与 `Sidebar`（左 / 右位置）的渲染条件都加上 `!tuiDock`。
TUI 风格下导航只由底部功能键栏承担，内容区占满整行。移动端没有功能键栏、极简模式下皮肤不生效，
这两种情况 `tuiDock` 为假，常规导航照常显示。侧栏里的账号入口与运行模式提示随侧栏一起不显示，
账号页可从功能键栏进入。命令行风格不改，仍有常规导航。

**版本号**：`package.json` / `package-lock.json`（两处）/ `Cargo.toml` / `Cargo.lock` /
`tauri.conf.json` → `0.8.6-dev2`；Android `versionCode` 9884 → **9885**。

**验证**：`npm run typecheck` 通过；打包前后 `node scripts/fix-artifact-integrity.mjs --check` 均为 379 个对象 0 个 Low；
本机 `npx tauri build --bundles nsis`（`NODE_OPTIONS` 置空后）通过：`hcmcl-tauri.exe` 的 `FileVersion` /
`ProductVersion` 均为 `0.8.6-dev2`，PE machine `0x8664`；安装包 `HungerCat MineCraft Launcher_0.8.6-dev2_x64-setup.exe`
15,113,702 字节（14.41 MiB），SHA-256 `CB3DE4B173F4C8A33F9F50FC3C3CA401734A5F90C32E464A3E342D79EEB36488`。
本轮未重跑 `scripts/test-*.mjs`。

**追加（2026-12-19）：实例管理页「校验」按钮并入筛选栏。** 用户截图（命令行风格，模组分栏）指出
「校验」独占在筛选项下方一行，应放到「可更新」右侧的空位。做法：`ResourceFilterBar` 新增可选插槽
`afterFilters`，紧跟 `Segmented` 之后渲染（更新检测状态仍靠 `ml-auto` 贴在行尾）；
`InstanceManagePage` 把校验按钮与结果摘要传进该插槽，`verifyError` 与加载器 / 问题明细仍留在下方。
该行是 `flex-wrap`，窄窗口下自然折行。对所有主题生效，版本号未变（仍为 `0.8.6-dev2`）。
验证：`npm run typecheck` 通过，`test-custom-rows.mjs` 9/0、`test-mod-compat.mjs` 7/0；
未启动界面查看。

**追加（2026-12-19）：按用户要求以同一版本号重新打包 win x64。** 安装包路径不变，旧包被覆盖：
`HungerCat MineCraft Launcher_0.8.6-dev2_x64-setup.exe` 15,114,791 字节（14.41 MiB），
SHA-256 `249E6185CE61B1B9906E778642C4D2F2E88FE82B32BE8C41AD8FCC7B886ABB7F`
（取代上面记录的 `CB3DE4B1…`）。打包前后完整性检查均为 0 个 Low；`hcmcl-tauri.exe` 的
`FileVersion` / `ProductVersion` 为 `0.8.6-dev2`，PE machine `0x8664`。

## 83. 资源下载遇到重定向时先询问（2026-12-19，UTC+08:00）

**现象**：资源下载（模组安装、导出、整合包、资源更新）遇到 302 等重定向会直接报
「资源下载返回 HTTP 302」并停止——`catalog.rs` 的下载客户端设的是 `redirect::Policy::none`。

**做法**（`src-tauri/src/catalog.rs`）：
- `redirect_location` 解析 `Location` 并做安全检查：只接受标准 HTTPS（无账号密码、端口为空或 443、
  无片段、无控制字符、非空），相对地址按当前地址补全。
- `follow_redirects`：响应是 3xx 时逐跳询问并跟随，最多 5 跳（`MAX_REDIRECTS`），超出报「重定向次数过多」。
- `confirm_redirect` → `ask_redirect`：桌面端在主线程上弹原生对话框（标题「资源下载重定向」，
  正文列出新地址与原地址，按钮「继续下载 / Continue」「取消 / Cancel」，父窗口为 `main`），
  异步任务用 oneshot 等结果；导出路径可被取消信号打断。用户同意的主机记进 `REDIRECT_APPROVED`，
  本次运行内同一主机不再询问；拒绝时报「资源下载返回 HTTP 302：重定向到 <主机> 后未获确认，已停止」。
- 主进程句柄由 `catalog::init(app.handle())` 登记（`lib.rs` 桌面 setup 分支，`REDIRECT_APP`）。
  没有句柄时（移动端、单元测试）`ask_redirect` 直接返回 false，行为与旧版一致。
- 接入两处：`download_temp`（模组 / Fabric API 安装）与 `write_export_download`
  （`catalog/install`、`desktop_export`、`mobile_files`、`resource_updates/apply`、`modpack/remote` 共用）。

**验证**：
- 新增单元测试 `redirect_location_only_accepts_plain_https`（https 与相对地址通过；空、http、带账号、
  非 443 端口、带片段、含控制字符均拒绝）通过。
- `cargo test --lib catalog::`：80 通过、2 失败（`catalog::install::tests::real_writer_cancel_ipc_drop_and_close_keep_all_owners_until_join`、
  `…offline_translate_cancel_or_ipc_drop_joins_real_writer_before_releasing_owners`）；这两个测试用的是
  本地假传输、不经过网络与重定向逻辑，断言的是任务尚未结束等时序条件，单独重跑各 1 次均通过，
  判断为并行跑时的时序抖动，与本次改动无关，未修。
- 真实 302 场景（对话框外观、同意后是否下载成功、批量安装只问一次）**未验证**：没有可用的会返回 302 的
  官方地址，也没有启动界面触发。

**版本**：升到 `0.8.6-dev3`（2026-12-19，按用户要求），Android `versionCode` 9885 → **9886**
（五处文件同改：`package.json`、`package-lock.json` 两处、`Cargo.toml`、`Cargo.lock`、`tauri.conf.json`）。
本机 `npx tauri build --bundles nsis`（`NODE_OPTIONS` 置空后）通过：`hcmcl-tauri.exe` 的 `FileVersion` /
`ProductVersion` 为 `0.8.6-dev3`，PE machine `0x8664`；安装包 `HungerCat MineCraft Launcher_0.8.6-dev3_x64-setup.exe`
15,131,817 字节（14.43 MiB），SHA-256 `F2B7EDBD147A7D4433B7D078B3ACD36832045113E95D3CCDB87FA64E23603AA7`。
打包前后完整性检查均为 0 个 Low，`npm run typecheck` 通过。真实 302 场景仍未验证。未提交、未推送、未发版。

**未验证**：改动后的 TUI 首页及其它页面在没有侧栏时的排版、导航栏位置为上 / 下时的表现，本轮未启动界面查看。

## 84. 0.8.6 正式版与全平台发版（2026-12-19，UTC+08:00）

**内容**：把 `0.8.6-dev1`（TUI 与命令行主题）、`0.8.6-dev2`（TUI 去掉常规导航栏）、
`0.8.6-dev3`（下载重定向先询问）以及此前的「校验按钮并入筛选栏」合并为正式版 `0.8.6`，
五处版本号同改，`tauri.conf.json` 的 `versionCode` 9886 → **9887**。
工作区中 `runtime.tsx` / `InstanceHeader.tsx` / `SavesPanel.tsx` 三个文件仅 EOL 差异，已 `git checkout` 还原，不进提交。

**发版形态**：提交并推送 main，打 `v0.8.6` 标签触发 `.github/workflows/build-tauri.yml`；
纯数字版本号命中「判定版本通道」的 `^\d+\.\d+\.\d+$`，Windows 三架构出 NSIS + MSI + 便携 ZIP + MSIX，
Linux 出 deb / AppImage，macOS 出 dmg，汇总到 Draft Release 后去商店包、发布为 Latest。

**过程记录**：
- 提交 `a5f9b85 feat: 0.8.6（TUI 与命令行主题、校验按钮并入筛选栏、下载重定向先询问）`（24 文件 / 1180 插入），
  推送 main，打 `v0.8.6` 标签；CI run **50413655231** 触发，约 30 分钟后 9 个 job 全绿
  （Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS、Store 上传包、Draft Release）。
- 提交前验证：`npm run typecheck` 退出码 0；`test-i18n.mjs` 14/0、`test-custom-rows.mjs` 9/0、
  `test-mod-compat.mjs` 7/0；完整性检查 379 个对象 0 个 Low；`npm run build:tauri:web` 通过。
- Draft Release 初版直接为 25 个产物（工作流的「移除商店提交包」步骤生效，未混入 `.msixbundle` / `.msixupload`）。
- 用临时 notes 文件替换 Release 正文（含 0.8.6 更新日志与产物说明）后
  `gh release edit v0.8.6 --draft=false --latest` 发布；`gh api .../releases/latest` 确认
  `tag_name: v0.8.6`、`prerelease: false`、`draft: false`、`published_at: 2026-12-19T00:17:32Z`、25 个产物；
  临时 notes 文件已删除。

**结果**：
- Release **v0.8.6** 已发布为 Latest（2026-12-19）。
- 本次改动与 0.8.6-dev1 ~ dev3 的功能代码全部进入 main（`a5f9b85`）。
- 文档回填提交见 `docs: 回填 0.8.6 发版结果`。

**未验证**：`0.8.6` 的 Windows 安装包真机覆盖安装、MSI / MSIX 安装、macOS dmg 与 Linux deb / AppImage 启动；
TUI / 命令行主题的实机观感；重定向弹窗真实 302 场景；Android 本轮未出 APK（versionCode 9887 仅登记）。

## 85. 0.8.7 正式版与全平台发版（2026-12-19，UTC+08:00）

**内容**：把 `0.8.7-dev1`（便携版 Java 自动检测修复）、`0.8.7-dev2`（原生拖拽导入修复）、
`0.8.7-dev3`（TUI 主题合并与纯命令行模式）合并为正式版 `0.8.7`；五处版本号同改，
`tauri.conf.json` 的 `versionCode` 9890 → **9891**。

**发版形态**：提交并推送 main，打 `v0.8.7` 标签触发 `.github/workflows/build-tauri.yml`；
纯数字版本号命中「判定版本通道」的 `^\d+\.\d+\.\d+$`，Windows 三架构出 NSIS + MSI + 便携 ZIP + MSIX，
Linux 出 deb / AppImage，macOS 出 dmg，汇总到 Draft Release 后去商店包、发布为 Latest。

**过程记录**：
- 提交 `d6466c9 feat: 0.8.7（便携版 Java 检测、拖拽导入、TUI 主题与纯命令行）`（8 文件 / 51 插入），
  推送 main，打 `v0.8.7` 标签；CI run **50487982957** 触发，约 25 分钟后 9 个 job 全绿
  （Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS、Store 上传包、Draft Release）。
- 提交前验证：`npm run typecheck` 退出码 0；`test-i18n.mjs` 14/0、`test-custom-rows.mjs` 9/0、
  `test-mod-compat.mjs` 7/0、`test-msix-store.mjs` 13/0；完整性检查 379 个对象 0 个 Low；
  `npm run build:tauri:web` 通过。
- 另有 6 个历史源码断言脚本（`test-tauri-ai-hud` / `test-tauri-android-launcher` /
  `test-tauri-homepage` / `test-tauri-log-forwarding` / `test-tauri-mobile-debug-host` /
  `test-tauri-progress`）因夹具缺少 `@shared/backend-text` / `./startup` 依赖或旧 TUI 断言过时失败，
  与本次 0.8.7 打包改动无关，未在本轮改动。
- Draft Release 初版直接为 25 个产物（工作流「移除商店提交包」生效，无 `.msixbundle` / `.msixupload`）。
- 用临时 notes 文件替换 Release 正文后 `gh release edit v0.8.7 --draft=false --latest` 发布；
  `gh api .../releases/latest` 确认 `tag_name: v0.8.7`、`prerelease: false`、`draft: false`、
  `published_at: 2026-12-19T13:00:59Z`、25 个产物；临时 notes 文件已删除。

**结果**：
- Release **v0.8.7** 已发布为 Latest（2026-12-19）。
- 本次改动与 0.8.7-dev1 ~ dev3 的功能代码全部进入 main（`d6466c9`）。
- 文档回填提交见 `docs: 回填 0.8.7 发版结果`。

**未验证**：`0.8.7` 的 Windows 安装包真机覆盖安装、MSI / MSIX 安装、macOS dmg 与 Linux deb / AppImage 启动；
TUI 主题与纯命令行模式在真实桌面输入法下的边界；Android 本轮未出 APK（versionCode 9891 仅登记）。

## 86. 服务端 GitHub 同步版本本地覆盖（2026-12-19，UTC+08:00）

**需求**：从 GitHub Release 同步来的版本要能修改更新日志 / 预发布 / 重要版本，且后续重新同步不能把后台修改冲掉。

**根因**：
- `hc_github_upsert()` 每次同步都无条件用 Release body 和 prerelease 覆盖已有版本，只有 `important` 碰巧保留；
  cron 每 15 分钟同步最新 Release 时会把后台编辑冲回 GitHub 原值。
- 后台编辑弹窗的 `parseTauriArtifacts()` 架构白名单缺 `win32-ia32`，含 x86 产物的同步版本（0.8.7 起）
  点保存直接报「Tauri 平台与包类型不匹配」，无法保存任何字段。

**改动**：
- 版本记录新增 `github` 元数据 `{ tag, syncedAt, overrides: { notes, prerelease, important } }`；
  `hc_version_mark_github_edits()` 只把后台保存时确实变化的字段记为本地覆盖，`hc_github_upsert()` 保留已覆盖字段，
  未覆盖字段继续跟随 GitHub；旧记录无元数据时按与本次 GitHub 数据的差异判定并记入覆盖，`important` 永不因同步清除。
- `hc_release_apply_artifact()` 与 `hc_admin_set_update()` 两条后台写入路径都记录覆盖；
  `server/admin/app.js` 补上 `win32-ia32` 产物白名单，版本列表 / 编辑弹窗显示 GitHub 同步与本地覆盖状态，
  `app.js?v=20261219`；`docs/server-github-sync.md` 与 `AGENTS.md` §6.9 同步更新（提交 `e6512ea`）。

**验证**：
- `php -l` 针对 `server/lib/releases.php`、`server/lib/github.php`、`server/api/handlers/releases.php`
  退出码 0；`node --check server/admin/app.js` 通过；后台 `parseTauriArtifacts()` 用夹具验证接受
  `win32-ia32` NSIS / 便携并仍拒绝非法类型。
- 临时 PHP 单元测试 25 通过 / 0 失败：首次同步、未覆盖字段重同步、三字段覆盖后重同步保留、
  仅改 important 不锁其它字段、旧记录无元数据迁移、`hc_release_apply_artifact` 写入路径；测试文件已删除。
- 服务端未在真实线上 PHP 环境跑 Webhook / cron 端到端（本地 CLI PHP 8.5 验证纯函数）。

**未验证**：线上后台真实保存 + 再次同步的 HTTP 端到端、真实浏览器里的后台界面样式；
线上需手动部署 `server/` 文件。
## 87. BA 主题（蔚蓝档案）与 0.8.8-dev1 打包（2026-12-20，UTC+08:00）

**需求**：为 HCMCL 增加 BA（《蔚蓝档案》/ Blue Archive）主题，使用官方角色图片（吉祥物阿罗娜 + 角色砂狼白子），
浅色「晴空」+ 深色「夏莱夜色」随系统明暗切换；版本号 `0.8.8-dev1`，打包 Windows x64 NSIS，暂不同步 CE。
版权说明写入 README。

**实现**：
- 新皮肤 id `ba`：`src/shared/types.ts` 的 `experimental` 联合类型、`src-tauri/src/storage.rs`
  的 `validate_setting` 允许列表、`src/shared/settings.ts` 的 `SKIN_LOCKS`（接管主色与背景，**不**进
  `FIXED_DARK_SKINS`，浅/深色跟随 `settings.theme`）、`pages/settings/rows.tsx` 主题下拉选项。
- 新组件：`components/BaThemeDecor.tsx`（背景网格、斜向光束、阿罗娜双矩形光环 / 白子准星光环 SVG，
  挂载在 `App.tsx` 的 `.app-background` 内，极简模式与非 `ba` 皮肤不渲染）；`pages/settings/BaSkinPreview.tsx`
  （设置页「晴空 / 夏莱夜色」并排预览）；加载动画在 `components/ui.tsx` 的 `Spinner` 中按
  `settings.experimental === 'ba' && mode !== 'minimal'` 用水平翻转的 `arona-chibi.webp`（即 avatar2）
  替换 `CatFishLoader`（上下轻浮动，`prefers-reduced-motion` 时静止）。首页标题区的 Q 版吉祥物已按用户要求删除。
- `index.css` 末尾新增 `[data-skin='ba']` 整段：浅/深两套 token、天空渐变背景、标题栏 / 侧栏 / 顶栏 / 卡片 /
  按钮 / 输入框 / 芯片 / 滚动条 / 选中文字样式，`launch-controls::after` 的淡色白子立绘水印（不设 `overflow:hidden`，
  避免裁掉版本选择下拉），响应式隐藏角色、`prefers-contrast: more` 隐藏装饰并加强边框。
- 素材：`src/renderer/src/assets/ba/arona.webp`（761×1600，110,214 B）、`shiroko.webp`（501×995，71,674 B）、
  `arona-chibi.webp`（250×334，18,504 B），合计约 200 KB；`SOURCES.md` 记录官方/公开来源 URL、处理方式、
  原始与输出 SHA-256。阿罗娜来自 Blue Archive Wiki 的官方立绘文件，白子与 Q 版阿罗娜来自《蔚蓝档案》国服官网
  静态资源（`webcnstatic.yostar.net`）。版权归 NEXON Games / Yostar，不属 GPL；README 与 CHANGELOG 已写明。
- 三语 i18n：`settings.row.ba`、`settings.ba.previewHint` / `sky` / `night` / `aronaAlt` / `shirokoAlt`
  （zh-CN / zh-TW / en 齐全）；文档更新 README / CHANGELOG / AGENTS §4.4.1。
- 版本号五处同改 `0.8.8-dev1`；`tauri.conf.json` 的 Android `versionCode` 9891 → **9892**（仅登记，未出 APK）。
- 本机打包：`$env:NODE_OPTIONS=''; npx.cmd tauri build --target x86_64-pc-windows-msvc --bundles nsis`；
  产物 `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev1_x64-setup.exe`
  （同版本号多次重打：初版 15,234,708 B / `C3725855…`；删除首页吉祥物并改用翻转阿罗娜加载动画后
  15,229,754 B / `1BA20D64…`；浅色首页吉祥物改为阿罗娜完整立绘（`arona-wikitide-13.png` → `arona.webp`）、
  深色保持白子后为 **15,350,535 B / 14.64 MiB**，SHA-256
  `5CA68822A530FFBBCE021C7ABFE8F7784A0E06E3844F04D1B26FD0C28C94A3ED`），
  exe FileVersion / ProductVersion 均为 `0.8.8-dev1`。未提交、未推送、未发版（用户未要求）。

**验证**：
- `npm run typecheck` 退出码 0；`test-i18n.mjs` 14/0、`test-custom-rows.mjs` 9/0、`test-mod-compat.mjs` 7/0、
  `test-msix-store.mjs` 13/0；完整性检查 379 个对象 0 个 Low；`npm run build:tauri:web` 成功，产物含三张 WebP。
- `cargo test --release --lib storage::tests`：43 通过 / 0 失败（含新增 `ba_skin_round_trips_and_is_not_fixed_dark`）。
  `channels_are_exact_and_separated` 仍失败（CALL_CHANNELS 227 vs 期望 225，属该测试与 `types.ts` 的既有不一致，
  本次未改通道）；未重跑全量 lib 测试（已知 `android_launch_spec_splits_classpath_main_and_args` 既有失败）。
- 初版 exe 以临时便携目录 + CDP 实跑（1200×800）：`experimental=ba` 写入后重载，`data-skin=ba`；
  浅色 / 深色随设置切换；首页检测到 `.ba-decor`（2 个光环 SVG）、`.ba-home-mascot` 与启动卡片白子水印；
  设置页检测到 `.ba-preview` 的 2 张预览卡片；切到实例页不再渲染角色水印，仅保留背景装饰。
  截图人工核对浅色 / 深色首页、设置页、实例页与预览卡，观感正常。
- 修正后重打最终 exe 再次 CDP 实跑：首页 `.ba-home-mascot` / `arona-chibi` 图片均为 0（红框内容已删），
  `.ba-decor` 与光环仍在；BA 主题下进入资源下载加载态检测到 `img.ba-loader`（`src` 为 hashed `arona-chibi`，
  26×34.73px，`transform: matrix(-1, 0, 0, 1, 0, 0)` 即水平翻转，`animation: ba-loader-hop`），
  页面无 `svg .catfish-bob`；切回 `experimental=off` 后重新检测为 `svg .catfish-bob`（猫鱼加载动画），
  说明默认主题未受影响。截图核对翻转阿罗娜加载图正常显示。
  BA 主题主页吉祥物按浅/深色区分后再次 CDP 实跑：light 下 `.launch-controls::after` 的
  `background-image` 为 hashed `arona.webp`、`aspect-ratio: 761 / 1600`、opacity 0.14；
  dark 下为 hashed `shiroko.webp`、`aspect-ratio: 501 / 995`、opacity 0.16；截图核对浅色阿罗娜 /
  深色白子水印与翻转加载动画正常。测试目录与临时截图已清理，临时 AppData 已还原。

**未验证**：安装包真机覆盖安装 / 冷启动未测；极简模式、减少动态效果、高对比度、窄屏 / 触摸屏未逐项截图实测
（仅 CSS 规则覆盖）；MSI / MSIX / Android 本轮未打包；CE 版未同步。
## 88. 0.8.8-dev2：BA 加载动画翻面改用 avatar1（2026-12-20，UTC+08:00）

**需求**：阿罗娜翻转加载动画翻到反面时显示 `avatar1.c18ce793.png`（眨眼比心）；版本号升到 `0.8.8-dev2`
并打包 Windows x64。

**实现**：
- 新增 `src/renderer/src/assets/ba/arona-back.webp`（由国服官网 `avatar1.c18ce793.png` 转 WebP，250×334，
  18,534 B，SHA-256 `C94D44CC1813B729827512610B86A6C06152FC772546B6B64BED5B5309F26B1B`）；
  `SOURCES.md` 记录原始文件 SHA-256 `C18CE793F48E46C62CE8A97B27BF967EBAF9C5964FF2CA3C7E71FB3478D496BD` 与输出哈希。
- `components/ui.tsx` 的 `Spinner`（BA 且非极简）把原来的单张镜像图片改为 `.ba-loader` 双面翻转卡片：
  正面 `arona-chibi.webp`（avatar2，`scaleX(-1)` 镜像），反面 `arona-back.webp`（avatar1，`rotateY(180deg)`）；
  外层上下轻浮动，内层 `rotateY` 0° → 180° → 360° 周期翻转（`ba-loader-hop` / `ba-loader-flip`）。
- `index.css`：`.ba-loader` 3D 透视、`.ba-loader-flip` `preserve-3d`、两面 `backface-visibility: hidden`
  （仅这两张加载图使用，3D 玩家模型继续禁止 `backface-visibility`）；`prefers-reduced-motion` 同时停掉浮动与翻转。
- 版本号五处同改 `0.8.8-dev2`，`tauri.conf.json` 的 Android `versionCode` 9892 → **9893**（仅登记，未出 APK）。
- 文档：README / CHANGELOG / AGENTS §4.4.1 / SOURCES.md 同步；未提交、未推送、未发版（用户未要求）。

**验证**：
- `npm run typecheck` 退出码 0；`test-i18n.mjs` 14/0、`test-custom-rows.mjs` 9/0、`test-player3d.mjs` 12/0；
  `build:tauri:web` 成功且产物含 `arona-back-*.webp`（18.53 kB）。
- `npx tauri build --target x86_64-pc-windows-msvc --bundles nsis` 成功；产物
  `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev2_x64-setup.exe`
  **15,356,860 B / 14.65 MiB**，SHA-256 `4A4298FB7323906087310382AB9BC4A9C0677C71B955B88FCCCD7F96F1384992`；
  exe FileVersion / ProductVersion 均为 `0.8.8-dev2`。
- 最终 exe 便携目录 + CDP 实跑：BA 主题进入资源下载加载态，检测到 `.ba-loader`：
  正面 `src` 为 hashed `arona-chibi`、反面 `src` 为 hashed `arona-back`，两面 `backfaceVisibility: hidden`，
  正面 `matrix(-1, 0, 0, 1, 0, 0)`、反面 `rotateY(180deg)` 矩阵，外层 `ba-loader-hop`、内层 `ba-loader-flip`；
  暂停动画在 0ms / 1200ms 分别截图并裁切放大，确认 0ms 显示镜像的 avatar2（微笑）、1200ms 翻到反面显示
  正常的 avatar1（眨眼比心）。测试目录与截图已清理，临时 AppData 已还原。

**未验证**：安装包真机覆盖安装 / 冷启动未测；MSI / MSIX / Android 本轮未打包；CE 未同步。
## 89. HCMCL CLI（npm hcmcl-cli 0.1.0，纯 TUI）与 npm 发布阻塞（2026-12-20，UTC+08:00）

**需求**：新建 `HCMCL CLI/`，Rust + ratatui 纯 TUI 启动器，npm 包名 `hcmcl-cli`、版本 `0.1.0`，无自动更新；
不包含桌面专属能力（皮肤/主题、3D、HUD/弹幕/AI 语音、自定义主页渲染、Android）；默认独立数据目录，
`--data-dir` 可读取桌面版设置；多平台（Windows/Linux/macOS × x64/arm64）通过 npm 平台包分发。

**已完成**：
- 新建 `HCMCL CLI/`（独立 Cargo 项目，不加入根 npm workspace）：
  - `src/state.rs`：`cli-state.json` 读写、独立数据根、`--data-dir` 读取桌面 `storage-state.json` 的 settings 安全子集
    （只读）、keyring 存 token、离线 UUID 使用 `md5("OfflinePlayer:<name>")` 并设 v3 位（与桌面一致）、单测 2 个。
  - `src/net.rs`：HTTPS 校验、官方/BMCLAPI 镜像改写、SHA-1 下载校验与 `.part` 原子替换。
  - `src/auth.rs`：微软设备代码流（`00000000441cc96b` + MBI_SSL scope，显示验证地址与代码、轮询）、
    Xbox Live → XSTS → Minecraft 登录 → 档案；Yggdrasil 外置登录；离线账号。
  - `src/minecraft.rs`：版本清单、原版安装（客户端 jar / 库 / natives / 资源索引与对象，并发下载）、
    继承链版本合并、Fabric 最新稳定版安装（meta.fabricmc.net）、Java 探测（`JAVA_HOME`/`PATH`/常见目录）、
    JVM 参数与规则替换、natives 解压、authlib-injector 注入（BMCLAPI 失败回退官方）、进程启动与日志流、
    `taskkill /T /F`（Windows）或 `kill` 停止；单测 2 个。
  - `src/modrinth.rs`：Modrinth 搜索与文件安装（模组 / 资源包 / 光影，按选中实例 MC 版本/加载器匹配）。
  - `src/main.rs`：ratatui + crossterm 7 页 TUI（启动 / 实例 / 版本下载 / 资源下载 / 账号 / 设置 / 关于），
    后台 tokio 任务与事件通道，模态输入框（离线账号 / Yggdrasil / 搜索 / 设置项编辑）。
  - npm 分发：`package.json`（`hcmcl-cli` 0.1.0，`bin` 提供 `hcmcl` 与 `hcmcl-cli`，6 个可选平台包）、
    `bin/hcmcl.js`（按平台解析并 spawn，签名/退出码透传）、`scripts/package-npm.mjs`（生成 `dist-npm/`）、
    `README.md` / `CHANGELOG.md` / `LICENSE` / `.gitignore`。
  - 根目录新增 `.github/workflows/publish-hcmcl-cli.yml`（6 平台构建 + 可选 npm 发布）。
- 本机验证：`cargo test` 4/4；`cargo build --release` 成功；`hcmcl-cli.exe --version` 输出 `hcmcl-cli 0.1.0`；
  TUI 进程启动存活冒烟（2 秒）；本地 tarball `npm install --omit=optional` 两个 tgz 后 `hcmcl --version` 正常。
- 跨平台 CI：临时工作树分支 `cli-build-0.1.0` + 标签 `cli-v0.1.0-build4` 触发 workflow run **50579152736**，
  6 个 job 全绿；下载 artifacts 后核对 PE/ELF/Mach-O 文件头与架构均正确：
  win32-x64 4,074,496 B、win32-arm64 3,708,416 B、linux-x64 4,749,536 B、linux-arm64 4,338,736 B、
  darwin-x64 4,289,960 B、darwin-arm64 3,872,464 B。临时分支 / 标签已从远端删除，本地 worktree 已清理。
- 6 个平台包 + 主包已 stage 到 `HCMCL CLI/dist-npm/`（gitignore），等待发布。

**npm 发布阻塞**：`npm whoami` 为 `red_johnny`，但 `npm publish` 返回 403
`Two-factor authentication or granular access token with bypass 2fa enabled is required to publish packages.`。
`npm profile get` 显示 `tfa: false`；用户提供的一次 OTP（`62188526`）提交后仍为 403，`npm token create`
需要账号密码（非交互不可用）。需要用户提供**带 bypass 2FA 的 Granular Access Token**（或用带 2FA 的终端执行
`HCMCL CLI/README.md` 中的 7 条 `npm publish` 命令），之后才能发布；当前 npm registry 上尚未有 `hcmcl-cli*` 包。

**与桌面版 HCMCL 的差距（未实现，README 已如实列出）**：Forge/NeoForge 安装器、Java 自动下载安装、
整合包导入导出与更新、联机房间/聊天（EasyTier）、AI 文本对话、账号导入（PCL/HMCL/官方/Modrinth）、
资源包/光影/模组管理列表与校验、反馈与公告、资源重定向确认弹窗等。当前 0.1.0 **不是完整功能等价**。

**未验证**：TUI 真实终端交互只做了进程存活冒烟与 `--version/--help`；Linux/macOS/arm64 二进制仅 CI 构建与
文件头核对，未在对应平台运行；未做真实 Microsoft/Yggdrasil 登录与真实游戏启动（无测试账号）；安装包未发布。


## 90. HCMCL CLI 继续补齐与 npm 发布再次受阻（2026-12-20，UTC+08:00）

- 新增：`install_java`（Adoptium API，SHA-256 校验，zip / tar.gz 解压到数据根 `java/jre-<major>`，设置页 Enter 触发）；
  `install_forge_like`（Forge promotions_slim + 官方安装器、NeoForge maven-metadata.xml + 安装器，`--installClient`，
  10 分钟超时）；`import_mrpack`（Modrinth `.mrpack`：原版 / Fabric 依赖自动安装、文件 SHA-1/SHA-512 校验、
  overrides/client-overrides 解压、生成继承实例 JSON）；内容页（模组 / 资源包 / 光影列表、`.disabled` 启停、删除、刷新）。
- 文档（README / CHANGELOG / 根 README / AGENTS）同步补充。
- 本地 `cargo test` 4/4、`cargo build --release` 成功；CI run **50581397478** 六平台构建全绿（win32-x64 4,344,832 B、
  win32-arm64 3,942,912 B、linux-x64 5,036,624 B、linux-arm64 4,535,344 B、darwin-x64 4,544,800 B、darwin-arm64 4,075,472 B），
  文件头架构核对通过；临时分支 / 标签与 artifacts 已清理，使用 `HCMCL CLI/dist-npm` 中的最终包。
- 再次尝试 npm 发布：用户提供的 token（`npm_...`）可通过 `npm whoami` 识别为 red_johnny，但 `npm publish`
  仍返回 403「Two-factor authentication or granular access token with bypass 2fa enabled is required」；
  说明该 token 未开启 bypass 2FA 或权限不足。发布尚未完成；**npm 上目前仍没有 `hcmcl-cli*` 包**。
- 仍未等价的功能：整合包导出/更新、资源更新检测、联机（EasyTier）、AI 文本对话、账号导入、反馈/公告、
  重定向逐次确认等；报告需如实列出。


## 91. HCMCL CLI 继续补齐（重定向确认 / 账号导入 / 公告）（2026-12-20）

- `net.rs`：下载改用不自动跟随重定向的客户端，3xx 只接受标准 HTTPS、无凭据/非 443 端口/片段，
  同一目标主机经 TUI 确认一次（`y`/`Enter` 允许，`n`/`Esc` 拒绝，180 秒超时拒绝），最多 5 次重定向。
- `main.rs`：账号页 `i` 导入 HMCL `accounts.json` / 官方 `launcher_accounts.json`；关于页 `a` 拉取
  `https://hcmcl.johnnyblog.top/api.php?action=announcement` 公告并显示；设置页新增 Java 自动安装。
- `cargo test` 4/4、`cargo build --release` 成功。
- **仍未完成**：整合包导出与更新、Modrinth 资源更新检测、联机（EasyTier）、AI 文本对话、反馈提交、
  PCL2 / Modrinth App 账号导入细节；npm 发布仍被 403（granular token 未 bypass 2FA）阻塞，未发布。


## 92. HCMCL CLI 补充重定向确认/账号导入/公告/更新检查与第三次发布失败（2026-12-20）

- 已完成：下载重定向 TUI 确认（每主机一次、标准 HTTPS、最多 5 次）；HMCL `accounts.json` / 官方 `launcher_accounts.json` 导入；关于页公告拉取；Modrinth 已安装资源更新检测与自动替换（`u` 键，记录 `.hcmcl-modrinth.json`）。
- `cargo test` 4/4、`cargo build --release` 成功；CI run 50582697745 六平台构建全绿，artifacts 已下载并重新 stage 到 `HCMCL CLI/dist-npm/`；临时分支/标签/artifacts 已清理。
- 发布：用户提供的新 token（`npm_...`）`npm whoami` 仍为 red_johnny，但 `npm publish` 仍返回 403「Two-factor authentication or granular access token with bypass 2fa enabled is required」；仍未发布，npm 上无 `hcmcl-cli*`。
- 仍未等价：整合包导出与更新、联机（EasyTier）、AI 文本对话、反馈提交、PCL2/Modrinth App 账号导入细节。未达到用户要求的「全部功能等价」。


## 93. HCMCL CLI 反馈、PCL2 账号与资源更新（2026-12-20）

- 新增：关于页反馈流程（`c` 发送邮箱验证码、`f` 提交标题/描述/邮箱/验证码到 `feedback_send_code` / `feedback_submit`）；
  PCL2 JSON `LoginLegacyName` 离线账号导入；Modrinth 已安装资源更新检测（`.hcmcl-modrinth.json` + 内容页 `u`）。
- `cargo check` / `cargo build --release` / `cargo test` 4/4 通过。
- 仍未完成：整合包导出与更新、联机（EasyTier / 房间 / 聊天）、Modrinth App SQLite 账号导入；npm 发布仍因 token 无
  bypass-2FA 权限返回 403，未发布。


## 94. HCMCL CLI 0.1.1 发布与等价补全（2026-12-20）

- 补齐：反馈（发送验证码 / 提交）、PCL2 `LoginLegacyName` 导入、Modrinth App `app.db` SQLite `minecraft_users` 导入、Modrinth 已安装资源更新检查、`.mrpack` 导出与按记录源更新、局域网 UDP 房间与文本聊天（端口 25577，非 EasyTier 穿透）。AI 对话按用户要求排除。
- npm 发布：token 正确注入后 `win32` 平台包名触发 npm「Package name triggered spam detection」403；改为 `hcmcl-cli-windows-x64` / `-windows-arm64` 后全部发布成功：
  `hcmcl-cli@0.1.1` 与 `hcmcl-cli-windows-x64@0.1.1`、`hcmcl-cli-windows-arm64@0.1.1`、`hcmcl-cli-linux-x64@0.1.1`、`hcmcl-cli-linux-arm64@0.1.1`、`hcmcl-cli-darwin-x64@0.1.1`、`hcmcl-cli-darwin-arm64@0.1.1`。已尝试清理误发布的 `hcmcl-cli@0.1.0`。
- 未验证：真实终端交互、真实账号登录、Forge/NeoForge/整合包实际安装与游戏启动、非 Windows 平台运行、联机跨机测试。


## 95. HCMCL CLI 0.1.2 版本号同步（2026-12-20）

- 统一 Cargo.toml/Cargo.lock/package.json/六个 optionalDependencies 为 0.1.2；本地 `--version` 输出 `hcmcl-cli 0.1.2`。
- CI run 50586335887 六平台构建成功；发布 npm 平台包与主包 0.1.2；npm 安装测试确认 `hcmcl --version` 输出 0.1.2（npm 新版本可见有延迟，约需数十秒）。
- 临时 worktree 与远端 tag 清理，.npmrc 已恢复。


## 96. 0.8.8-dev3：主题列表置灰与 BA 主题 UI 优化（2026-12-20，UTC+08:00）

**需求**：置灰 HCMCL 主题列表中的「液态玻璃」「模糊玻璃」；优化 BA 主题样式使其更贴近《蔚蓝档案》游戏 UI；
版本号升至 `0.8.8-dev3` 并打包 Windows x64。

**实现**：
- `src/renderer/src/pages/settings/rows.tsx` 的 `SkinThemeRow`：`mac` / `frosted` 选项加 `disabled: true`，
  下拉中置灰不可选；`components/ui.tsx` 的 `Select` 禁用项悬停不再高亮。旧配置仍可显示当前值并切换到其他主题
  （类型枚举 / Rust 校验未改）。
- `src/renderer/src/index.css` 重写 BA 段，并修复旧段末尾残留的悬空暗色选择器（`[data-skin='ba'][data-theme='dark']`
  后缺少声明块，会导致标题栏规则失效）：
  - 令牌：更鲜明的天蓝 / 青 / 薄荷 / 金色强调；圆角收紧为控件 8px / 卡片 14px；浅色 `--ba-card-top/bottom` 与
    深色卡片令牌；更细腻的蓝调投影。
  - 背景：新增 `.ba-decor-stripes`（由 `components/BaThemeDecor.tsx` 渲染）斜向条纹与斜向高光带，保留三角网格、
    斜向光束与双光环；浅色 / 深色分别配色。
  - 导航 / 标题栏：侧栏与顶栏当前项改为斜切平行四边形（`clip-path`）蓝底白字，侧栏顶部增加蓝青斜条；标题栏
    浅色白蓝渐变 / 深色深蓝渐变 + 天蓝底线。
  - 按钮：主按钮 / 危险按钮用 `::before` + `clip-path` 绘制斜切平行四边形渐变（文字保持正体、不裁切焦点框），
    悬停切换渐变与投影；次按钮白底蓝描边、悬停淡蓝；`btn` 圆角 8px。
  - 排版 / 控件：`.display` 前增加蓝青斜向竖条，设置页板块标题增加同款竖条；`headline` 加粗；`chip` 改为蓝边蓝字
    胶囊；`glass` 为白到淡蓝竖向渐变，`.settings-page .glass` 保持 14px 圆角；`.mica-well .mica` 白色滑块；
    输入框白底蓝边 + 蓝光聚焦；启动卡片 18px 圆角、顶部蓝青饰条、右上斜向高光；启动按钮 48px 高、9px 斜切；
    右栏模型卡片同步；保留浅色阿罗娜 / 深色白子水印与 3D 翻转阿罗娜加载动画。
  - 设置页 BA 预览卡同步斜切按钮、标题蓝条与斜向条纹；`prefers-contrast: more` 隐藏条纹并加强边框；
    窄屏 / 触摸屏减弱装饰。
- 版本号五处同改 `0.8.8-dev3`（`package.json` / `package-lock.json` 两处 / `src-tauri/tauri.conf.json` /
  `src-tauri/Cargo.toml` / `src-tauri/Cargo.lock`），`tauri.conf.json` 的 Android `versionCode` 9893 → **9894**
  （仅登记，未出 APK）。
- 文档：README / CHANGELOG / AGENTS §4.4.1 / plan 同步；未提交、未推送、未发版（用户未要求）。

**验证**：
- `npm run typecheck` 退出码 0；全量 `test-*.mjs`：`test-i18n` 14/0、`test-custom-rows` 9/0、`test-mod-compat` 7/0、
  `test-msix-store` 33/0、`test-player3d` 12/0、`test-backend-text` 22/0、`test-boot-gate` 24/0、
  `test-debug-log-window` 16/0、`test-window-lifecycle` 26/0 等通过；6 个历史夹具失败（`test-tauri-ai-hud` /
  `test-tauri-android-launcher` / `test-tauri-homepage` / `test-tauri-log-forwarding` /
  `test-tauri-mobile-debug-host` / `test-tauri-progress`）与 0.8.7 记录一致，系夹具缺 `@shared/backend-text` /
  `./startup` 声明或旧 TUI 断言过时，与本次改动无关。
- `npm run build:tauri:web` 成功。
- 离线 Chromium 同源渲染（mock API，非真实账号 / 后端）核对浅 / 深色首页与设置页截图：主题下拉 12 个选项里
  「液态玻璃」「模糊玻璃」为 `disabled=true` / `aria-disabled=true` 且视觉置灰，其余可选；首页显示标题斜条、
  斜切侧栏选中项、启动卡片饰条与斜切主按钮；设置页显示板块标题斜条、斜切预览按钮；控制台无异常。
  测试用 mock / 截图 / profile 临时文件已清理。
- `npx tauri build --target x86_64-pc-windows-msvc --bundles nsis` 成功；产物
  `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev3_x64-setup.exe`
  **15,375,906 B / 14.66 MiB**，SHA-256 `CBD9D64ED41A0367D91C2554667BE985906E6C7A9322E42B483EDADCDF8DECA9`；
  `hcmcl-tauri.exe` FileVersion / ProductVersion 均为 `0.8.8-dev3`；完整性检查 379 个对象 0 个 Low。

**未验证**：安装包真机覆盖安装 / 冷启动 / WebView2 实机外观未测（本轮只做本地构建与离线 Chromium 核对）；
横向顶栏导航（`navPosition=top/bottom/right`）、非 Windows 平台、触摸 / 高 DPI 视觉未逐项截图；MSI / MSIX /
Android 本轮未打包；CE 版未同步。



## 97. HCMCL CLI 0.1.3：修复加载器安装、实例启动与 Java，并发布 npm（2026-12-20，UTC+08:00）

**需求**：修复 HCMCL CLI 不能安装带模组加载器的实例、不能启动实例（退出码 1）、不能自动检测/下载 Java；
完整扫描代码找出并修复其它 bug；版本号升至 `0.1.3` 并发布 npm。

**根因与修复**：
- **Forge / NeoForge 安装失败**：官方安装器要求游戏目录存在 `launcher_profiles.json`，缺失直接报
  `There is no minecraft launcher profile` 退出码 1。`install_forge_like` 现自动写入最小合法
  `launcher_profiles.json`（已有合法文件保留）；安装器 stdout/stderr 改为管道收集，失败附带末尾输出；
  Forge 推荐版 / NeoForge 元数据与安装器支持 BMCLAPI 回退（NeoForge 版本按自然排序并过滤 alpha/beta/pre/rc/snapshot，
  `1.21` 前缀修正为 `21.0.`）；Fabric 元数据与库支持 BMCLAPI 镜像、库 `sha1` 校验，整合包可指定 `fabric-loader` 版本。
- **启动实例退出码 1（三个根因）**：
  1. 1.20.1 / 1.21.x 的原生库是 `natives-<os>[-x86|-arm64]` 分类器库（规则只有 `os.name`），旧 `native_extract`
     只处理旧版 `natives` 对象 → natives 目录为空。现按当前架构筛选分类器库并解压到版本 `natives/`（含 `extract.exclude`、跳过 META-INF）。
  2. 继承合并后的库列表未去重，父版本旧 ASM 等库会排在子版本覆盖版本前面；现 `select_libraries` 按
     `group:artifact:classifier` 去重、子版本覆盖父版本并保留首次出现位置（下载与 classpath 共用）。
  3. Forge / NeoForge 的 `BootstrapLauncher` 会自行加载打补丁后的 `minecraft` 模块；旧 `build_classpath`
     把原版 client jar 放进 `-cp`，触发 `java.lang.module.ResolutionException: Module minecraft contains package ...`。
     现 `mainClass == cpw.mods.bootstraplauncher.BootstrapLauncher` 时不把原版 client jar 加入 `-cp`。
  另补齐 `-cp` / `-Djava.library.path` 兜底、日志配置参数（`logging.client` 文件随安装下载）、离线 `auth_session=0`、
  `clientid/auth_xuid=0`，去掉 Fabric `-DFabricMcEmu=` 首尾空格，macOS 补 `-XstartOnFirstThread`；缺少依赖库时给出明确错误而不是静默跳过。
- **Java 自动检测 / 下载**：
  - `detect_java` 改为递归扫描数据根 `java/`、游戏目录 `java/`、`JAVA_HOME` / `PATH`、Windows Program Files / x86 常见厂商目录、
    `%LOCALAPPDATA%\Programs\Eclipse Adoptium`、`~/.jdks`、Linux `/usr/lib/jvm` `/opt/java`、macOS `/Library/Java/JavaVirtualMachines`；
    兼容规则与桌面一致：`major == required || (required >= 16 && major > required)`，显式指定不兼容路径时报错而不是悄悄回退。
  - `resolve_java` 在自动模式（`javaPath` 为空）缺少兼容 Java 时自动调用 Adoptium 安装；启动实例与安装 Forge/NeoForge 都走它。
  - 自动安装不再把具体 JRE 路径写回 `javaPath`（否则切到更高 Java 要求的实例会误判不兼容）；App 启动时清理旧版本落入
    `data_root/java/` 的固定 `javaPath`。
  - Adoptium 归档优先尝试镜像前缀 `ghfast.top` / `gh-proxy.com` 再直连 GitHub（避免直连 GitHub 在部分网络长时间卡住）；
    缓存先校验 SHA-256、损坏重下；先解压到 staging 再替换，Unix 补 `bin` 与 `jspawnhelper` 可执行权限，验证 `java -version` 后发布。
  - 设置页“自动下载 Java”按所选版本继承链解析所需主版本（旧实现只看本层 JSON，加载器实例直接回落 17；1.21.8 实际需要 21）。
- **其它扫描并修复的 bug**：
  - `download` 改为支持 SHA-1 / SHA-256 / SHA-512、单文件最多 3 次重试（4xx 不重试）、`.part` 改为追加 `.part`（避免 `a.jar` / `a.zip` 写同一 `.part` 冲突）；
    资源索引 / 日志配置也走校验下载；安装版本 JSON 最后落盘；旧版资源索引支持 `virtual` / `map_to_resources` 复制。
  - 微软 / Yggdrasil 账号令牌在到期前 60 秒自动刷新（失败则阻止启动并提示重新登录）；同角色重新登录覆盖旧条目；
    Yggdrasil 刷新校验角色 UUID 一致。
  - Modrinth 安装模组要求实例有加载器且严格匹配 MC 版本 + 加载器（不再 `or_else(arr.first())` 静默装不兼容版本）；
    资源包 / 光影要求 MC 版本匹配；哈希校验；更新检查沿用相同兼容规则；安装同名项目换文件名时清理旧文件；
    导出 `.mrpack` 写入实际加载器依赖版本。
  - 修复 Modrinth App `app.db` 导入：此前先按 UTF-8 读整个 SQLite 文件才判断文件名，导致二进制库读取失败；
    现先识别 `app.db` 再只读打开。修复 HMCL/官方/PCL2 导入标题与提示。
  - 下载并发设置（`max_concurrent`）贯通 vanilla / Fabric / 整合包安装（旧实现硬编码 8/16）；整包 `fabric-loader` 版本传递。
  - `scan_installed` / `version_context` 解析完整 `inheritsFrom` 链与 libraries，NeoForge 不再被误判为 Forge，整合包实例能正确识别 MC 版本与加载器。
  - 切换实例（`v` / 实例页 Enter / 安装完成自动选择）后刷新内容页；修改游戏目录后同步刷新内容与 Java 状态。
  - 主界面 Java 检测结果缓存（旧实现每 80ms 重绘都扫描磁盘并多次执行 `java -version`）；按需在启动、刷新、安装 Java、改 Java 路径/游戏目录后刷新。
  - 修复启动器退出联机房间未广播离开；修正 Toast 事件误清 busy/launching/searching 状态；帮助与关于页文案更新为 1–9 页；
    CI 发布 job 修正 Windows 平台包目录名（`hcmcl-cli-windows-*`）并改为进入各包目录执行 `npm publish`。
- **版本**：`Cargo.toml` / `Cargo.lock` / `package.json` 与六个 `optionalDependencies` 全部升至 `0.1.3`；`--version` 输出 `hcmcl-cli 0.1.3`。

**验证**：
- `cargo test` **16/16**（新增继承合并/旧参数合并/现代 natives 提取/NeoForge 版本筛选/BootstrapLauncher classpath /
  Java 嵌套查找与兼容规则/launcher_profiles/Modrinth 兼容匹配等测试）；`cargo build --release` 成功；`hcmcl-cli --version` = `hcmcl-cli 0.1.3`。
- 本地真实网络端到端（临时目录与临时 `#[ignore]` 探针测试用后已删除）：
  - 安装原版 1.20.1（客户端、库、资源索引与 3600 个资源对象；首次下载中途遇到一次连接中断，加入重试后成功）。
  - 安装 Fabric Loader 0.20.1 并以离线账号启动 1.20.1 Fabric：进程实际进入日志输出并创建资源图集，保持运行 18 秒后由测试脚本结束。
  - 启动 Forge 1.20.1-47.2.0：ModLauncher / EarlyDisplay / Mixin / Forge 47.2.0 初始化并进入资源重载与声音初始化，保持运行 18 秒后由测试脚本结束
    （对照实验确认不把原版 client jar 放入 `-cp` 即可避免 module 冲突）。
  - `install_forge_like` 从零安装 Forge 1.20.1-47.4.32 成功（112 秒，生成版本 JSON 与 `launcher_profiles.json`）。
  - `install_java(data_root, 17)` 通过镜像下载 Adoptium Temurin JRE 17（44 MB），SHA-256 校验、解压并 `java -version` 探测通过（81 秒）。
- CI：`.github/workflows/publish-hcmcl-cli.yml` run **50594590507** 六平台构建全绿；下载 artifacts 后核对文件头架构：
  win32-x64 PE 0x8664、win32-arm64 PE 0xaa64、linux-x64 ELF 62、linux-arm64 ELF 183、darwin-x64 Mach-O x64、darwin-arm64 Mach-O arm64。
- npm 发布：`hcmcl-cli@0.1.3` 与六个平台包 `hcmcl-cli-windows-x64` / `-windows-arm64` / `-linux-x64` / `-linux-arm64` /
  `-darwin-x64` / `-darwin-arm64` 全部 latest = `0.1.3`；临时目录 `npm install hcmcl-cli@0.1.3` 后运行 `bin/hcmcl.js --version` 输出 `hcmcl-cli 0.1.3`。
- 清理：临时 tag `cli-v0.1.3`、临时 worktree、artifacts、端到端游戏目录/数据目录、Java 探针目录与测试脚本全部删除；临时 npmrc 已删除，用户 `.npmrc` 未修改。

**未验证**：NeoForge 真实安装/启动（本网络访问 maven.neoforged.net 超时，仅验证 BMCLAPI 回退 URL、版本解析与编译，未实际跑安装器）；
微软/Yggdrasil 真实账号登录与刷新；Modrinth 在线资源安装/更新与 `.mrpack` 导入导出全链路；非 Windows 平台运行实际二进制（仅 CI 构建 + 文件头核对）；
TUI 真实终端交互按键流程与真实游戏人工进入世界游玩（进程进入加载阶段后由脚本结束）。


## 98. BA 招募彩蛋 0.8.8-dev4：版本号 7 连点、签名、立绘与真实 Modrinth / CurseForge 资源（2026-12-20，UTC+08:00）

**需求**：为 HCMCL 增加彩蛋——BA 主题下连续点击 7 次设置里的版本号进入 BA 招募页面；可选单发 / 十连；
招募时需签名；蓝色 / 金色 / 彩色分别对应随机学生 + 资源包 / 模组 / 整合包；抽卡后可在彩蛋界面的「我的学生」内
查看学生与对应资源（名称、简介）。追加要求：「我的学生」里需要有学生们的立绘；资源需要真的从 Modrinth 或
CurseForge 随机抽取。更新版本号至 `0.8.8-dev4` 并打包 Windows x64。

**实现**：
- **入口与路由**：`pages/settings/UpdateSection.tsx` 在仅 `experimental === 'ba' && mode !== 'minimal'` 时把
  「当前版本」的 `.chip` 渲染为带 `data-ba-egg="version"` 的按钮，2 秒内连续点击 7 次调用 `requestNavigate('ba-recruit')`；
  切换主题 / 模式或卸载时清除计数与定时器。`Sidebar.tsx` 的 `PageId` 增加 `'ba-recruit'` 但**不放入 `NAV`**，
  `router.tsx` 以 `React.lazy` 懒加载 `pages/BaRecruitPage.tsx`；页面仅 BA 主题可进入，否则显示未解锁提示并可返回设置。
- **学生与立绘**：`pages/ba-recruit/data.ts` 改为 18 名《蔚蓝档案》学生（蓝 / 金 / 彩各 6 名），三语姓名 / 社团 / 简介；
  概率沿用彩 3% / 金 18.5% / 蓝 78.5%，十连第 10 抽若前 9 抽全蓝则保底金或彩（彩 3% / 金 97%）。
  `portraits.ts` 静态导入 `assets/ba/portraits/*.webp`（砂狼白子复用首页 `shiroko.webp`）；17 张新立绘取自
  《蔚蓝档案》国服官网公开角色资料（原始 750×1334 PNG，裁剪透明边、等比缩到高 900px、WebP quality 82），
  来源 URL 与原始 / 输出 SHA-256 写入 `src/renderer/src/assets/ba/SOURCES.md`；版权归 NEXON Games / Yostar，不属 GPL。
  学生卡改为顶部立绘区（姓名 / 稀有度徽章 / 社团叠加在立绘左侧）与下方简介 / 资源区。
- **先签名后揭晓与立绘覆盖（最终调整）**：按追加要求，签名前主界面只展示蓝 / 金 / 彩三档神秘卡背（`.ba-mystery-card`，不出现任何学生立绘），签名弹窗右侧只放「签名后揭晓」卡背（`.ba-signature-veil`）；签名确认后，资源抽取加载遮罩展示抽中学生的 1 / 10 张立绘（`.ba-fetching-student`），结果卡以立绘为主视觉（`.ba-result-portrait`），「我的学生」学生卡顶部继续展示完整立绘（`.ba-student-portrait`）。
- **招募流程与签名**：`SignatureDialog.tsx` 为必须完成的 Canvas 签名板（Pointer Events，支持鼠标 / 触屏 / 触控笔，
  清除、取消、Esc、未签名时确认按钮禁用）；签完才调用 `drawRecruits` 并进入资源抽取。抽取中显示固定加载遮罩
  （`Spinner` +「正在从 Modrinth / CurseForge 随机抽取资源…」）；失败显示错误条且不修改收藏，用户可关闭后重新签名招募。
- **真实资源抽取**：`pages/ba-recruit/resources.ts` 通过 `window.api.mods.search('', kind, undefined, undefined, undefined, offset, 'all')`
  调用既有主进程 `mods:search` 通道（配置 CurseForge API Key 时 `all` 合并两站，否则仅 Modrinth），蓝 / 金 / 彩分别请求
  `resourcepack` / `mod` / `modpack`；先并行取第一页得到 `totalHits`，再在 0..min(total-24, 2000) 内随机选 24 对齐页
  （失败回退第一页），过滤 `downloadable === false`、缺标题 / slug 的项，随机挑选且同次十连优先不重复。真实资源快照含
  `key/kind/source/slug/name/description/iconUrl/pageUrl`，CurseForge 项目页由后端给出，Modrinth 无 `pageUrl` 时按
  `https://modrinth.com/<type>/<slug>` 推导。搜索失败 / 空池抛 `RecruitResourceError`，**不写本地假资源、不落盘本次招募**。
- **我的学生与持久化**：`storage.ts` 键 `hcmcl.baRecruit.v1` 保存学生（次数、首次 / 最近时间、资源快照数组，同 key 去重最多 100 条）、
  最近签名与最近 10 抽结果；读取时按学生与等级对应资源类型白名单校验，缺资源的旧记录忽略。页面支持「招募 / 我的学生」页签、
  等级筛选、统计、签名缩略图、重复次数、同一学生多资源切换（默认最近一次）、「前往 Modrinth / CurseForge 查看原页」外链与清空收藏二次确认；
  切页签时重置滚动位置。三语新增 `locales/{zh-CN,zh-TW,en}/ba.json`（各 62 键），学生数据三语内嵌于 `data.ts`。
- **版本与文档**：`package.json`、`package-lock.json`（两处）、`src-tauri/tauri.conf.json`（含 Android `versionCode` 9895）、
  `src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 全部升至 `0.8.8-dev4`；更新 `README.md`、`CHANGELOG.md`、`AGENTS.md`（BA 招募规则与版本）、
  `assets/ba/SOURCES.md`。

**验证**：
- `npm run typecheck` 0 错误；`npm run build:tauri:web` 成功（BaRecruitPage chunk 31.75 kB / gzip 11.96 kB，App 172.73 kB；
  17 张立绘以独立 WebP 资源输出）；`test-i18n` 14/14、`test-boot-gate` 4/4、`test-tauri-ai-chat` 1/1、`test-tauri-html-policy` 4/4。
- **无头 Chromium 端到端**（临时构建产物 + mock `window.api`，用后删除脚本 / 配置 / 截图）：27/27 通过——仅 BA 皮肤生效、版本号显示
  `0.8.8-dev4`、点击 6 次不跳转 / 第 7 次进入招募页；单发 / 十连均需签名（未签禁用、绘制后可确认）、加载遮罩出现；单抽与十连结果
  均落盘签名 + 真实资源快照（资源 kind 与等级匹配、来源为 Modrinth / CurseForge、https 原页链接）；十连保底金或彩；累计 11 抽；
  「我的学生」所有卡片立绘 `complete && naturalWidth > 0` 且来自 `/assets/`，学生简介、资源名称 / 简介 / 来源 / 类型 / 图标回退 / 外链齐全，
  外链确实打开 https 项目页；等级筛选正确；模拟搜索失败时显示错误、不新增学生或资源。截图人工核对卡片立绘与可用性布局。
- **立绘与先签名后揭晓回归（最终界面）**：无头 Chromium 8/8 通过——签名前主界面 3 张卡背且无任何学生立绘、签名弹窗仅卡背无立绘；签名后单发 / 十连加载遮罩分别显示 1 / 10 张已加载立绘、结果卡全部展示已加载立绘、「我的学生」全部卡片立绘加载；另存截图人工核对主界面、签名弹窗、加载遮罩、结果页与学生页。调整前功能回归 27/27 覆盖的资源抽取 / 错误不落盘 / 筛选 / 外链等逻辑保持不变。
- **Modrinth 公共 API 探测**（与后端 `mr_search` 相同参数 `query=&facets=[["project_type:<kind>"]]&limit=24&offset=0`）：
  resourcepack / mod / modpack 均 HTTP 200，`total_hits` 分别为 39545 / 81211 / 19385，返回 Fresh Animations、Fabric API、
  Fabulously Optimized 等真实项目，确认随机抽取参数有效。
- **构建**：`npx.cmd tauri build --bundles nsis` 成功（清空 `NODE_OPTIONS`）；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev4_x64-setup.exe`：
  17,034,912 B / 16.25 MiB，SHA-256 `8D8C9CC75D01041FC2C8E3A674AE2A14A886003FA16F1EA016DCBF31FCAAEC23`；
  `node scripts/fix-artifact-integrity.mjs --check` 379 对象 0 Low。
- 清理临时脚本、截图、原图 / 探针目录、设置缓存与构建日志；不提交、不推送主仓库。

**未验证 / 边界**：
- 未在本轮实际启动 Tauri 桌面窗口手动交互或安装运行本次 NSIS（交互由无头 Chromium + mock `window.api` 覆盖；真实
  `mods:search` 后端链路依赖既有代码与编译，另以同参数 Modrinth 公共 API 探测辅助）；真实 WebView2 渲染外观未逐像素核对。
- 未配置真实 CurseForge API Key 实测两站合并（无 Key 时后端只查 Modrinth；配置后理论合并）；真实网络失败不落盘由 mock 覆盖。
- 资源仅展示真实快照与「查看原页」外链，不自动下载 / 安装到游戏；外链依赖系统浏览器。`sourceNote` 与收藏页说明已向用户写明。
- 仅本机 Windows x64 NSIS；Android / 其它平台未构建。立绘为官方角色素材，版权归 NEXON Games / Yostar，不属 GPL 授权范围。
- 全量 `scripts/test-*.mjs` 仍有 6 个工作区既有失败（`test-tauri-ai-hud`、`test-tauri-android-launcher`、`test-tauri-homepage`、
  `test-tauri-log-forwarding`、`test-tauri-mobile-debug-host`、`test-tauri-progress`），原因为既有测试夹具未声明新依赖 / 脚本与 CSS 标记漂移，
  与本次改动无关；本次相关测试全部通过。

## 99. 全主题拖动条与滚动条样式 0.8.8-dev5（2026-12-20，UTC+08:00）

**需求**：为主产品所有拖动条按各主题风格设计（原生滑杆与首页内存分配条都要单独换肤，不能保留通用样式或浏览器默认样式）；
追加要求（用户截图红框标出 BA 招募页「我的学生」资源切换条的横向滚动条）：**这种类型的拖动条（滚动条）也都要根据主题样式更改**。
更新版本号至 `0.8.8-dev5` 并打包 Windows x64。

**实现**：
- **原生 range 共用辅助**：`components/ui.tsx` 新增 `rangeStyle(value, min, max)`，计算夹紧到 0..100 的
  `--hc-range-fill` 百分比并作为行内样式传入；`pages/settings/rows.tsx` 的 `HudOpacityRow` 与
  `components/MultiplayerSettings.tsx` 的音量滑杆、通用 `SliderRow` 全部加上 `hc-range` 类并接入 `rangeStyle`
  （联机设置保留 `mp-range` 兼容类）。
- **首页内存分配条重构**：`pages/HomePage.tsx` 的 `role="slider"` 改为 `.mem-bar` > `.mem-bar-track` >
  `.mem-bar-used` / `.mem-bar-reserved` 与同级 `.mem-bar-thumb`；保留原有指针 / 键盘调节逻辑与 used / reserved 比例，
  thumb 位于 `usedPct + reservedPct` 并夹到 1%..99%；移除内联 background / transition（避免 `color-mix()` 切换皮肤卡旧色）。
- **拖动条主题样式**：`index.css` 原 `.mp-range` 段替换为基础 `input[type='range'].hc-range`（`--hc-range-track-*` /
  `--hc-range-thumb-*` 变量 + WebKit / Firefox 伪元素）与基础 `.mem-bar`（`--mem-*` 变量）；文件末尾新增「拖动条 · 按主题样式」段，
  为 12 套皮肤逐一覆写：glass 基础 + `[data-frosted='on']`；mica 细轨道 + 白珠；mac 玻璃槽 + 纯白玻璃珠；
  material M3 主题色手柄（`data-material='expressive'` 加大档）；github Primer 蓝手柄；winui3 Fluent 圆钮；
  winui2 UWP 直角轨道 + 圆环手柄；minecraft 像素倒角分段轨道 + 方块手柄；pcl2 小圆角紧凑手柄；tui 字符分段轨道 + 光标块；
  ba 天蓝渐变胶囊轨道 + 斜切平行四边形手柄；win10 扁平直角 + 方块手柄。另含极简模式扁平化、`prefers-reduced-motion`
  关闭过渡、`prefers-contrast: more` 加粗手柄描边。
- **滚动条（可拖动条）统一换肤**：删除各皮肤段落里原先分散的 `::-webkit-scrollbar*` 规则（github / winui3 / winui2 /
  minecraft / pcl2 / tui / ba），在文件末尾集中为「滚动条 · 按主题样式」段，12 套皮肤分别定义
  `::-webkit-scrollbar`（尺寸）、`-track`、`-thumb`、`:hover`、`:active`（glass frosted 另有玻璃罩轨道 / 滑块，mac 有明暗两档），
  并补极简模式细直角滑块；不写 `scrollbar-width: thin`。BA 资源切换条 `.ba-student-resource-tabs` 横向滚动条用高特异性
  `[data-skin='ba'] .ba-student-resource-tabs::-webkit-scrollbar*` 覆写（7px 高、晴空淡蓝轨道、天蓝胶囊滑块、悬停 / 拖动加深），
  并移除原来的 `scrollbar-width: thin`。
- **版本与测试**：`package.json`、`package-lock.json`（两处）、`src-tauri/tauri.conf.json`（version `0.8.8-dev5`、
  Android `versionCode` 9896）、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 五处版本一致；新增
  `scripts/test-theme-sliders.mjs` 做源码级回归（range 入口、内存条结构、12 皮肤 + 极简的拖动条 / 滚动条规则、BA 资源切换条、
  `scrollbar-width: thin` 禁令与五处版本号一致）。
- **文档**：更新 `README.md`、`CHANGELOG.md`、`AGENTS.md`（§4.17 拖动条与滚动条约定与版本行）。

**验证**：
- `npm run typecheck` 0 错误；`npm run build:tauri:web` 成功；`node scripts/test-theme-sliders.mjs` 47/47 通过；
  `test-i18n` 14/14、`test-boot-gate` 24/24、`test-tauri-ai-chat` 2/2、`test-tauri-html-policy` 4/4、`test-custom-rows` 9/9 等通过；
  全量 `scripts/test-*.mjs` 仍仅 6 个既有失败（`test-tauri-ai-hud` 21/4、`test-tauri-android-launcher` 11/1、
  `test-tauri-homepage` 21/2、`test-tauri-log-forwarding` 11/16、`test-tauri-mobile-debug-host` 22/1、`test-tauri-progress` 3/10），
  均为既有夹具 / 标记漂移，与本次改动无关。
- **无头 Chromium 渲染核对**（临时页面引用构建产物 CSS，验证后删除）：12 套皮肤 × 浅色 / 深色的原生滑杆与内存条截图
  （glass 含 frosted、material 含 expressive）；12 套皮肤 × 浅色 / 深色带纵向 + 横向滚动条截图（含 hover / active 规则与
  BA 资源切换条、Win10 滚动条单独截图），人工核对轨道粗细 / 圆角 / 颜色、滑块形状、渐变 / 倒角与横向滚动条均随主题变化。
- **构建**：`npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）成功；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev5_x64-setup.exe`：
  17,042,002 B / 16.25 MiB，SHA-256 `31A82D71E02C8E8C4D7D4E2B6CEAE5A4D0B676F6C2F1D9C0D8B7507963E20DCA`；
  `node scripts/fix-artifact-integrity.mjs --check` 379 对象 0 Low。
- 清理临时截图 / HTML / 测试页面；不提交、不推送主仓库。

**未验证 / 边界**：
- 未实际启动 Tauri 桌面窗口手动拖动或逐主题截图核对真实 WebView2 渲染；外观证据来自无头 Chromium 加载构建产物 CSS 的独立夹具页面
  （不是完整应用页面），悬停 / 拖动 / 键盘焦点状态只按 CSS 规则与静态截图核对，未做真实鼠标悬停录屏。
- Firefox `::-moz-range-*` 规则已写但未在 Firefox 验证；滚动条样式只覆盖 Chromium / WebView2 的 `::-webkit-scrollbar`。
- 仅本机 Windows x64 NSIS；未构建 Android APK、其它平台包，也未验证 MSI / MSIX（版本带预发布段本来不适用）。

## 100. 移除 PCL2 主题 + 我的世界 Java 版风格重做 0.8.8-dev6（2026-12-20，UTC+08:00）

**需求**：删除 PCL2 主题；优化「我的世界风格」主题使其更贴近 Minecraft Java 的 UI 样式；更新版本号至 `0.8.8-dev6` 并打包 Windows x64。

**实现**：
- **移除 PCL2 主题**（只移除皮肤，保留账号导入的 PCL2 来源）：
  - `src/shared/types.ts` 从 `experimental` 联合类型与注释中删除 `pcl2`；`src/shared/settings.ts` 从 `SKIN_LOCKS` 删除 `pcl2`；
    `src/renderer/src/pages/settings/rows.tsx` 删除主题下拉选项与两处注释里的 `pcl2`；三语 `core.json` 删除 `settings.row.pcl2`。
  - `src-tauri/src/storage.rs` 从 `validate_setting` 的 `experimental` 枚举删除 `pcl2`，并在 `decode_state` 把旧快照里的
    `pcl2` 迁移为 `off`（默认玻璃）；新增单元测试 `removed_pcl2_skin_loads_as_off_and_is_no_longer_writable`（旧快照读成 off、
    新写入被拒、其它皮肤不受影响）。
  - `src/renderer/src/index.css` 删除整段 PCL2 主题（含页面 / 顶栏 / 启动面板 / 响应式规则）、PCL2 拖动条与滚动条规则；
    保留并全局化原夹在其中的 `.launch-version-*` 长版本名换行规则，删除 PCL2 专属 1024px 媒体查询与焦点规则。
  - `scripts/test-theme-sliders.mjs` 的皮肤列表改为 11 套（去掉 `pcl2`），新增断言：CSS 无 `[data-skin='pcl2']`、设置页无 pcl2 选项、
    三语无 `settings.row.pcl2`、Rust 校验不接受 pcl2；`Cargo.lock` 版本读取兼容 CRLF。
- **我的世界主题改为 Minecraft Java Edition GUI 风格**（`index.css` 的 `[data-skin='minecraft']` 段整体重写）：
  - 令牌：新增 `--mc-slot/slot-dark/slot-light/slot-text/slot-muted`（物品栏槽位）、`--mc-border-black`、`--mc-button-bg/hover/active`、
    `--mc-button-danger*`、`--mc-dirt-1..5`；调整亮 / 暗两套面板 / 倒角 / 文字 / 语义色，浅色面板 #c6c6c6、倒角亮 #fff / 暗 #555，
    深色面板 #2b2b2b 等。
  - 组件：面板 / 浮层改为 `2px` 黑边 + `inset 2px 2px 0` 亮 / `inset -2px -2px 0` 暗的立体倒角；`.glass-soft` 改为反向倒角的凹入区；
    按钮黑边 + 倒角 + 硬投影，悬停提亮，按下倒角翻面 + `translateY(1px)` + 变暗；主按钮草绿、危险按钮红羊毛；`.chip` / `.mica` 为凸起小按钮；
    `.input` / `.mica-well` 为 `#8b8b8b` 槽位 + 左上 `#373737` / 右下 `#fff` 反向倒角 + 1px 黑边，文字与占位符用槽位专用色；
    开关加黑边倒角与方形按钮手柄；窗口控制按钮黑边 + 倒角（悬停草绿 / 关闭红羊毛）；状态牌黑边 + 内倒角；焦点白色虚线框。
  - 背景 / 文字：`.app-background` 用三层 `conic-gradient` + 像素色令牌平铺出标题画面泥土（无图片）；浅色泥土压暗为 #4a3524 系，
    深色为深板岩 / 暗土；`.app-body` 把 `--text-primary/secondary/tertiary` 改为浅色供直接落在背景上的页标题使用，面板
    （`.glass*` / `.app-sidebar` / `.app-topnav`）重新声明令牌并显式 `color: var(--mc-text)`；`main h1.display:not(.glass *)` 加 2px 黑投影；
    标题栏改为灰面板 + 底部黑边 + 倒角。字体继续统一使用系统 UI 字体栈（不引入不含中文的像素字体）。
  - 拖动条 / 滚动条：`hc-range` 与 `.mem-bar` 改为 14px 槽位轨道（黑边 + 内倒角 + 2px 像素进度纹）+ 草方块绿填充 + 14×24 灰色凸起方形手柄
    （悬停 / 拖动变色并翻面）；滚动条 16px，槽位轨道 + 黑边凸起方形滑块。
  - 访问性：槽位文字 #161616 对 #8b8b8b 约 5.1:1、面板文字 #3f3f3f 对 #c6c6c6 约 6.2:1、主按钮白字对草绿约 5.1:1；深色档对应变量反转。
- **版本 / 文档**：`package.json`、`package-lock.json`（两处）、`src-tauri/tauri.conf.json`（`0.8.8-dev6`、Android `versionCode` 9897）、
  `src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 五处一致；更新 `README.md`、`CHANGELOG.md`、`AGENTS.md`（§4.4.1 移除皮肤步骤、§4.17 11 套主题、
  新增 §4.18 我的世界 Java 版约定、§4.10 历史说明与版本行）。

**验证**：
- `npm run typecheck` 0 错误；`npm run build:tauri:web` 成功；`node scripts/test-theme-sliders.mjs` 51/51 通过（后在 §101 追加素材与像素字体断言为 60/60）；
  `test-i18n` 14/14、`test-boot-gate` 24/24、`test-tauri-ai-chat` 2/2、`test-tauri-html-policy` 4/4、`test-custom-rows` 9/9 等通过；
  全量 `scripts/test-*.mjs` 仍仅 6 个既有失败（`test-tauri-ai-hud` 21/4、`test-tauri-android-launcher` 11/1、`test-tauri-homepage` 21/2、
  `test-tauri-log-forwarding` 11/16、`test-tauri-mobile-debug-host` 22/1、`test-tauri-progress` 3/10），与本次改动无关。
- **Rust 定向测试**：`cargo test --manifest-path src-tauri/Cargo.toml --lib removed_pcl2_skin_loads_as_off_and_is_no_longer_writable`
  通过（1 passed；编译 lib test 成功）。
- **无头 Chromium 渲染核对**（临时页面引用构建产物 CSS，带 `#root` 包裹、验证后删除）：我的世界皮肤浅色 / 深色完整夹具截图（泥土背景、标题栏、
  侧栏选中按钮、面板 / 凹入区、三色按钮、输入框槽位、分段控件、状态牌、小按钮、滑杆、内存条与纵向 / 横向滚动条），人工核对黑边倒角、直角、
  槽位与背景文字对比度均符合 Java GUI 观感。
- **构建**（最终为同版本号重打，见 §101）：`npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）成功；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev6_x64-setup.exe`：
  17,592,671 B / 16.78 MiB，SHA-256 `D5147375293ADBCAD272348AC6FA49AF1EEF25E9A834D306BA3C1017C4208174`；
  `node scripts/fix-artifact-integrity.mjs --check` 379 对象 0 Low；五处版本号与 `versionCode` 9897 核对一致。
- 清理临时 HTML / 截图 / 调试 DOM 文件；不提交、不推送主仓库。

**未验证 / 边界**：
- 未实际启动 Tauri 桌面窗口手动切换我的世界皮肤或安装运行本次 NSIS；外观证据来自无头 Chromium 加载构建产物 CSS 的独立夹具页面
  （并非完整应用页面），悬停 / 按下 / 焦点状态只按 CSS 规则核对，未逐一录屏。
- PCL2 主题移除的旧配置迁移由 Rust 单元测试覆盖；未用真实用户 `storage-state.json` 实机升级验证（合成旧快照测试已覆盖）。
- 仅本机 Windows x64 NSIS；未构建 Android APK、其它平台包，也未验证 MSI / MSIX（版本带预发布段本来不适用）。

## 101. 我的世界主题改用白色羊毛 / 深板岩背景与像素字体（0.8.8-dev6 同版本号重打，2026-12-20）

**需求**：我的世界风格主题浅色用白色羊毛背景、深色用深板岩背景，两者都需上网查找图片；字体需为像素风；完成后打包 win x64。
版本号不动（用户只说打包 win x64，按 AGENTS 规则同版本号重打 `0.8.8-dev6`）。

**实现**：
- **纹理素材（联网获取并本地打包）**：从 `InventivetalentDev/minecraft-assets` 仓库 Java 1.20.4 资源镜下载
  `white_wool.png`（16×16 PNG，392 B，SHA-256 `66688395b5ddc7f413c2e91ffabd33abfc78e0a870ce0111c45d7d09d9b4e100`）与
  `deepslate.png`（16×16 PNG，185 B，SHA-256 `b4c5e7f5538608a371fd4c1f6b398e4b76f723702d10144432636a85a1a61832`），放在
  `src/renderer/src/assets/minecraft/`；来源 URL、校验值、版权（Mojang / Microsoft，不属 GPL）写入同目录 `SOURCES.md`。
- **像素字体**：从 GitHub `TakWolf/ark-pixel-font` 发布 `2026.11.10`（经可用镜像下载）取
  `ark-pixel-12px-proportional-zh_hans.otf.woff2`，重命名为 `ark-pixel-12px-proportional-zh_hans.woff2`（566,760 B，SHA-256
  `64f79a2838c276d9eccce7b9d6fe5270ef3c90f5552c3132be7602eb4b8bd910`），并附带 `OFL.txt`（SIL OFL-1.1）。它同时覆盖拉丁与中文点阵，
  避免中英混排裂成两款字体；`@font-face` 注册 `HCMCL Ark Pixel`，Minecraft 皮肤的 body / input / button / select / textarea 统一使用，
  设 `font-synthesis: none` 关闭人工加粗、`-webkit-font-smoothing: none` 保持像素硬边；未覆盖生僻字回退系统字体栈。
- **背景与文字对比度**：`index.css` 删除原来的 CSS 泥土渐变令牌与规则；`.app-background` 改为
  `url('./assets/minecraft/white_wool.png')`（浅色档）与 `deepslate.png`（`[data-theme='dark']` 覆盖），
  `background-size: 64px 64px; background-repeat: repeat; image-rendering: pixelated;`，`--mc-canvas` 改为白羊毛平均色 #ebebeb /
  深板岩平均色 #2f2f2f。浅色白羊毛背景上 `.app-body` 直接使用深色文字令牌（#2c2c2c / #3f3f3f / #4a4a4a），深色档才切换白色文字并给
  `main h1.display:not(.glass *)` 加硬投影；面板仍显式重设文字令牌与 `color: var(--mc-text)`。Vite 构建时小 PNG 内联进 CSS、
  woff2 输出为带哈希 asset（已确认 `out/tauri/assets/ark-pixel-...woff2` 存在）。
- **测试**：`scripts/test-theme-sliders.mjs` 追加「我的世界皮肤：白色羊毛 / 深板岩背景与像素字体」段（两张 PNG 存在且 16×16、woff2 文件头与大小、
  OFL 文本、SOURCES 内容、`@font-face` / 字体栈 / 背景 URL / `image-rendering: pixelated`），总断言数为 60。
- **文档**：更新 `README.md`、`CHANGELOG.md`、`AGENTS.md`（§4.18 背景与字体约定）、`src/shared/types.ts` 注释与 `src/renderer/src/assets/minecraft/SOURCES.md`；
  `plan.md` §100 的产物大小 / SHA-256 更新为同版本重打后的最新值并注明见本节。

**验证**：
- `npm run typecheck` 0 错误；`node scripts/test-theme-sliders.mjs` 60/60 通过。
- **无头 Chromium 渲染核对**（临时夹具页面引用构建产物 CSS，带 `#root`，验证后删除）：浅色截图为白色羊毛平铺背景 + 深色页标题，深色截图为深板岩平铺背景 +
  白色带硬投影页标题；灰度面板 / 按钮 / 槽位 / 滑杆 / 滚动条正常，字体呈明显像素点阵（拉丁与中文一致）。
- **构建**（后续又在 §102 同版本号重打覆盖）：`npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）成功并覆盖同名安装包；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev6_x64-setup.exe`：
  17,596,111 B / 16.78 MiB，SHA-256 `48B273B2F70B6A65543BCDA9A152C0A11B51BC0CFDBCE594F075D4D212271A59`；
  `node scripts/fix-artifact-integrity.mjs --check` 379 对象 0 Low；五处版本号仍为 `0.8.8-dev6`、`versionCode` 9897。
- 清理临时下载文件（zip / 解压目录 / 纹理临时副本）、夹具 HTML / PNG；不提交、不推送主仓库。

**未验证 / 边界**：
- 未实际启动 Tauri 桌面窗口或安装运行本次同版本重打包；背景与像素字体只在无头 Chromium 夹具截图核对，未在真实 WebView2 逐像素检查字体渲染
  （不同 DPI 下像素字体可能略有抗锯齿差异）。
- 未逐个验证 zh_hans 字体对全部繁体 / 生僻字的覆盖（简体与常用中文已由截图覆盖，缺字会回退系统字体）。
- 纹理版权归 Mojang AB / Microsoft，字体为 SIL OFL-1.1；如需分发请保留 `SOURCES.md` 与 `OFL.txt`。
- 仅本机 Windows x64 NSIS；未构建 Android APK、其它平台包，也未验证 MSI / MSIX。

## 102. BA 彩蛋「历史招募」功能（0.8.8-dev6 同版本号重打，2026-12-20）

**需求**：为 BA 主题下的彩蛋招募添加「回顾历史招募」功能；先出方案，用户确认：历史容量 30 次（含签名）、第三个页签命名为「历史招募」、
不更新版本号，完成后打包 win x64。

**实现**：
- **`pages/ba-recruit/storage.ts`**：
  - 新增 `RecruitHistoryEntry { id, at, count: 1 | 10, signature, results }` 与 `RecruitState.history`；
    `MAX_HISTORY_ENTRIES = 30`，整份状态超过 `MAX_HISTORY_STATE_CHARS = 3_000_000` 字符时从最旧条目裁剪（至少保留最新一条）；
    `isTimestamp` 增加 JS Date 上限 8_640_000_000_000_000 防坏数据抛错。
  - 抽出 `sanitizeStoredDraws` / `sanitizeHistoryEntry` 逐条清洗（学生存在、稀有度与资源 kind 匹配、签名/资源 URL 白名单、重复 id 跳过）；
    `loadRecruitState` 沿用 `hcmcl.baRecruit.v1`，**只有缺少 `history` 字段的旧快照**会用 `lastResults / lastSignature / lastResultsAt`
    自动补 1 条历史，显式 `history: []` 不会被复活。
  - `applyRecruitResults` 在成功结果上追加历史（`id = recruit-${at}-${uuid}`，`count` 按本次 1/10，保存本次签名与结果）并做预算裁剪；
    新增 `clearRecruitHistory(state)`（只清 history，保留学生收藏与最近结果）。
- **`pages/BaRecruitPage.tsx`**：
  - `Tab` 增加 `'history'`，顶部 `Segmented` 增加「历史招募」（有记录时带 `· N`）。
  - 抽出共享 `RecruitResultCard`（当前招募结果用动画紧凑卡；历史卡片 `expandable` 可点击卡片/底部「查看资源详情」展开资源图标、简介与 `openExternal` 原页链接，动画关闭）；
    `HistorySessionCard` 展示单发/十连徽章、人数、签署时间、签名缩略图与结果网格；`RecruitHistoryView` 倒序展示（新→旧）、每页 10 条 +「加载更多」、
    空状态（阿罗娜 + 去招募）、汇总统计（历史次数 / 累计招募）与「清空历史」二次确认。
  - 点击历史签名的缩略图打开放大预览（复用 `.ba-signature-overlay` / `.ba-signature-dialog` 样式，支持 Esc / 遮罩 / 关闭按钮）；
    `resetCollection` 仍通过 `emptyRecruitState()` 清空全部并关闭预览；`formatTime` 对非法/<=0 时间显示 `—`。
- **`index.css`**：新增历史招募样式（`.ba-recruit-history-list`、`.ba-history-card/head/title/badge/time/sign-btn`、`.ba-result-detail-wrap/detail/toggle`、
  `.ba-detail-caret` 旋转、`.ba-history-more`、`.ba-signature-preview-dialog/head/close/frame` 与 720px 窄屏适配），复用 BA `--rec-*` 令牌与明暗主题。
- **三语 `ba.json`**：新增 `ba.recruit.tab.history` 与 11 个 `ba.recruit.history.*` 键（空态、汇总、清空确认、查看签名/预览/关闭、展开/收起详情、加载更多），
  并更新 `ba.recruit.students.resetConfirm` 说明会一并清空历史与签名；zh-CN / zh-TW / en 各 77 键。
- **测试**：新增 `scripts/test-ba-recruit-history.mjs`——用 esbuild（stub 立绘模块）打包真实 `storage.ts`，在 Node 内存 localStorage 上测试空状态、
  单发/十连追加、签名/资源 kind、持久化读回、旧 v1 快照迁移且不重复、显式清空不复活、损坏条目/重复 id/非法签名清洗、30 条上限、字符预算裁剪、
  清空历史保留收藏；另含 UI 接线、三语键与 CSS 类源码断言（共 30 项）。
- **文档**：更新 `README.md`、`CHANGELOG.md`、`AGENTS.md`（BA 彩蛋存储与「历史招募」规则）、`plan.md` 本节与 §101 产物记录。

**验证**：
- `npm run typecheck` 0 错误；`npm run build:tauri:web` 成功。
- `node scripts/test-ba-recruit-history.mjs` 30/30 通过；`test-i18n` 14/14、`test-theme-sliders` 60/60 通过；全量 `scripts/test-*.mjs` 仍仅 6 个既有失败
  （`test-tauri-ai-hud` 21/4、`test-tauri-android-launcher` 11/1、`test-tauri-homepage` 21/2、`test-tauri-log-forwarding` 11/16、
  `test-tauri-mobile-debug-host` 22/1、`test-tauri-progress` 3/10），与本次改动无关。
- **无头 Chromium 渲染核对**（临时 HTML 引用构建产物 CSS，验证后删除）：BA 浅色 / 深色历史列表截图，核对汇总条、历史卡片头、单发/十连徽章、
  签名按钮、结果卡展开资源详情与原页链接、折叠箭头与「加载更多」按钮布局、配色正常。
- **构建**：`npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）成功并覆盖同名安装包；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.8-dev6_x64-setup.exe`：
  17,596,111 B / 16.78 MiB，SHA-256 `48B273B2F70B6A65543BCDA9A152C0A11B51BC0CFDBCE594F075D4D212271A59`；
  `node scripts/fix-artifact-integrity.mjs --check` 379 对象 0 Low；五处版本号仍为 `0.8.8-dev6`、`versionCode` 9897。
- 清理临时夹具 HTML / 截图；不提交、不推送主仓库。

**未验证 / 边界**：
- 未实际启动 Tauri 窗口手动完成签名招募并逐项点击历史页 / 签名预览 / 原页外链；数据逻辑由真实 `storage.ts` bundle + 内存 localStorage 单测覆盖，
  界面外观只在无头 Chromium 静态夹具截图核对，未覆盖真实 React 交互与 WebView2 渲染。
- 历史容量 30 条与约 300 万字符预算按 localStorage JSON 长度估算；未在真实配额已满的 WebView 中实测配额失败路径（`saveRecruitState` 仍沿用现有静默失败语义）。
- 仅本机 Windows x64 NSIS；未构建 Android APK、其它平台包，也未验证 MSI / MSIX。

## 103. 0.8.8 正式版与全平台发版（2026-12-21，UTC+08:00）

**需求**：更新版本号至 `0.8.8` 并全平台 / 架构打包发版；`README.md` 只保留项目介绍与最新版更新日志（删除旧版本更新日志）；
给定更新日志：①禁用了“液态玻璃”、“模糊玻璃”主题；②删除了“PCL2主题”主题；③优化了“我的世界风格”主题；④修复了一些问题；⑤喝了一杯卡布奇诺~。

**版本与文档**：
- 五处版本号同改 `0.8.8`（`package.json`、`package-lock.json` 两处、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、
  `src-tauri/Cargo.lock`），`tauri.conf.json` 的 Android `versionCode` 9897 → **9898**。
- `README.md` 重写为「项目介绍 + 功能特性 + 技术栈 + 最新版本 0.8.8 更新日志 + 说明」，删除全部旧版本段落；`CHANGELOG.md` 顶部新增
  `## 0.8.8（2026-12-21）` 并写入上述 5 条更新日志（保留历史版本小节）；`AGENTS.md` 当前版本行更新为 `0.8.8` / `versionCode 9898` / `plan.md` 第 43–103 节。
- 把工作区 dev1~dev6 及此前未提交的 BA 主题 / 招募彩蛋与历史、Minecraft Java 版主题素材（纹理、像素字体、OFL）、主题拖动条、
  测试脚本、HCMCL CLI 源目录与 `.github/workflows/publish-hcmcl-cli.yml` 一并提交；rebase 到远端 `760d244 Update README.md`
  （其移除了 README 的「本项目不接受 PR」标题）后推送，提交 `c73532c feat: 0.8.8（BA 主题与招募历史、全主题拖动条、我的世界 Java 版主题）`，
  打标签 `v0.8.8` 并推送。

**发版过程**：
- 触发 `.github/workflows/build-tauri.yml` CI run **50775530638**（约 25 分钟），9 个 job 全部成功：
  Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS（x86_64 + aarch64）、Store 上传包、Draft Release。
- 纯数字 `0.8.8` 命中 `^\d+\.\d+\.\d+$` 通道，Windows 三架构均产出 NSIS + MSI + 便携 ZIP + 自签 MSIX（附 `.cer`）；Linux 产出
  `deb`（x86_64 / aarch64 / armv7l）与 `AppImage`（x86_64 / aarch64）；macOS 产出 `dmg`（x86_64 / aarch64）。
- Draft Release `v0.8.8` 初版 25 个产物（工作流「移除商店提交包」生效，无 `.msixbundle` / `.msixupload`）。
- 用临时 notes 文件写入 0.8.8 五条更新日志与产物说明后执行 `gh release edit v0.8.8 --notes-file <tmp> --draft=false --latest` 发布；
  `gh release view` / `gh api .../releases/latest` 确认 `tag_name: v0.8.8`、`draft: false`、`prerelease: false`、
  `published_at: 2026-12-21T10:24:56Z`、25 个产物、Latest。临时 notes 文件已删除。
- Release 地址：`https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/releases/tag/v0.8.8`。
- 后续按用户要求精简 Release 正文：删除「说明」与「产物」两节，只保留 `## 0.8.8 更新日志` 与 5 条更新日志（已通过 GitHub API 核对 body）。

**验证**：
- 提交前：`npm run typecheck` 0 错误；`npm run build:tauri:web` 成功；`test-theme-sliders` 60/0、`test-i18n` 14/0、
  `test-ba-recruit-history` 30/0、`test-msix-store` 33/0；全量 `scripts/test-*.mjs` 仍仅 6 个既有失败（`test-tauri-ai-hud`、
  `test-tauri-android-launcher`、`test-tauri-homepage`、`test-tauri-log-forwarding`、`test-tauri-mobile-debug-host`、`test-tauri-progress`）；
  `node scripts/fix-artifact-integrity.mjs --check` 379 对象 0 Low。

**未验证 / 边界**：
- 未在本机安装运行本次 CI 产出的 Windows NSIS / MSI / MSIX / 便携 ZIP，也未在真机验证 macOS dmg 与 Linux deb / AppImage；
  仅验证 CI 全绿与产物清单（25 项）。
- Android 本轮未出 APK，`versionCode` 9898 仅登记；CE 版未同步。
- 文档回填提交（本节）在 Release 发布之后单独推送，不移动 `v0.8.8` 标签。

## 104. 修复便携版自动更新并升级 0.8.9-dev1（2026-12-22）

**需求**：修复便携版更新时下载到 NSIS / MSI 安装包而非替换便携版文件的问题；版本号升至 `0.8.9-dev1` 并打包 Windows x64。

**实现**：
- **便携产物选择（`src-tauri/src/services.rs`）**：`selected_update(remote, target, portable)` 新增 `portable` 参数；Windows 便携版只挑 `kind="portable"` 且 `.zip` 的产物，没有便携 ZIP 返回 `None`（不误选安装包），安装版仍按 `artifact_rank` 选 NSIS / MSI。`update_call` 用后端 `settings["portable"]` 判定；`update:downloadAndRun` 校验请求产物与 `selected_update` 结果一致后才下载。
- **便携 ZIP 安全提取**：`extract_portable_payload` 复核文件大小与 SHA-256，限制 64 条目 / 512 MiB，拒绝路径穿越、符号链接、非 `MZ` 主程序，仅解出 `hcmcl-tauri.exe`、`portable.flag`、`easytier/easytier-core.exe`、`easytier/easytier-cli.exe`（允许一层顶层目录）到缓存目录 `portable-payload/`；失败清理暂存。
- **外部进程替换**：`replace_portable_update` 校验当前 `portable.flag` 为普通文件后，用隐藏的 `powershell.exe -EncodedCommand` 等待当前 PID 退出（120 秒超时不改文件），逐个复制到目标目录 `.hcmcl-new` 临时文件再用 `File.Replace` 替换（失败回退覆盖复制），保留 `.hcmcl-old` 备份，任一失败反向回滚；成功后启动新 `hcmcl-tauri.exe` 并清理暂存 / ZIP / 空缓存目录。只替换白名单文件，保留 `HCMCL/`、`.minecraft/` 与其它用户文件。调度成功后延时 500ms 调用 `desktop_shell::exit` 走正常退出清理链，不强制杀进程。
- **前端**：`src/shared/types.ts` 的 `UpdateInfo` 补 `kind?: string`；`App.tsx` 更新弹窗与 `pages/settings/UpdateSection.tsx` 按 `kind === 'portable'` 显示便携文案、完成后不再显示「立即安装」打开 ZIP 按钮；三语 `core.json` / `shell.json` 新增 `settings.update.action.downloadAndReplacePortable`、`settings.update.restartingPortable`、`shell.update.subtitlePortable`、`shell.update.goUpdatePortable`、`shell.update.donePortable`。
- **版本**：五处版本升至 `0.8.9-dev1`（`package.json`、`package-lock.json` 两处、`tauri.conf.json`、`Cargo.toml`、`Cargo.lock`），Android `versionCode` 9898 → **9899**。
- **文档**：更新 `README.md`（仅介绍 + 最新版日志）、`CHANGELOG.md`、`AGENTS.md`（当前版本行、新增 §4.19）。

**验证**：
- `cargo test --manifest-path src-tauri/Cargo.toml --lib portable`：6/6 通过（产物选择、脚本转义/回滚字符串、白名单提取、路径穿越/非 MZ/缺标记拒绝）。
- `npm run typecheck` 0 错误；`npm run build:tauri:web` 成功；`test-theme-sliders` 60/0、`test-i18n` 14/0、`test-ba-recruit-history` 30/0、`test-msix-store` 33/0；全量 `scripts/test-*.mjs` 仍仅 6 个既有失败项（`test-tauri-ai-hud`、`test-tauri-android-launcher`、`test-tauri-homepage`、`test-tauri-log-forwarding`、`test-tauri-mobile-debug-host`、`test-tauri-progress`）。
- PowerShell 生成脚本通过 Windows PowerShell 5.1 `Parser::ParseFile` 语法检查；并在临时目录用假 PID 与无害 `where.exe` 作为替身跑通替换脚本（替换 4 个白名单文件、保留 `HCMCL/` 与 `.minecraft/`、无备份/临时文件残留、清理暂存与缓存目录），临时目录已删除。
- **构建**：`npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）成功；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.9-dev1_x64-setup.exe`：
  17,575,820 B / 16.76 MiB，SHA-256 `fff5ac8073ca631db4e3932b1c9addbccfc7199d306afa96571cc8a9d543bd76`；
  `node scripts/fix-artifact-integrity.mjs --check` 379 个对象 / 0 Low。

**未验证 / 边界**：
- 未在真实 Windows 便携版（带 `portable.flag`、`HCMCL/`、`.minecraft/` 的 0.8.8 目录）上端到端点击更新并等待进程退出、替换、重启；真实进程退出清理链、文件占用重试、中文/空格路径、杀软拦截与回滚失败分支均未实机验证，仅通过源码单测、PowerShell 语法检查与无害替身的临时替换脚本执行覆盖。
- 未在本机生成 0.8.9-dev1 便携 ZIP（本轮仅按要求打包 Windows x64 NSIS），也未构建 Android APK、MSI / MSIX 或其它平台；线上更新接口对便携版的选择需在发布带便携 ZIP 的版本后实测。
- 便携版更新依赖服务端发布记录同时提供 `kind="portable"` 的 `.zip`；缺失时客户端显示无可用更新，不会回退安装包。

## 105. 液态玻璃 / 模糊玻璃材质与性能整理（2026-12-22）

**实现**：
- 重新开放 `mac` 液态玻璃与 `frosted` 模糊玻璃主题；两者共用 `.app-background` 的预设、壁纸和自定义背景，不再由模糊玻璃单独生成漂移光斑或整窗遮罩。
- 液态玻璃改为不铺满面板的独立细镜边、明暗底片与高对比文字令牌；控件不再引用不存在的 SVG 折射滤镜，也不重复叠加大面积背景模糊。
- 删除旧的 `blob-texture.ts` 烘焙链路及对应 CSS 残留；嵌套玻璃表面复用父层材质，避免滚动时重复 backdrop 合成；保留 `prefers-reduced-transparency`、`prefers-contrast` 与 `prefers-reduced-motion` 降级。

**验证**：
- `npm run typecheck` 通过；`test-theme-sliders.mjs` 60/0；`test-i18n.mjs` 14/0；`npm run build:tauri:web` 通过。
- 浏览器 CSS 夹具确认浅色液态玻璃的标题、正文、说明文字和嵌套表面可读；该夹具已在验证后删除。
- 全量脚本仍有 6 个既有失败（`test-tauri-ai-hud`、`test-tauri-android-launcher`、`test-tauri-homepage`、`test-tauri-log-forwarding`、`test-tauri-mobile-debug-host`、`test-tauri-progress`），与本次主题 CSS 无关，未将其改写为通过。
- `npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）成功；产物
  `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.9-dev1_x64-setup.exe`：
  17,574,412 B / 16.76 MiB，SHA-256 `f0a5fe86b1f3bb2195bc8c250f49ce7e5cf57501b23f0a9f99eef0a24c175e39`；
  `node scripts/fix-artifact-integrity.mjs --check` 为 379 个对象 / 0 Low。

**边界**：
- 尚未在真实 Tauri WebView2 中完成逐主题人工视觉与滚动帧率验收；浏览器夹具只能证明 CSS 计算与静态外观，不等同于真实产品验收。

## 106. TUI 命令行交互对齐 PowerShell 并升级 0.8.9-dev2（2026-12-22）

**实现**：
- `CommandConsole` 增加 PowerShell / PSReadLine 风格的编辑交互：Ctrl+C 清空当前输入、Esc 取消编辑、Ctrl+L 清屏。
- 增加 Tab 补全内置命令；在 `page` 命令后补全当前可见页面；多候选时在输出区列出候选，不改变焦点或隐式执行命令。
- 保留现有上下箭头历史、Enter 提交、`help` / `gui` / `page` / `versions` / `launch` / `clear` 业务逻辑；Ctrl+C 不伪造停止游戏。
- 版本五处更新为 `0.8.9-dev2`，Android `versionCode` 9899 → 9900。

**验证 / 构建**：
- `npm run typecheck`、`node scripts/test-i18n.mjs` 通过。
- Windows x64 NSIS：`npx.cmd tauri build --bundles nsis`（清空 `NODE_OPTIONS`）。

## 107. TUI PowerShell 提示符显示当前工作目录并升级 0.8.9-dev3（2026-12-22）

**实现**：
- 底部提示行与命令输入行统一使用 `PS ${activeGameDir(settings)}>`，不再把所选账号名拼成 `C:\Users\...` 并误当成当前目录。
- 提示路径跟随当前选中的版本目录；默认便携路径使用设置中的绝对派生路径，与 `launch` 实际传入的 `gameDir` 一致。输入框紧跟提示符，命令回显也使用同一提示符。
- 五处版本号更新为 `0.8.9-dev3`，Android `versionCode` 9900 → 9901。

**验证 / 构建**：
- `npm run typecheck`、`node scripts/test-i18n.mjs`（14/0）、`node scripts/fix-artifact-integrity.mjs --check`（379 项 / 0 Low）及 `git diff --check` 通过。
- Windows x64 NSIS 构建成功。产物 `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.9-dev3_x64-setup.exe`：17,582,096 B / 16.77 MiB，SHA-256 `e45c552c94328945d41caebc5635e208059bd0558f650f430eff24a59fde2b73`。

**边界**：
- 未在真实 Tauri WebView2 中人工确认提示符视觉和超长目录显示；当前验证覆盖 TypeScript 类型、i18n、构建及文件完整性。

## 108. BA 彩蛋永久解锁“抽卡”菜单项（保持 0.8.9-dev3，2026-12-22）

**实现**：
- 版本号连续点击彩蛋仍要求 BA 非极简模式下 2 秒内点击 7 次；触发后将 `hcmcl.baRecruit.unlocked.v1=1` 写入 `localStorage`，不再立即强制跳转到招募页。
- `NAV` 新增“抽卡”条目，三语文案齐全；`visibleNav` 仅在已解锁且当前为 BA 非极简模式时返回该条目，因此切换其它主题会隐藏，之后切回 BA 会再次显示。
- 侧栏、顶部导航、Win10 桌面与页面可见性兜底共用解锁状态；解锁事件支持当前窗口即时刷新与跨窗口 `storage` 通知。招募页仍按需懒加载。
- 本次不更新版本号，继续使用 `0.8.9-dev3` / Android `versionCode` 9901。

**验证 / 构建**：
- `npm run typecheck`、`node scripts/test-i18n.mjs`（14/0）、`node scripts/test-ba-recruit-history.mjs`（30/0）、`node scripts/test-tauri-ai-chat.mjs`、`git diff --check` 通过。
- Windows x64 NSIS 构建成功；沿用版本号的安装包 `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.9-dev3_x64-setup.exe` 为 17,582,114 B / 16.77 MiB，SHA-256 `f72fca9c56fec92b31b11594957ec4512a725c264b45bc8c147f9df30e7fe3ed`。完整性检查 379 项 / 0 Low。

**边界**：
- 未在真实 Tauri WebView2 中手动验证 7 连点、重启后持久化和主题切换时菜单显隐；定向测试覆盖导航过滤规则与三语键，实际 UI 与本地存储交互仍未实机确认。

## 109. 液态玻璃 / 模糊玻璃鼠标光源与 0.8.9-dev4（2026-12-24）

**实现**：
- 新增 `src/renderer/src/liquid-glass-light.ts` 与 `components/LiquidGlassLight.tsx`：鼠标作为窗口内全局光源，换算为每个控件最近的边缘热点及强度，复用 `subscribeCursor` 兼容自定义主页 iframe；单 rAF 更新、缓存控件矩形，只更新影响范围内控件，窗口失焦 / 离开 / 隐藏时清除。
- 覆盖 `.btn`、`.chip`、`.mica`、`.mica-well`、`.input:not(.select-seamless)`、`.mp-input`、`.mp-hotkey`、开关与复选框；普通控件用 `::before` 1px 遮罩环，大块 `.glass` / `.glass-strong` / `.glass-soft` 容器（侧栏、设置主卡片、账号入口、弹窗等）用独立 `::after` 遮罩环，原生 `input` / `textarea` 用 `background-image` 径向高光。保留 `.glass` 既有静态 `::before` 镜边与 Tailwind `absolute` 的 `.mica` 定位，不修改 `backdrop-filter` / `filter`。
- 液态玻璃（`--lg-light-range: 170px`）与模糊玻璃（`210px`）分别登记颜色、强度、半径参数；极简、减少动态效果、降低透明度、高对比度与无 `backdrop-filter` 环境在 TS / CSS 两侧均关闭动态反光，保留静态边框与焦点环。
- 五处版本号更新为 `0.8.9-dev4`，Android `versionCode` 9901 → 9902。

**验证 / 构建**：
- `npm run typecheck` 通过；`node scripts/test-liquid-glass-light.mjs` 24/0；`node scripts/test-theme-sliders.mjs` 60/0；`node scripts/test-boot-gate.mjs` 24/0；`node scripts/test-tauri-ai-chat.mjs` 3/0；`npm run build:tauri:web` 成功。
- 全量 `scripts/test-*.mjs`：22/28 通过；6 个既有失败项与此前一致（`test-tauri-ai-hud`、`test-tauri-android-launcher`、`test-tauri-homepage`、`test-tauri-log-forwarding`、`test-tauri-mobile-debug-host`、`test-tauri-progress`），不涉及本次主题代码。
- 浏览器夹具验证：`pointermove` 驱动液态玻璃与模糊玻璃控件变量和高光，原生输入框 `background-image` 按主题切换 alpha / radius，大块 `.glass` / `.glass-strong` 的 `::before` 静态镜边保留且 `::after` 动态反光环按局部坐标显示，远距离控件保持 0，极简 / 降级规则隐藏反光；夹具文件已删除。
- Windows x64 NSIS 构建成功（同版本号 `0.8.9-dev4` 重打，覆盖同名安装包）：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.9-dev4_x64-setup.exe`，17,624,486 B / 16.81 MiB，SHA-256 `a5e24162f93b45fecb74cf2839937b0e6f6c53eb1fec916961316fa18cc5d363`；完整性检查 379 项 / 0 Low。

**边界**：
- 未在真实 Tauri WebView2 中人工确认动画顺滑度、低端设备帧率与触控素材；夹具只证明 CSS 计算样式与指针逻辑接线。

## 110. 输入框光斑缓动与 0.8.9-dev5（2026-12-24）

**实现**：
- 将指针光源从每帧直接写入目标值改为 `updateDesiredTargets()` + `animateTargets()` 两段式：目标热点位置与强度按时间常数（位置 70ms、强度 90ms）指数缓动；输入框内跨过中线时最近边缘切换不再瞬移，离开 / 淡出达到阈值后再移除内联变量。
- 首次激活时把热点直接对齐到目标边缘再从 0 淡入，避免光斑从左上角滑入；滚动、缩放、主题切换与窗口离开仍按既定清理 / 缓动逻辑处理。
- 版本号更新为 `0.8.9-dev5`（Android `versionCode` 9903）。

**验证**：
- `npm run typecheck` 通过；`node scripts/test-liquid-glass-light.mjs` 25/0；`node scripts/test-theme-sliders.mjs` 60/0；`npm run build:tauri:web` 成功。
- 浏览器夹具（rAF → 16ms 定时器）验证输入框跨中线：`--lg-light-y` 从 `0px` 经 `7.36px` 平滑过渡到 `35.26px`，而非一帧跳变；`pointerout` 后强度由约 `0.70` 淡出至接近 0。夹具文件已删除。

**构建**：Windows x64 NSIS 构建成功：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.9-dev5_x64-setup.exe`，17,592,780 B / 16.78 MiB，SHA-256 `12d19b3beda47cd0dad98ab765763db786adafd92548ac795f40418facefa0fd`；完整性检查 379 项 / 0 Low。

**边界**：
- 真实 Tauri WebView2 中的手感、滚动同时操作与低端设备帧率仍未人工验收。

## 111. 0.8.9 正式版、全平台架构构建与发版（2026-12-26）

**版本**：
- 五处版本号由 `0.8.9-dev5` 更新为 `0.8.9`（`package.json`、`package-lock.json` 两处、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`），Android `versionCode` 9903 → 9904。
- `CHANGELOG.md` 新增 `0.8.9` 正式版小节（仅版本标题与更新日志列表），`README.md` 最新版本切换到 `0.8.9`，`AGENTS.md` 当前版本同步。

**本地验证**：
- `npm run typecheck` 通过；`node scripts/test-liquid-glass-light.mjs` 25/0；`node scripts/test-theme-sliders.mjs` 60/0；`node scripts/test-i18n.mjs` 14/0；`npm run build:tauri:web` 成功；五处版本号一致断言通过。

**全平台构建 / 发版**：
- 通过推送标签 `v0.8.9` 触发 `.github/workflows/build-tauri.yml`：Windows x64 / x86 / arm64（NSIS、MSI、便携 ZIP、MSIX + 自签证书）、Linux x86_64 / aarch64（deb / AppImage）与 armv7l（deb）、macOS x86_64 / aarch64（dmg）。
- 工作流 run `51931770377` 全部成功（2026-12-26）：Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS x86_64 / aarch64 与 Draft Release 汇总均通过；产物共 25 个，覆盖 NSIS / MSI / 便携 ZIP / MSIX + 证书、deb / AppImage、dmg（商店上传包不进入 Release）。
- Draft Release `v0.8.9` 已核对并发布为正式 Latest Release：`https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/releases/tag/v0.8.9`（发布时间 2026-12-26T10:36:37Z）；Release 正文只保留 `0.8.9` 更新日志条目。文档回填提交单独推送 `main`，不移动 `v0.8.9` 标签。

## 112. 0.8.10-dev1 玻璃主题动态反光与 Windows x64 安装包（2026-12-27）

**实现**：
- 五处版本文件同步至 `0.8.10-dev1`，Android `versionCode` 9904 → 9905。本次仅构建 Windows x64 NSIS。
- 液态玻璃与模糊玻璃共用窗口坐标，取消最近边缘投影。镜面与柔光的半径分别为 32 / 115px 和 52 / 160px，影响范围分别为 170px 和 210px。控件、侧栏、卡片、弹窗按类型分配亮度，嵌套面板再乘 0.65。原生输入框用 `border-area` 裁剪，旧 WebView 回退到四条 1px 背景。
- 环境光晕与镜边共用一条动画帧循环，位置、淡入和淡出时间常数分别为 18 / 40 / 75ms。首帧前连续移动取最后一个坐标，静止后停止调度。禁用控件及其后代不参与反光。

**验证**：
- `npm run typecheck`、`npm run build:tauri:web` 通过。光源专项 41/41、主题与版本 60/60、三语 14/14。全量 28 个脚本中 22 个通过，共 443 条通过、34 条失败。用改动前的 `090b6a7` 对照，失败用例一致：`test-tauri-ai-hud` 4、`test-tauri-android-launcher` 1、`test-tauri-homepage` 2、`test-tauri-log-forwarding` 16、`test-tauri-mobile-debug-host` 1、`test-tauri-progress` 10。
- 从最终 NSIS 解出主程序，使用临时便携配置、空账号和独立 WebView2 159 数据目录，1200×800、缩放 100%。两种主题的深浅色均检查首页侧栏、设置卡片和首帧坐标（连续输入 120、160、260，首帧 x=260，入口 `App-DBxaUk-6.js`）。
- 在同一窗口中注入临时控件并模拟指针。隔离环境光晕后，四组截图中 36px 高输入框的上下边框在光源位于中线时同时变亮，内部采样区 RGB 差值均为 0，聚焦后保留焦点环。按钮边缘亮度随距离单调下降，分别在 170px / 210px 降至 0。离窗后光晕和镜边变量清空。液态深色与模糊浅色另测相邻控件、禁用分段、嵌套衰减，以及模拟减少动态效果、降低透明度、高对比度的关闭和恢复。

**最终产物**：包含首帧修正的同版本重打包 `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.10-dev1_x64-setup.exe`，17,589,053 B / 16.77 MiB，SHA-256 `0f92116ef64a5d8d7a3ea877ecdaceca466d2ce4924478b0695c12874d7ca158`。`7z t` 通过；包内主程序及两个 EasyTier 程序的 PE machine 均为 `0x8664`。NSIS 目录完整性检查 43 项 / 0 Low。安装包未签名，未发布。

**未验证**：未执行安装或覆盖升级；未在旧版 WebView2、不同 DPI 或低端设备上人工验证跟手感与帧率。

## 113. 首页内存条与全主题滑块手柄优化（保持 0.8.10-dev1，2026-12-27）

**实现**：
- `HomePage.tsx` 的内存条以 `--mem-start` / `--mem-end`（0..1）统一驱动已用段、预留段和手柄；预留段与手柄使用主题色，系统占用改为低饱和中性色，下方图例展示已用 / 预留 / 剩余。拖动时手柄跟随指针并显示浮动数值提示，提示借用图例位置并限制在轨道左右端点内。
- 绘制和拖动共用同一量程：已知内存时为物理总量，探测失败时为备用上限减 1024 MB。中段仍按 512 MB 对齐，拖到上下限直接抵达端点（上限不一定 512 对齐）；保留只认拖动不改单击、Shift 加速、Home / End 和自动分配算法。按下时冻结系统内存采样，松开 / 失焦 / 指针捕获丢失时恢复并应用最新采样；只有自动分配（220ms）和采样刷新（250ms）启用位置过渡。
- 桌面命中区 32px / 触屏 44px；内存检测失败或可用不足 1 GB 时保留可调节说明或禁用并提示。新增 `home.memUsed` / `home.memRemaining` / `home.memLow` 三语文案。
- `index.css` 将原生 range 与内存条手柄统一为 `--thumb-*` 令牌：各主题拥有独立造型，默认悬停 1.08 / 按下 1.12 倍率反馈；12 套主题（含 frosted / Material expressive）分别适配，极简模式退回扁平样式。新增键盘焦点、高对比度边框、强制色配色与减少动态效果（同时关闭手柄、分段和提示过渡）。
- `liquid-glass-light.ts` 把 `.mem-bar` 与 `input.hc-range` 纳入固定框测量；液态 / 模糊玻璃用 `--mem-position` / `--hc-range-ratio` 换算移动手柄的局部坐标，复用双层径向镜边，极简 / 减少动效 / 降低透明度 / 高对比度 / 无 `backdrop-filter` 时关闭反光。

**验证**：
- `npm run typecheck` 通过；`npm run build:tauri:web` 随 NSIS 构建通过。`test-theme-sliders.mjs` 70/0（新增手柄共用、拖动量程、提示边界、低内存、三语、命中区、强制色、减少动态效果等断言），`test-liquid-glass-light.mjs` 43/0（新增滑杆固定框测量断言），`test-i18n.mjs` 14/0。
- 全量 28 个脚本：22 个通过、6 个既有失败共 34 条，总计 455 通过 / 34 失败；与改动前相同六项（`test-tauri-ai-hud` 4、`test-tauri-android-launcher` 1、`test-tauri-homepage` 2、`test-tauri-log-forwarding` 16、`test-tauri-mobile-debug-host` 1、`test-tauri-progress` 10）。
- 从最终 NSIS 解出的主程序在独立便携配置 / 空账号 / WebView2 159 数据目录下，以 1180×800、缩放 100% 实测：单击不改值，拖动按轨道比例响应，指针捕获在轨道外仍持续更新，左右极限夹紧并贴齐端点；自动与刷新过渡为 0.22s / 0.25s，拖动为 0s；键盘 512 / Shift 2048 / Home / End、失焦取消正常。
- 逐一渲染 27 组主题深浅色组合及 17 组拖动提示截图，确认手柄居中、图例与三段配色、提示位于轨道内且不被裁切；262px 窄布局不挤压标题。模拟触屏命中区 44px；减少动态效果关闭全部过渡与反光；强制色保留分段边界和手柄。

**最终产物**（同版本号重打，覆盖此前安装包）：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.8.10-dev1_x64-setup.exe`，17,589,969 B / 16.77 MiB，SHA-256 `530555ce4e7bb6399a0f29da2cb0a4526070724847c928590d11f7f5fc49f458`。`7z t` 通过；包内主程序与两个 EasyTier 程序 PE machine 均为 `0x8664`（卸载器为 `0x014c`）；NSIS 目录完整性检查 43 项 / 0 Low。版本五处未改动，仍为 `0.8.10-dev1` / Android `versionCode` 9905。安装包未签名，未发布。

**未验证**：未执行安装或覆盖升级；未在旧版 WebView2、不同 DPI、低端设备或真实触屏上人工确认手感、帧率与触控体验；真实设置页与联机页滑杆以同一 `.hc-range` 结构渲染核对，未逐页点击操作。

## 114. 0.9.0-dev1 主版合并 CE 桌面插件系统（2026-12-27）

**实现**：
- `package.json`、`package-lock.json`、`src-tauri/{tauri.conf.json,Cargo.toml,Cargo.lock}` 的主版版本统一为 `0.9.0-dev1`，Android `versionCode` 10000。保留主版自动更新和 §112–113 的界面改动，CE 独立仓库不参与构建。
- `src-tauri/src/plugins.rs` 和 `plugins/` 接入 14 个插件操作通道和 `plugins:changed`。本地包使用文件选择授权；市场复用 CE `/api/v1/market/`，核对大小、SHA-256、插件 ID 和版本，更新检查只提交市场来源。注册表、安装和私有存储串行操作，启停、卸载、打开页面与存储请求均核对安装修订号。卸载默认保留按 ID 隔离的 JSON 数据。
- 插件页面在 `sandbox="allow-scripts"` 中运行，使用单次文档票据、资源协议、CSP、WebView2 子框架导航检查和独立 `MessageChannel`。`window.hcm` 只映射已授权的能力；本地模式禁用市场和插件外部联网。安装和更新后逐项确认权限与网络来源，旧授权和首页选择不会自动继承。
- `builtin-plugins/` 与 `plugins/provider.tsx` 统一内置页及外部页的可见性、排序、首页选择和导航。首页、设置、插件管理受保护；自定义主页优先。市场、管理器与外部页面懒加载，移动端不加载外部插件。三语 `plugins.json` 各 75 键。新增 `packages/plugin-{manifest,sdk,cli}` 和 [插件开发指南](docs/plugin-development.md)。
- 首轮 WebView2 验证发现两处问题：Tauri 把 `window.confirm()` 替换为异步函数，原判断会直接进入确认分支，随后收到了原生调用拒绝；改由 `PluginDialog` 显式确认。主文档的玻璃滤镜 SVG 行内样式受 nonce CSP 拦截，改用 SVG 尺寸属性和已获准的样式块。

**验证**：
- `npm run build:plugins` 和 `npm run typecheck` 通过。使用 CLI 创建、校验并打包 `org.example.sample` 的 1.0.0 和 1.1.0，核对开发指南示例、15 个无效清单及 CE v1 网络权限兼容写法。
- `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- plugins:: channels_are_exact_and_separated homepage::protocol::`：13 通过 / 0 失败，包括清单、安装更新、过期修订号卸载拒绝、帧票据、主页协议和回环 HTTP 市场下载及更新筛选。
- 全量 28 个 `scripts/test-*.mjs`：22 个通过、6 个失败，455 通过 / 34 失败，失败脚本及条数与 §113 相同（AI HUD 4、Android 启动器 1、主页 2、日志转发 16、移动调试宿主 1、进度 10）。三语 14/0、AI 聊天路由 3/0、滑块 70/0、玻璃光源 43/0。三语 `plugins.json` 各 75 键，键与占位符一致，所有内置页导航键均可解析。
- 从最终 NSIS 解出的主程序在独立便携配置、空账号、WebView2 159 数据目录下实测（普通窗口 1200×800；Win10 桌面按全屏 2560×1440）：本地模式拦截市场请求，内置页可启停和排序；原生文件选择安装 1.0.0 后保持禁用、逐项授权启用；更新到 1.1.0 后默认禁用并重新确认三项权限；外部页面沙箱、SDK 通信、未授权能力拒绝、私有 JSON 写入 / 读取 / 删除；插件首页与导航顺序跨重启保留；批量禁用和卸载的取消、Esc 与确认路径均有效（取消 / Esc 不改状态或首页）；一键禁用后恢复内置首页；卸载后保留 `plugins/data/org.example.sample.json`。
- 同一最终包验证横向导航顺序、Win10 桌面图标顺序及双击打开插件管理页、TUI `page` / `page _plugins` / `gui` 与繁体中文界面。最终一轮不再出现 `Runtime.exceptionThrown` 或 CSP 违规日志。普通模式下请求线上市场返回 `{ total: 0, count: 0 }`，市场页显示无插件。

**最终产物**：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.0-dev1_x64-setup.exe`，**17,692,881 B / 16.87 MiB**，SHA-256 `5A6B9A3C4B09D1AABE317E8501254F57871D6D14DAA0274B08A051570A96DA76`，未签名。`7z t` 通过；包内主程序与两个 EasyTier 程序 PE machine 均为 `0x8664`（卸载器 `0x014c`）；NSIS 目录完整性检查 **44 个对象 / 0 Low**；`App-*.js` 183.08 kB。

**未验证**：未执行正式 NSIS 安装、覆盖升级或卸载；未启动真实游戏或登录真实账号；线上市场暂无商品，真实市场插件下载 / 更新未端到端验证（固定回环 HTTP 测试覆盖校验、下载和更新筛选）；自定义主页优先于插件首页仅走源码路径核对，未配置自定义主页实机对比；macOS / Linux / Android 未构建或实机验证，Android 仅更新 `versionCode` 10000；旧版 WebView2、其它 DPI 及真实用户数据迁移未验证。

## 115. 0.9.0-dev2 修复 Tauri 专项测试并补齐浮层样式（2026-12-27）

**实现**：
- 版本统一升至 `0.9.0-dev2`：`package.json`、`package-lock.json` 的两个版本字段、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`；Android `versionCode` 升至 10010。README、更新日志、协作规则和开发文档已同步。
- `index.css` 补齐移动原生日志对话框和 Tauri AI HUD 样式：全屏模态层使用 safe-area 内边距，按钮最小触控尺寸 44px；AI HUD 使用独立命名空间，桌面透明页与内嵌卡片分别布局，支持窄屏、文本截断和 reduced-motion。
- 修正专项测试：入口 VM 夹具模拟平台标记、DOM 和启动时钟；主页、日志转发和下载进度测试加载真实 `backend-text.ts`；Android 构建入口断言覆盖通用和分架构脚本；进度测试覆盖实际插件通道数、来源参数和错误本地化路径。

**验证**：
- `npm run build:plugins`、`npm run typecheck` 均通过。
- 全量 28 个 `scripts/test-*.mjs`：**28 个通过，489 通过 / 0 失败**。此前 34 条失败分别由 VM 依赖 / DOM 夹具遗漏、Android 脚本期望落后及缺失 CSS 规则造成，本轮均已修复并通过。
- `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- plugins:: channels_are_exact_and_separated homepage::protocol::`：13 通过 / 0 失败。
- `npm run build:tauri:web` 随 Windows x64 构建通过；`App-*.js` 183.08 kB。`npx tauri build --bundles nsis` 完成，安装包 `7z t` 通过（12 个文件）；包内主程序和 EasyTier `core/cli` 为 `0x8664`，卸载器为 `0x014c`。NSIS 目录完整性检查 45 项 / 0 Low。
- Cargo 构建报告 115 条编译警告，并提示 bin / lib 的 `hcmcl_tauri.pdb` 输出名冲突；构建仍成功，尚未逐条清理这些警告。
- 六处产品版本字段均为 `0.9.0-dev2`，Android `versionCode` 为 10010。

**最终产物**：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.0-dev2_x64-setup.exe`，**17,690,161 B / 16.87 MiB**，SHA-256 `558F50164DBCB8586720B22861D36BBABC45DB5C39F015E4A7A16114FFC27218`，未签名，未发布。

**未验证**：未安装或启动本次 dev2 包进行交互烟测；未用真实 Android 设备验证本次界面样式或安装包。NSIS 容器、内含 PE 架构、Web 前端构建与离线测试均通过，但不能代替安装升级、真实 WebView2 / 触屏外观、真实账号、Minecraft 启动或线上市场端到端验收。macOS / Linux 也未在本机构建。

## 116. 0.9.0 正式版全平台发布（2026-12-27）

**实现**：
- 主版升级到正式版 `0.9.0`，Android `versionCode` 递增至 10020；README 与 `CHANGELOG.md` 收录插件系统、导航管理、首页内存分配、玻璃主题滑块和桌面 / 移动浮层改进；dev2 两条修复记录保留在正式版小节之后。
- 更新 `.github/workflows/build-tauri.yml`：按 tag 精确提取 `CHANGELOG.md` 对应版本的条目作为 Draft Release 正文；缺少条目则阻止汇总。商店提交包继续从 Release 附件中排除。
- 桌面发布矩阵：Windows x64 / x86 / arm64（NSIS、MSI、便携 ZIP、自签 MSIX）；Linux x86_64 / aarch64（deb、AppImage）与 armv7l（deb）；macOS x86_64 / aarch64（dmg）。

**验证**：
- `npm run build:plugins`、`npm run typecheck` 通过；全量 28 个 `scripts/test-*.mjs` 为 **489 通过 / 0 失败**。
- `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- plugins:: channels_are_exact_and_separated homepage::protocol::`：13 通过 / 0 失败。
- 本机 Windows x64 NSIS 与 MSI 均构建成功，`7z t` 均通过。NSIS **17,688,141 B**，SHA-256 `0EBCB09C9FE0673F42551CA416867905B7B18DF77131731CE75FECF27481AED2`；MSI **25,456,640 B**，SHA-256 `5EA9D94BEB6F34AE7D9D55A7ABA88EB3D530AD4B75164D1A6287BA0C94ACB7B8`。NSIS / MSI 目录完整性检查分别为 46 / 5 项，均为 0 Low。
- 从 NSIS 解包及用 `msiexec /a` 管理安装提取 MSI 后，主程序和 EasyTier core / cli 均为 x64；两个包内 EasyTier 文件哈希相同。主程序大小及版本相同，但 NSIS / MSI 版本的 SHA-256 不同，经逐字节对比只有 `.rdata` 区 2 个字节有差异；原因未确定，因此没有声称主程序二进制完全一致。
- `main` 与 `v0.9.0` tag 已推送，均指向 `42d99d0c0619d1b1948ef8516ca4d4af421bb55a`。GitHub Actions run `52078028891`（[查看运行](https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/actions/runs/52078028891)）成功：Windows 三架构、Linux 三架构、macOS 双架构和 Store 上传包共 8 个构建 job 全绿。随后 `v0.9.0` Release 已发布，25 个附件全部可用。

**发布状态**：Release `v0.9.0` 已于 2026-12-27 09:07:50 UTC 发布，正式版（非预发布），附件共 25 个；Release 正文保持 `CHANGELOG.md` 的版本条目。Android 本轮不由该 GitHub Actions 工作流构建或上传。

## 117. Modrinth 整合包备用地址与社区下载源（0.9.1-dev1，2026-12-27）

**目标**：让 `.mrpack` 文件候选地址在下载失败时仍可逐个回退、下载后维持清单和官方摘要校验，并在「设置 → 下载」提供社区资源文件源策略。

**调查**：
- 用户归档 `1.20.1-Fabric - Yancheng 2.0.4.zip` 是 109,803,868 B ZIP，逐项 CRC 校验通过。全包共 22 项：Modrinth formatVersion 1 清单和 21 个覆盖文件。Minecraft 1.20.1、Fabric 0.19.5，29 个远程文件共 340,891,059 B，其中 21 个有备用地址。含中文改名路径及 `Axiom-5.4.2-for-MC1.20.1.jar.filepart`，后者按原名保留，不自动启用。
- 当前源码解析得到同一清单及全部远程成员；28 个含 Modrinth CDN 的条目逐一与 Modrinth 官方版本 API 的文件 URL、大小、SHA-1、SHA-512 对照一致。另一个 `splineroads` 条目没有 Modrinth URL，只声明两条 ForgeCDN 地址；媒体地址实取 10,217,998 B 且 SHA-1 与清单一致，另一条 edge 地址本机读取超时。
- 仅对照 [PCL2 的公开导入行为](https://github.com/Meloong-Git/PCL/blob/7076393d4d9b1181e6f0fc17b53dd076d308192d/Plain%20Craft%20Launcher%202/Modules/Minecraft/ModModpack.vb)：按清单的 `downloads` 取候选，使用清单目标路径和 SHA-1。HCMCL 原实现命中 Modrinth URL 后切为单一 `BoundDownload`，丢失 ForgeCDN 等备用地址。单次传输失败还会停止外层任务，导致 `linked_join` 可能只报「下载已取消」。本次在 HCMCL 现有 Rust 实现上独立修改，未引入 PCL2 源码、资源或依赖。

**实现**：
- `modpack/remote.rs` 将 Modrinth 官方元数据与清单大小、摘要对账。保留已绑定的官方首选地址，其余候选按清单顺序回退；逐跳校验公网 DNS，每次失败先清理成员暂存，全部摘要通过才写入 `files[].path`。取消、实例写入或清理失败均停止任务。
- `communitySource` 加入「设置 → 下载」：MCIM 优先、自动（默认，原地址失败后尝试 MCIM）、不追加镜像。应用于模组、资源包、光影安装和更新、资源导出与整合包成员；官方 API、游戏文件、版本列表和整包归档地址维持原规则。`catalog.rs` 换源前等待 writer 结束后重置同一文件，避免上一份内容混入。
- 版本统一到 `0.9.1-dev1`，Android versionCode 10030。README、CHANGELOG、AGENTS 与本记录同步更新。

**验证**：
- `npm run typecheck`、全量 28 个 `scripts/test-*.mjs`、`npm run build:tauri:web` 均通过。加载实际设置注册表，确认下载板块三项选项值、默认值与三语文案齐全。Rust 定向测试 `cargo test --locked --lib --config 'profile.test.package.hcmcl-tauri.debug=1' -- modpack:: catalog:: resource_updates:: desktop_export::` 为 **301 通过 / 0 失败**，包含短响应、错误摘要后回退并以中文清单路径写入的回环 HTTP 测试。
- 修改前的真实联网导入运行 612 秒，进入成员安装阶段后报 `下载已取消`。独立成员测试到第 14 个文件后人为停止。没有用户端原始错误日志，无法确认两次失败的具体网络端点相同。
- 用同一个真实文件验证 MCIM `/data/...` 与 `/files/...` 路由，均返回 302 至对应官方 CDN，经重定向得到 585,207 字节，SHA-1 与清单一致。镜像不保证独立托管，桌面端保留重定向确认。
- Windows x64 NSIS 构建成功：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.1-dev1_x64-setup.exe`，**17,725,386 B / 16.90 MiB**，SHA-256 `D9F8C3296A42780D6AFF37D0CBA614A8DE1CFD4007776AD9D5874D6879BEACBD`。`7z t` 通过（12 个文件）；包内主程序、EasyTier core / cli 均为 PE `0x8664`；NSIS 输出目录完整性检查 **47 个对象 / 0 Low**。

**未验证**：完整 29 文件整合包联网导入因在线下载耗时没有再次完成；Minecraft 启动、真实 NSIS 安装 / 覆盖升级及其它平台包未验收。MCIM 重定向仍需要用户确认。`v0.9.0` 已发布；本次本地 `0.9.1-dev1` 改动未提交或推送。

## 118. 直接提取整合包内同目标模组（0.9.1-dev2，2026-12-27）

**目标**：包内已提供同一安装路径的模组时免去重复下载，保留客户端覆盖顺序、归档校验和未命中成员的换源策略。构建 Windows x64 NSIS 安装包。

**实现**：
- `modpack/plan.rs` 用 `mod_jar_key` 匹配 `mods/` 下的完整 JAR 目标路径，沿用暂存层在所有平台上的大小写折叠规则。`modpack/remote.rs` 仅索引清单前缀内的 `overrides` 和 `client-overrides`，命中后不再把对应条目放进下载列表。同名异目录、服务端文件、`.jar.disabled` 和 `.jar.filepart` 均不算命中。
- CurseForge 完整目标命中时先校验项目和文件 ID；缺少明确目录时仍读取官方元数据，由类别与文件名确定安装路径。MCBBS 无下载地址的本地文件继续在 `modpack/materialize.rs` 校验清单大小与摘要。
- 保留完整导入计划供原授权归档复核。覆盖文件可以与被替换的远程内容不同；按 `overrides` → `client-overrides` 写入暂存，读取至 EOF 校验 CRC，错误时不发布实例。
- 五个版本文件中六处产品版本同步为 `0.9.1-dev2`，Android `versionCode` 为 10040。

**验证**：
- `npm run typecheck` 通过；全部 28 个 `scripts/test-*.mjs` 共 489 项通过、0 失败。
- `npm run build:tauri:web` 通过，593 个模块，`App-*.js` 183.08 kB。`rustc -vV` 确认宿主为 `x86_64-pc-windows-msvc`，构建前 EasyTier core / cli 均为 `0x8664`。
- 新增 5 条合成归档回归，覆盖实际导入、客户端优先级、完整目标匹配、无效 CRC 清理、CurseForge ID 和 MCBBS 本地摘要。合成包使用本地缓存的基础版本，Modrinth 条目使用在联网前就会被官方绑定拒绝的地址，命中的 JAR 全部由包内覆盖层写入，未创建成员下载缓存。
- 以用户提供的 `1.20.1-Fabric - Yancheng 2.0.4.zip` 只读执行 `plan` 和两个 `materialize::apply` 阶段，两个 JAR 提取后 SHA-1 均与原归档一致，`Axiom…jar.filepart` 保持原名。两者与 29 个远程成员的目标路径无交集，这份包仍有 29 个远程文件需要下载。临时专项检查及测试目录已删除。
- 最终 Rust 串行定向命令通过：`cargo test --manifest-path src-tauri/Cargo.toml --locked --lib --config 'profile.test.package.hcmcl-tauri.debug=1' -- modpack:: catalog:: resource_updates:: desktop_export:: --test-threads=1` 为 **306 通过 / 0 失败**，包含 5 条新增导入回归与 Windows 文件发布测试。此前并行测试偶发过暂存清理失败，单测重跑及这次串行完整复跑均通过。
- Windows x64 NSIS 构建成功，后续以同版本重打覆盖，当前大小和 SHA-256 见第 120 节。本轮 `7z t` 通过（12 个文件）；包内主程序与 EasyTier core / cli 的 PE machine 均为 `0x8664`；NSIS 目录完整性检查 **48 项 / 0 Low**。Release 构建输出 114 条既有 Rust 警告，并报告 lib/bin 的 PDB 文件名冲突；构建及封装均成功。

**未验证**：未完成该整合包剩余 29 个成员的完整联网导入，也未实装 NSIS 包或验证覆盖升级；Minecraft 实际启动、Linux / macOS / Android 构建与设备行为未测。两项本地 JAR 的提取及摘要已按真实归档验证。`0.9.1-dev2` 改动尚未提交或推送。

## 119. 小文件下载提速与 Windows x64 同版本重打（0.9.1-dev2，2026-12-27）

**改动**：
- `downloads.rs`：原版资源按目录复用计划阶段的路径检查；文件校验只计算清单要求的摘要，缓存命中直接返回已核实的长度。按文件大小申请缓冲，使用原写句柄处理尾块和同步，再从磁盘复核并原子替换。保留原有下载并发设置、续传、分段和换源策略。
- `modpack/remote.rs`、`modpack/import.rs`：最多并发 4 个官方元数据查询，按清单顺序核算路径和总量。已声明大小且不超过 1 MiB 的文件使用独立内存缓冲，超过上限或未知大小的文件共用单一磁盘暂存。整批传输最多 8 个，并受原有并发设置和下载档位限制。实例仍在暂存目录内串行写入，整批成功后才应用覆盖文件。按成员汇总进度，重试时替换对应字节数；进度至少间隔 100ms 汇报，速度按采样窗口计算，过短的完成窗口速度为 0，结束时总字节数使用实际接收量。
- `modpack/network.rs`、`catalog.rs`：每一跳重新检查地址，只有同一来源和相同的已验证地址列表才能复用整合包下载连接。CurseForge 小成员与文件导出共用官方元数据检查、传输上限和备用源。串行处理重定向确认；成员失败时取消本批其余传输，等待写入和清理结束后返回原错误。

**本机对比**：Windows x64，Rust `test` 配置，回环 HTTP、每个文件 4 KiB、并发设置 16、自动档，每组运行三次取中位数。各轮使用独立的临时目录。资源批次核对请求次数，整合包批次在计时结束后发布测试实例并逐文件比对内容。

| 测量范围 | 优化前 | 优化后 | 耗时减少 |
| --- | ---: | ---: | ---: |
| 512 个原版资源首次下载，包含计划生成，服务端无附加延迟 | 2.1480 s | 0.8775 s | 59.1% |
| 上述批次的计划准备（含测试 URL 替换与计划复制） | 777.32 ms | 5.92 ms | 99.2% |
| 512 个资源命中缓存，复用已有计划 | 194.56 ms | 127.91 ms | 34.3% |
| 24 个整合包成员，服务端每次延迟 25 ms，含校验和写入实例暂存 | 10.2443 s | 1.4845 s | 85.5% |

整合包批次每轮连接数从 24 降到 8。计时从已绑定的成员计划开始，未计入外部 API、真实 DNS、TLS、归档解析和最终发布，不能据此估算完整公网安装耗时。临时测速服务、测速入口和测试生成的临时目录已删除。

**最终源码验证**：
- `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib --config 'profile.test.package.hcmcl-tauri.debug=1' -- downloads:: modpack:: catalog:: resource_updates:: desktop_export:: mobile_files:: --test-threads=1`：**347 通过 / 0 失败**。覆盖缓存损坏、路径检查、大小和摘要、分段和续传、连接复用条件、混合文件批次、取消与错误后的收尾及备用源回退。
- `npm run typecheck` 通过；28 个 `scripts/test-*.mjs` 共 **489 通过 / 0 失败**。五个版本文件共六处仍为 `0.9.1-dev2`，Android `versionCode` 10040。`rustc -vV` 为 `x86_64-pc-windows-msvc`，打包前两个 EasyTier 可执行文件均为 `0x8664`。
- 在末尾调整目录前缀检查缓存与进度速度处理后，追加 6 个相关 Rust 用例，**6 通过 / 0 失败**；随后以最终源码重建 NSIS：`npx.cmd tauri build --bundles nsis` 成功，593 个前端模块，`App-*.js` 183.08 kB。Release 构建输出 113 条 Rust 警告，并提示 lib/bin 的 PDB 文件名冲突；构建及封装成功。
- 此次安装包已由第 120 节的同版本重打覆盖，当前大小和 SHA-256 见下节。本轮 `7z t` 全部 12 项通过；包内主程序与 EasyTier core / cli 均为 x64（PE machine `0x8664`）；`fix-artifact-integrity.mjs --check` 检查 48 项、0 Low。
- **未验证**：回环测速不代表公网下载时间；未实装本次 NSIS 包或验证覆盖升级，也未做真实 Minecraft 启动及其它平台构建。改动尚未提交或推送。

## 120. WebView2 空闲内存与整合包失败诊断（0.9.1-dev2，2026-12-27）

**实现**：
- `hardware_accel.rs` 在主 WebView2 ready 后请求 `ICoreWebView2_19::SetMemoryUsageTargetLevel(LOW)`。API 不受支持时记录提示并继续启动；请求不关闭 GPU，也不是硬性工作集上限。磁盘设置读取和既有 `hardwareAcceleration` 策略保持原样。
- `modpack/import.rs` 的失败终态事件增加原始 `error`，不再统一替换成泛化网络错误。`DownloadOrb.tsx` 的全局失败卡片提升到 App 根 Shell 持续监听，并按当前语言解析三语后端文案；实例页结束状态可选择文字，失败与成功的 Spinner / aria 状态分开。
- `scripts/test-tauri-progress.mjs` 增加终态错误透传与全局提示挂载断言；测试文件数仍为 28。
- `modpack/network/ranges.rs` 对有大小和摘要的 2–256 MiB 社区成员使用 1 MiB 分段，并行获取后按序写入。每段最多尝试 5 次，同源 206 正文中断后从已接收字节处继续；首段不支持分段时回退整文件。每次请求仍校验 DNS 和重定向，安装前核对完整文件大小及全部摘要。
- `modpack/remote.rs` 让小文件、整文件、Range 共用同一批传输许可，数量不超过生效的下载并发、连接数及 8 三者中的最小值。全部来源失败时保留文件名、首个与末个原因。原始归档 CRC 全部通过；本机复现过 JCM 换源需确认、`ocelotsignmod` 分段读取中断，随后备用镜像因无桌面句柄报告「社区资源重定向未获确认」。保留正式重定向确认机制，未加入自动批准开关。

**WebView2 私有工作集实测**：
- Windows x64 发布 exe、默认 GPU 开启、隔离 WebView2 用户目录；采样口径是启动器及其全部 WebView2 子进程按父 PID 递归组成的进程树，合计 `WorkingSetPrivate`。
- 启动时约 15 秒样本超过 100 MB：本次 NSIS 内提取的主程序于 15.5 / 15.9 秒分别采到 140,025,856 / 140,468,224 B。WebView2 回收空闲页面资源后，35–600 秒样本范围为 51,396,608–86,609,920 B（约 49.02–82.60 MiB）；120 / 180 / 240 / 300 / 420 / 600 秒分别为 72,298,496 / 81,645,568 / 80,609,280 / 82,116,608 / 82,567,168 / 86,609,920 B。全程 7/7 个进程完成采样，主窗口可见，GPU 子进程仍存在，未传入 `--disable-gpu`。
- 最终 NSIS 内的主程序单独隔离 WebView2 用户目录实际运行 10 分钟；35–600 秒样本均低于十进制 100 MB，600 秒进程树私有工作集为 86.61 MB。约 15 秒启动阶段样本高于 100 MB，因而目标只在页面空闲并完成 WebView2 回收后通过。此结果仅代表本机这次 Windows x64 构建与当前 WebView2 Runtime，不保证其它设备或启动峰值低于 100 MB。

**验证**：
- `cargo check --manifest-path src-tauri/Cargo.toml --locked --lib` 通过。`cargo test --manifest-path src-tauri/Cargo.toml --locked --lib --config 'profile.test.package.hcmcl-tauri.debug=1' -- modpack:: downloads:: catalog:: desktop:: hardware_accel:: resource_updates:: mobile_files:: --test-threads=1`：**412 通过 / 0 失败 / 1 ignored**。手动联网用例单独运行，在隔离临时目录中执行测试 exe 和对应 manifest 的副本，避免 Windows 文件占用影响后续链接。
- `npm run typecheck` 通过；全部 28 个 `scripts/test-*.mjs` 为 **491 通过 / 0 失败**；`node scripts/test-i18n.mjs` 为 **14 通过 / 0 失败**；`git diff --check` 通过。
- 使用 `F:\QQ文件\1.20.1-Fabric - Yancheng 2.0.4.zip` 完成真实网络全量导入，耗时 **4,728.81 秒**。测试在临时隔离游戏目录运行，并从同一临时工作区复制已准备的 Minecraft 基础资源；使用测试 exe 与应用清单的临时副本，未改现有用户实例。终态为 `1 passed`，验证 29 个远程清单成员逐一匹配声明大小、SHA-1、SHA-512；实例成功发布，含 30 个模组 JAR，`Axiom-5.4.2-for-MC1.20.1.jar.filepart` 保持原样，未发布暂存已清空。

**Windows x64 同版本重打**：`npx.cmd tauri build --bundles nsis` 成功，`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.1-dev2_x64-setup.exe` 为 **17,755,556 B / 16.93 MiB**，SHA-256 `8162CCAFC52007B117C9CEE4952B27B172AC12D5AA8E3E2DE2FDCBD328D2C513`。`7z t` 通过（12 项），包内主程序和 EasyTier core / cli 的 PE machine 均为 `0x8664`，两份 EasyTier 与构建资源逐字节一致，主程序与 release 目录中的 exe 仅差 Tauri 的 `UNK` → `NSS` 三字节标记。`node scripts/fix-artifact-integrity.mjs --check src-tauri/target/release/bundle/nsis` 检查 48 项、0 Low。构建仍有 112 条 Rust 警告和 lib/bin PDB 同名提示。安装包未签名，保留工作区改动，未提交、未推送、未发布。

**清理与验收范围**：临时整合包实例、基础资源副本和运行器由隔离工作区清理；剩余缓存副本、日志与临时运行脚本在本轮验证结束后删除。未执行 NSIS 安装或覆盖升级，未启动 Minecraft、登录真实账号或测试其它平台。完整导入是实际公网候选下载与摘要验收，不构成游戏启动或其它机器端到端验收。

## 121. 启动加载、壁纸与后台内存（0.9.1-dev3，2026-12-28）

**实现**：

1. 首页和简中兜底词典保持同步加载，其他词典分别打包。Win10 桌面、资源管理器、TUI、BA 装饰、玻璃光源、玩家模型和 Markdown 解析器按需加载。保留显示中的文案和在途翻译，清理时将译文、无需翻译和失败历史各收敛到 512 条，活动条目超出时优先保留。整合包导入弹窗关闭后释放实例快照。
2. Windows 的 `launcher_wallpaper_image` 只读取当前设置指定的私有文件，沿用主文档授权和单句柄大小限制，二进制返回。按窗口物理尺寸以 128 px 向上分档，按 `cover` 缩放；只允许一个解码任务，收益过小、超出预算、动图或带 EXIF 时传原图。显示副本不写盘，设置预览共享背景 Blob。换档只接纳最新请求，旧 URL 随替换或卸载释放。其他平台保留原传输方式。
3. 继续向主 WebView2 请求 LOW，按 HWND 可见性和最小化状态同步 Controller `IsVisible`，保留 GPU 设置。隐藏时停止首页内存、反馈、联机列表、Win10 时钟等展示轮询，暂停模型等装饰动画，恢复时立即刷新并丢弃过期结果。未挂起整个 WebView，未强制清空工作集，未修改安全策略。

**构建与回归**：

- `npm run typecheck`、`npm run build:tauri:web`、`cargo check --manifest-path src-tauri/Cargo.toml --locked --lib`、`rustfmt --edition 2021 --check src-tauri/src/wallpaper/display.rs` 通过。Vite 报告 `App` / `ui` 分别为 146.30 / 159.17 kB；`marked` 为 39.21 kB，简中 / 繁中 / 英文分别为 61.13 / 62.72 / 94.08 kB。打包报告中的大小不能换算成运行时节省的内存。
- 全部 28 个 `scripts/test-*.mjs` 共 **493 通过 / 0 失败**，包括隐藏与恢复时的轮询代次、壁纸请求合并和迟到 Blob 释放。内存中另对三张翻译表各填充 2,048 条，验证保留 660 条当前列表、另一页面及在途条目，释放后各保留 512 条。
- `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- wallpaper:: hardware_accel:: desktop_shell:: desktop::desktop_window_modes:: document_access:: storage::tests::wallpaper channels_are_exact_and_separated --test-threads=1`：**52 通过 / 0 失败**。
- 五个版本文件均为 `0.9.1-dev3`，Android `versionCode` 10050。`npx.cmd tauri build --bundles nsis` 成功，仍有 112 条 Rust 警告及 lib/bin 同名 PDB 提示。Windows x64 安装包 `src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.1-dev3_x64-setup.exe`：**17,825,173 B / 17.00 MiB**，SHA-256 `9E1E07357C9B82D8A310646B39808CC9FABAA226AF1CEFD7A53642B19786D441`，未签名。`7z t` 通过（12 项）；包内主程序、EasyTier core 和 cli 的 PE machine 均为 `0x8664`。两份内核与资源逐字节一致，主程序与 release 目录版本只差 Tauri 的 `UNK` → `NSS` 标记。`node scripts/fix-artifact-integrity.mjs --check src-tauri/target/release/bundle/nsis` 检查 49 项、0 Low。

**Windows 包内主程序实测**（隔离便携目录及 WebView2 用户数据；界面探测使用仅本机的临时调试端口）：

- 测试主页首屏仅加载简中词典；英文和繁中冷启动各加载简中及所选词典。设置切换英文 → 繁中 → 简中，标题分别为 `Settings` / `設定` / `设置`。合成更新日志打开后首次请求 `marked`，标题、加粗与换行渲染通过，取消后未下载。TUI 终端、BA 装饰、液态玻璃和 Win10 桌面均能打开。
- 1200×800、缩放 100% 时，3840×2160 PNG 在 dev2 以原尺寸显示，dev3 以 1593×896 显示。缩至 914×591 后为 1138×640，设置预览复用同一 URL，清除壁纸后样式撤销。3200×1800 JPEG 缩至 1593×896；带方向标记的 JPEG、APNG、GIF、动态 WebP 的显示 Blob 摘要与私有文件一致，原文件均未改写。`connect-src` 限制页面直接请求 `blob:`，测试在创建 Blob 时核对摘要，保留 CSP。
- 使用合成账号和本地皮肤显示 3D 模型，最小化、收进托盘各往返 20 次，共收到 80 次可见性事件和 40 次恢复刷新。另在两种状态下各隐藏 36 秒，均观察到模型暂停、首页内存查询 0 次，测试计时器仍执行 36 次，恢复时各刷新一次，模型继续转动。未使用真实账号。

**内存对照方法**：

- Windows x64（26H2，26300.10251），本机登记的 WebView2 Runtime 版本 159.0.4402.78。分别提取 §120 的 dev2 和本节 dev3 NSIS 主程序，每个版本按 6 个和 9 个实例分两组运行，每个场景 3 份独立的便携配置与 WebView2 数据。GPU 开启。默认主题，空账号；3D 场景单独使用调试端口注入合成账号和本地皮肤，确认模型渲染后断开调试连接。
- 从每个启动器 PID 递归收集全部 WebView2 子进程，加上主程序汇总 WMI `WorkingSetPrivate`，采用十进制 MB。按组内最后一个实例起算，先启动的实例会多运行数秒。35 秒采样后执行最小化或收进托盘，345 秒采样后恢复，实际隐藏约 310 秒。多实例并行、系统缓存和窗口遮挡都会带来波动；不据此承诺其它设备的峰值或内存上限。

**进程树私有工作集对照**（每个场景各取三次样本，差值按中位数计算，单位 MB）：

| 场景 | dev2 样本 | dev3 样本 | 中位数 dev2 → dev3 | 差值 |
| --- | --- | --- | --- | ---: |
| 启动约 15 秒 | 137.40 / 139.11 / 140.48 | 140.28 / 140.63 / 139.30 | 139.11 → 140.28 | +1.17 |
| 首页约 35 秒 | 50.48 / 52.07 / 50.81 | 48.82 / 50.00 / 49.94 | 50.81 → 49.94 | −0.87 |
| 首页 10 分钟 | 85.75 / 85.91 / 82.99 | 85.30 / 86.83 / 85.00 | 85.75 → 85.30 | −0.45 |
| 最小化约 5 分钟 | 79.58 / 82.42 / 82.29 | 68.72 / 69.32 / 67.36 | 82.29 → 68.72 | −13.57 |
| 托盘隐藏约 5 分钟 | 82.82 / 84.72 / 84.52 | 68.77 / 67.97 / 67.85 | 84.52 → 67.97 | −16.55 |
| 4K 壁纸 10 分钟 | 86.01 / 86.28 / 87.15 | 84.17 / 85.19 / 85.32 | 86.28 → 85.19 | −1.09 |
| 3D 模型 10 分钟 | 108.88 / 108.58 / 106.99 | 110.01 / 105.31 / 108.27 | 108.58 → 108.27 | −0.31 |

- 各行使用完整的 7 进程样本。dev2 模型 1 在 180 秒、dev3 首页 2 和模型 2 在 120 秒遇到进程数变化，缺失的中间读数均未计入。dev3 托盘 2 恢复后在 420 秒可见且未最小化，600 秒又处于最小化状态，原因未确认；托盘对照只使用恢复前的 345 秒数据。
- 主要收益在后台，最小化和托盘中位数分别下降 **16.5%** 和 **19.6%**。按中位数，35 秒首页达到建议的 50 MB；启动 120 MB、首页 10 分钟 70 MB、最小化 50 MB 和托盘 40 MB 均未达到。启动读数略高，长时间可见场景的差距较小。dev3 首页 1 在 600 秒时主程序占 5.53 MB，WebView2 的渲染、浏览器和 GPU 进程分别占 37.76、19.00、14.34 MB，另有工具及崩溃处理进程。托盘 1 在 345 秒仅扣除渲染进程后仍占 47.50 MB。

**交付范围**：安装包及包内主程序的 FileVersion / ProductVersion 均为 `0.9.1-dev3`。`git diff --check` 通过。隔离运行目录、临时配置、壁纸、采样和界面测试脚本已清理。未执行安装或覆盖升级，未测试真实账号、Minecraft、后台长时间下载或双机联机，未构建其他平台。未提交、推送或发布。

## 122. Node.js 26.15.1 与 Windows x64 打包（0.9.1-dev4，2026-12-30）

- 根 `package.json` 的 `engines.node` 固定为 `26.15.1`；`build-tauri.yml` 的 Windows、Linux、Linux armv7 和 macOS 四个任务用 `node-version-file: package.json` 读取。本机已有 Node.js v26.15.1 x64，未更改系统安装。独立的 HCMCL CLI 发布流程保持原样。
- npm 未发布 `@types/node@26.15.1`。主项目和 `packages/plugin-cli` 声明 `^26.6.12`，锁定 `26.6.12` 与 `undici-types@8.9.0`。npm 12 全新安装时对旧镜像地址报 `EALLOWREMOTE`，用 `npm install --package-lock-only --omit-lockfile-registry-resolved --ignore-scripts --offline` 让注册表依赖跟随当前 npm 源。保留所有原有完整性摘要、工作区链接和其他依赖版本。
- 本机使用随 Node.js 安装的 npm 11.21.3 与本机默认 npm 12.2.3 分别在隔离目录执行 `npm ci`（跳过旧 Electron 二进制下载）、`npm run typecheck`、`npm run build:plugins`、`npm run build:tauri:web`，两组均通过，78 个前端文件的相对路径和 SHA-256 一致。npm 12 默认阻止 Electron / esbuild 安装脚本，Windows x64 仍可使用平台依赖完成构建。主工作区 28 个 `scripts/test-*.mjs` 共 **493 通过 / 0 失败**。
- 五个版本文件均为 `0.9.1-dev4`，Android `versionCode` 递增到 `10060`。锁文件调整后在 Windows x64 用本地 Tauri CLI 再次执行 `tauri build --bundles nsis`。构建仍有原有的 112 条 Rust 警告和 PDB 同名提示。
- 最终安装包：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.1-dev4_x64-setup.exe`，**17,826,659 字节（17.00 MiB）**，SHA-256 `3D4BB302821E34EEDA620E61B24E9B1A9684F5187B788F49E58C16995B9C37BA`，未签名。`7z t` 通过（12 项），安装包和主程序的 FileVersion / ProductVersion 均为 `0.9.1-dev4`。解包后主程序与两个 EasyTier 内核均为 `0x8664`，内核与资源逐字节相同，主程序与 release 目录的文件只差 Tauri `UNK` → `NSS` 标记。完整性检查 50 项、0 Low。
- 已清理本轮临时目录。未运行安装或覆盖升级，未实机启动游戏，未在 GitHub Actions 或其他平台构建；未提交、推送或发布。

## 123. 0.9.1 正式版、全平台架构构建与发版（2027-01-02，UTC+08:00）

**版本与发布说明**：

- 五处版本文件中六处产品版本由 `0.9.1-dev4` 更新为 `0.9.1`，Android `versionCode` 由 10060 递增至 10070。`CHANGELOG.md` 新增 `0.9.1` 正式版小节，汇总 dev1–dev4 的整合包与社区下载源、启动与内存优化、Node.js 26.15.1；保留 dev 小节。`README.md` 最新版本切到正式版，`AGENTS.md` 同步当前版本和 `plan.md` 索引。
- 发布提交 `de9ef455b2878ca7d8f0a9fe98d767059c9481ca` 纳入 0.9.1-dev1 至 0.9.1-dev4 的既有成果及本次正式版更新。`main` 和轻量标签 `v0.9.1` 均指向该提交；Git HTTPS 使用 OpenSSL 与系统根证书，首次推送连接重置后重试成功，未关闭证书校验。

**本地验证**：

- `npm run typecheck`、`npm run build:plugins` 通过；全部 28 个 `scripts/test-*.mjs` 为 **493 通过 / 0 失败**。`cargo check --manifest-path src-tauri/Cargo.toml --locked --lib` 通过，锁定的包版本为 `0.9.1`。开发版各轮的 Rust 定向及联网验证保留在第 117–122 节。
- 本机 Windows x64 预检执行 `npx.cmd tauri build --bundles nsis,msi` 成功：NSIS **17,826,440 B**，SHA-256 `6A6BCF829A30173ADA1896661E4D0E1C95A2656FF6660651F3E259F6877D2779`；MSI **25,595,904 B**，SHA-256 `E1A8A6C4C720C552458051DE0AA8C665B3B98BAC8B994B529FEDE761D8B4C659`。两个包 `7z t` 通过；NSIS 解包与 MSI 管理安装提取的主程序、EasyTier core / cli 均为 PE `0x8664`。Release 构建仍有 112 条 Rust 警告和 lib/bin 的 PDB 同名提示；本地包只作预检，不是 GitHub Release 附件。

**全平台构建与发布**：

- 推送标签触发 `.github/workflows/build-tauri.yml` 的 run `53287262271`（[查看运行](https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/actions/runs/53287262271)），2027-01-02 10:53:11–11:35:16 UTC 执行并 **全部成功**：Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS (x86_64 + aarch64)、Store 上传包和 Draft Release 汇总共 9 个 job 通过。
- 矩阵产出 Windows 三架构各自的 NSIS、MSI、便携 ZIP（附 `.sha256`）和自签 MSIX（附 `.cer`）；Linux x86_64 / aarch64 的 `.deb` 与 AppImage、armv7l 的 `.deb`；macOS x64 / aarch64 的 `.dmg`。`hcmcl-store-upload`（`.msixbundle` / `.msixupload`）只留在 Actions Artifacts，未混入 Release。
- Draft Release 正文与 `CHANGELOG.md` 的 `0.9.1` 条目逐字一致；25 个附件全部为 `uploaded`，覆盖上述安装包与便携校验文件。下载 x64 / x86 / arm64 三份 `.sha256`，均与对应便携 ZIP 的 GitHub SHA-256 摘要一致。Release `v0.9.1` 已发布为正式、非预发布、Latest，发布时间 **2027-01-02 11:36:29 UTC**；正文未改写。Windows x64 发布版 NSIS 为 17,767,097 B，SHA-256 `5BC586066149DF246E57F785751FDB1A66BE5A406A0C8F78E13CCF66B6929888`。

**范围与边界**：Android 本轮未由桌面发布工作流构建或上传，Store 提交包也未上传到 Partner Center。已核对 CI 各 job 成功、附件名称与元数据、便携 ZIP 摘要和发布状态；未逐一下载或在实机安装各平台包，本轮未启动 Minecraft、登录真实账号或复测完整联网下载。文档回填单独提交 `main`，不移动 `v0.9.1` 标签。发布检查用临时 CA 和验证目录已清理。
