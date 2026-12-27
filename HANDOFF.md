# HANDOFF — 0.9.0 全平台正式发布

> 更新时间：2026-12-27
> 当前版本：`0.9.0`（Android `versionCode` 10020；Android 包不属于本轮 CI 矩阵）
> 工作区状态：主版 `42d99d0` 和 `v0.9.0` 已推送；[Actions 52078028891](https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/actions/runs/52078028891) 正在构建。CE 独立仓库未修改。

## 1. 当前总目标与验收标准

将主版升至 `0.9.0`，为 8 个桌面架构目标构建并发布正式 GitHub Release。28 个脚本 489/0，类型检查、插件包构建、Rust 定向测试以及本机 Windows x64 NSIS / MSI 均通过。待核对全部 25 个附件后发布。

## 2. 已完成改动清单

### 2.1 插件后端与安全（`plan.md` §114）

- `src-tauri/src/plugins.rs`：主文档专用 14 个 `plugins:*` 操作、`plugins:changed` 事件、串行文件任务、生命周期 Gate 请求票、文件选择器授权校验、三语错误映射与市场分派。`plugins:remove` 接收 `(id, revision, keepData)`，注册表核对修订号后才删除。
- `src-tauri/src/plugins/{registry,manifest,market,assets}.rs`：注册表校验、原子落盘、ZIP 安全解包、清单与权限校验、512 KiB 私有 JSON 存储与配额、固定市场客户端（HTTPS，回环测试例外；大小 / SHA-256 / ID / 版本校验）、单次文档帧票据、资源协议、SDK 注入与 CSP。
- `src-tauri/src/lib.rs`、`src-tauri/src/homepage/protocol.rs`、`src-tauri/tauri.conf.json`：注册 `hcmplug` 协议与状态、分派插件通道、主窗关闭清理帧、WebView2 子框架导航保护；主窗口 CSP 的 `frame-src` 加入 `hcmplug: http://hcmplug.localhost`。
- `src-tauri/Cargo.toml`、`Cargo.lock`：新增 `percent-encoding`、`semver`；主版版本升到 `0.9.0`。

### 2.2 前端插件宿主与导航

- `src/shared/types.ts`、`src/tauri/{bridge,types,transport}.ts`：共享插件 API 类型与 14 个通道；插件响应原始值不做三语文案改写（避免污染清单和私有 JSON）。
- `src/renderer/src/plugins/`：`provider.tsx`（注册表刷新、导航合并、排序 / 首页持久化、批量禁用）、`capabilities.ts`（白名单能力分发）、`sandbox.tsx`（`sandbox="allow-scripts"` iframe、票据、`MessageChannel`、消息配额与超时）、`consent.tsx`（权限勾选与 `PluginDialog`）、`manager/PluginManagerPage.tsx`、`manager/PluginMarketPage.tsx`。
- `src/renderer/src/builtin-plugins/{index,routes}.tsx`：内置页面注册表、可见性过滤、受保护入口、懒加载路由；`src/renderer/src/pages/router.tsx` 统一处理受保护入口、插件管理与外部页面。
- `src/renderer/src/{App,components/Sidebar,components/CommandConsole,components/Win10Desktop}.tsx`：侧栏、横向导航、TUI、Win10 桌面共用 `usePluginNav()`，禁用页面自动回落 / 关闭窗口。
- `src/renderer/src/i18n/locales/{zh-CN,zh-TW,en}/plugins.json`：各 75 键，键与占位符一致。
- `src/renderer/index.html`：玻璃滤镜 SVG 的定位移入已获准 `<style>`，尺寸改用 `width="0" height="0"` 属性，消除 WebView2 nonce CSP 对行内样式的拦截。
- 修复 `window.confirm()`：Tauri 将其替换为异步原生调用，已移除插件管理页中的 `window.confirm`，改用应用内 `<dialog>`；测试脚本的旧确认逻辑不再适用。

### 2.3 开发包与文档

- `packages/{plugin-manifest,plugin-sdk,plugin-cli}`：清单校验库、`window.hcm` SDK（`sdk.js`）、`init / validate / pack` 命令行工具；根 `package.json` 配置 workspaces、`build:plugins` 与 `plugin` 脚本，主产品当前为 `0.9.0`。
- `README.md`、`CHANGELOG.md`、`docs/README.md`、`docs/plugin-development.md`：功能说明、版本更新日志、Tauri 开发文档与插件指南。
- `plan.md` §114–116：插件合并、dev2 修复、正式版验证、全平台发布矩阵与未验证边界。
- `HANDOFF.md`：本文件。

### 2.4 包含在同一工作区的上一轮改动

以下 `0.8.10-dev1` 改动仍未提交，保留在本次工作区中，不要覆盖或回退：
- 玻璃主题动态反光：`LiquidGlassLight.tsx`、`liquid-glass-light.ts`、`index.css`、`App.tsx`、`ui.tsx`、`scripts/test-liquid-glass-light.mjs`。
- 首页内存条与主题滑块：`HomePage.tsx`、`index.css`、`liquid-glass-light.ts`、`ui.tsx`、三语 `home.json`、`scripts/test-theme-sliders.mjs`，以及 `plan.md` §112–113。
- 版本号现为 `0.9.0`，Android `versionCode` 为 10020。

### 2.5 dev2 修复

- `src/renderer/src/index.css`：补齐 `.hc-mobile-debug` 原生全屏日志模态层与 `.hc-tauri-ai-hud` 卡片布局、安全区、窄屏、文本裁剪和减少动效规则。
- `scripts/test-tauri-ai-hud.mjs`：入口 VM 补充真实入口访问的 `documentElement`、时钟与启动检查模块。
- `scripts/test-tauri-homepage.mjs`、`scripts/test-tauri-log-forwarding.mjs`、`scripts/test-tauri-progress.mjs`：加载真实 `src/shared/backend-text.ts`，覆盖错误本地化和原始业务值处理；同步插件通道、导入来源参数等断言。
- `scripts/test-tauri-android-launcher.mjs`：核对通用 Android、arm64、x86 三种构建准备命令。
- `AGENTS.md`、`README.md`、`CHANGELOG.md`、`docs/README.md`、`plan.md`：记录版本与验证结果。

## 3. 已运行验证与真实结果

### 3.1 静态与专项检查

- `npm run build:plugins`：通过。
- `npm run typecheck`：通过（0 错误）。
- `npm run build:tauri:web`：随最终 NSIS 构建通过；`App-*.js` 183.08 kB。
- `node scripts/test-i18n.mjs`：14 通过 / 0 失败；`test-tauri-ai-chat.mjs`：3 / 0；`test-theme-sliders.mjs`：70 / 0；`test-liquid-glass-light.mjs`：43 / 0。
- `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- plugins:: channels_are_exact_and_separated homepage::protocol::`：**13 通过 / 0 失败**。覆盖清单、ZIP 穿越 / 符号链接、安装更新存储删除与修订号核对、帧票据、主页协议、回环 HTTP 市场下载 / 更新筛选、241 通道总数（238 公开）。
- CLI 实测创建、校验并打包示例插件 1.0.0 / 1.1.0；15 个无效清单拒绝案例与 CE v1 网络权限兼容写法通过。
- 三语 `plugins.json` 各 75 键，导航键与占位符一致。
- `rustfmt --edition 2021 --check src-tauri/src/plugins.rs` 通过。

### 3.2 全量脚本测试

28 个 `scripts/test-*.mjs`：**28 个通过，489 通过 / 0 失败**。修复前 34 条失败均已在本轮复跑通过：
- `test-tauri-ai-hud.mjs`：25 / 0
- `test-tauri-android-launcher.mjs`：12 / 0
- `test-tauri-homepage.mjs`：23 / 0
- `test-tauri-log-forwarding.mjs`：27 / 0
- `test-tauri-mobile-debug-host.mjs`：23 / 0
- `test-tauri-progress.mjs`：13 / 0

### 3.3 dev1 Windows WebView2 实机验证（历史结果）

从**最终 NSIS 安装包**解出的 `hcmcl-tauri.exe` 在独立便携目录、独立 WebView2 159 数据目录、空账号下运行（普通窗口 1200×800；Win10 桌面全屏 2560×1440）：

- 本地模式拒绝市场；内置页启停和排序正常。
- 原生文件选择安装示例 1.0.0 后保持禁用；逐项勾选授权后启用；更新 1.1.0 后默认禁用并要求重新确认三项权限。
- 外部页面 `sandbox="allow-scripts"`、SDK 初始化、未授权能力拒绝、私有 JSON 写入 / 读取 / 删除和嵌套数据往返通过；`version` 显示 `0.9.0-dev1`。
- 插件首页和导航顺序在重启后保留。
- 「禁用全部外部插件」与「卸载」的取消、Esc、确认三条路径通过；取消 / Esc 不改变插件状态或首页。卸载后 `plugins/data/org.example.sample.json` 保留。
- 横向导航顺序、Win10 桌面图标顺序与双击打开插件管理页、TUI `page` / `page _plugins` / `gui`、繁体中文管理器标题均通过。
- 最终一轮无 `Runtime.exceptionThrown`、无 CSP 违规日志。
- 普通模式请求线上市场返回 `{ total: 0, count: 0 }`，市场页显示无插件。
- 测试脚本、解包文件、隔离配置均位于 `.local/hc-090-check/`，验证结束后已删除；无遗留 `hcmcl-tauri` 进程。

### 3.4 dev2 最终安装包

- 文件：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.0-dev2_x64-setup.exe`
- 大小：**17,690,161 字节（16.87 MiB）**
- SHA-256：`558F50164DBCB8586720B22861D36BBABC45DB5C39F015E4A7A16114FFC27218`
- 签名：`NotSigned`
- `7z t`：通过（12 个文件）。
- 包内 `hcmcl-tauri.exe`、`easytier-core.exe`、`easytier-cli.exe` PE machine 均为 `0x8664`；`uninstall.exe` 为 `0x014c`。
- `node scripts/fix-artifact-integrity.mjs --check src-tauri/target/release/bundle/nsis`：45 个对象 / 0 Low。
- 7-Zip 列出 12 个文件并验证通过；安装包内主程序和 EasyTier `core/cli` PE machine 均为 `0x8664`，卸载器为 `0x014c`。
- 产品版本五处一致为 `0.9.0-dev2`：`package.json`、`package-lock.json` 两处、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`；Android `versionCode` 10010。
- Cargo 构建报告 115 条警告，并有 bin / lib 共用 `hcmcl_tauri.pdb` 名称的 collision warning；未逐条清理，打包成功。

### 3.5 0.9.0 正式版本机 Windows 包

- NSIS：`src-tauri/target/release/bundle/nsis/HungerCat MineCraft Launcher_0.9.0_x64-setup.exe`，17,688,141 字节，SHA-256 `0EBCB09C9FE0673F42551CA416867905B7B18DF77131731CE75FECF27481AED2`。
- MSI：`src-tauri/target/release/bundle/msi/HungerCat MineCraft Launcher_0.9.0_x64_en-US.msi`，25,456,640 字节，SHA-256 `5EA9D94BEB6F34AE7D9D55A7ABA88EB3D530AD4B75164D1A6287BA0C94ACB7B8`。
- 两者均通过 `7z t`；NSIS / MSI 完整性分别为 46 / 5 项，0 Low。
- 解包 NSIS 与 `msiexec /a` 管理提取 MSI 后，主程序 / EasyTier core / cli 的 PE machine 均为 x64。两个包内 EasyTier 哈希相同；主程序大小与版本相同但哈希不同，二进制对比显示 `.rdata` 仅两字节不同，原因未确定，不要记成二进制完全一致。

## 4. 未完成事项与下一步第一条指令

代码与本机 x64 验证已完成；`main` 与 `v0.9.0` 已原子推送。

1. 用 `gh run view 52078028891` 查 Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS x86_64 / aarch64 和草稿汇总作业。若缺项，先诊断并重跑。
2. 检查 25 项附件、SHA-256、正文和标签，确认后发布为正式 Latest Release。
3. 发布结果回填 `plan.md` §116 并单独推送文档提交，保留 `v0.9.0` 指向 `42d99d0`。

## 5. 关键约束与已排雷结论

- **发布范围**：用户已明确要求提交、推送并发布当前 0.9.0 工作区；CE 独立仓库不在父仓库提交范围。
- **插件安全边界**：iframe 只用 `sandbox="allow-scripts"`；不能暴露 `window.api` 或通用转发通道；清单与私有 JSON 不走 `resolveBackendValue`；`net:origins:` 兼容写法解析时并入 `network.origins`；授权、打开页面、存储请求、卸载和首页选择都绑定 `revision`；本地模式禁用市场与插件外部网络。
- **不要恢复 `window.confirm()`**：Tauri 下它是异步函数且主窗未开放对应原生对话框能力；插件管理器必须继续用 `PluginDialog`。
- **不要把 SVG 行内 `style` 加回 `index.html`**：Tauri nonce 生效后 `'unsafe-inline'` 无法放行 style 属性；保留 `width="0" height="0"` 与 `<style>` 中的 `#hc-liquid-glass-defs`，不要放宽 CSP。
- **Windows 打包**：执行 `tauri build` 前清空 `NODE_OPTIONS`（`$env:NODE_OPTIONS = ''; npx.cmd tauri build --bundles nsis`），否则回收站垫片可能让 vite 清空 `out/tauri` 超时。
- **专项测试依赖**：VM 测试中的 `native-invoke.ts` 与 `transport.ts` 均加载真实 `@shared/backend-text`；否则成功响应路径缺少 `resolveBackendValue`。插件调用 / 事件分别为 14 项 / 1 项，内部投影单独计入固定通道表。
- **Android 发布边界**：本轮仅推进 Android `versionCode` 到 10020；tag 工作流没有 Android job，不能把桌面全平台 Release 说成已构建 APK。
- **验证命令**：
  ```bash
  npm.cmd run build:plugins
  npm.cmd run typecheck
  node scripts/test-i18n.mjs
  cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- plugins:: channels_are_exact_and_separated homepage::protocol::
  ```
- **未验证边界（不可宣称已验收）**：全平台 CI 矩阵与 Release 附件尚未生成；本次 0.9.0 x64 包未实际安装 / 覆盖升级 / 卸载；Android APK 本轮不构建；真实账号与游戏启动、线上市场插件端到端下载 / 更新（当前线上为空）、macOS / Linux 实机、旧版 WebView2、多 DPI 和真实用户数据迁移。
