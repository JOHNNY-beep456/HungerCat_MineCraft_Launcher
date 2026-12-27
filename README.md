# HungerCat MineCraft Launcher

基于 **Tauri v2 + Rust + React** 的 Minecraft Java 版启动器，覆盖 **Windows / macOS / Linux / Android**，界面采用 Apple Design 风格，微软登录使用免申请的 OAuth 设备代码流。安装包与更新日志以 [Releases](https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/releases) 为准。

## 功能特性

服务端公开页面与管理后台采用与启动器默认主题一致的样式：实色表面、细描边、`#0a84ff` 主色与 12/24px 圆角，不使用玻璃模糊和投影。

| 模块 | 说明 |
| --- | --- |
| 🪟 多平台 | Tauri v2 + Rust 内核，输出 Windows `NSIS` / `MSI` / 便携 ZIP / `MSIX`、Linux `deb` / `AppImage`、macOS `dmg`；Android 支持进程内 JVM 启动与触控布局 |
| 🎨 多主题 | 默认毛玻璃、液态玻璃、模糊玻璃、3D 云母、Material Design 3、GitHub、WinUI 2 / 3、我的世界（Java 版）、BA 主题（蔚蓝档案）、TUI、Win10 桌面；「PCL2 主题」已移除 |
| 🔐 账号登录 | 微软设备代码流、Yggdrasil 外置登录（LittleSkin 等）、离线登录；支持 PCL2 / HMCL / 官方启动器 / Modrinth App 账号导入 |
| 👤 账号管理 | 多账号、皮肤 / 披风展示、令牌自动刷新与账号切换 |
| 💾 内存管理 | 首页分段显示系统已用、游戏预留与分配后剩余内存；支持自动分配、拖动和键盘微调 |
| 📦 版本管理 | Mojang 版本清单、版本列表 / 搜索 / 筛选、正式版与快照；Fabric / Quilt / Forge / NeoForge 安装 |
| ⬇️ 下载引擎 | 资源 / 库文件并发下载、SHA1 校验、断点跳过、BMCLAPI 国内镜像切换 |
| ☕ Java 运行时 | 自动检测（`JAVA_HOME` / 常见安装目录）、按版本主版本号匹配、Adoptium 自动安装 |
| 🚀 启动引擎 | 自动构建 JVM 参数、子进程启动、实时日志、版本隔离、窗口尺寸控制 |
| 🛠 内容管理 | Modrinth / CurseForge 模组检索与安装、资源包 / 光影管理、整合包导入导出与更新检查 |
| 🧩 桌面插件 | [CE 插件 API v1](docs/plugin-development.md)、插件市场与本地 `.hcmplug` 安装、逐项授权、插件首页、内置页面管理和导航排序 |
| 🎒 其他 | 自定义主页与 SDK、多账号联机 / 局域网发现 / 聊天 / 浮层弹幕、AI 助手、网易云歌词 HUD、反馈与自动更新 |

## 技术栈

- **桌面框架**：Tauri v2（Rust 后端 + 系统 WebView 前端）
- **构建**：Vite 5 + TypeScript（`vite.tauri.config.mts`）
- **界面**：React 18 + Tailwind CSS 4 + `motion`，主样式集中在 `src/renderer/src/index.css`
- **打包**：Tauri Bundler（NSIS / MSI / deb / AppImage / dmg）+ Gradle（Android）
- **移动端**：进程内 JVM（JNI）+ LWJGL for Android + 自研 Kotlin 触控层（`HCMCL PE/`）
- **认证 / 头像**：Yggdrasil API + authlib-injector；LittleSkin 头像接口

## 最新版本：0.9.0（正式版）

- 桌面版合并 CE 插件系统，可从插件市场或本地 `.hcmplug` 安装；新装和更新的插件默认关闭，逐项确认权限和网络来源后才会启用。
- 支持插件私有存储、市场更新、插件首页和内置页面导航管理；提供 `window.hcm` 插件 SDK 与清单 / 打包 CLI。
- 首页内存条分段显示系统已用、游戏预留和剩余内存，拖动时实时显示预留量。统一各页滑块样式，改善玻璃主题的反光效果。
- 修复 AI HUD 与移动日志窗口布局，支持透明桌面浮层、移动屏幕安全区和更大的触控区域。

## 说明

- 本项目以 **GPL-3.0-or-later** 授权；Electron 旧版已归档到 `HCMCL_old/`（仅本地保留、不入库）。
- 主题素材（BA 角色图、我的世界纹理与像素字体）版权及许可证见 `src/renderer/src/assets/ba/SOURCES.md` 与 `src/renderer/src/assets/minecraft/SOURCES.md`，不属 GPL 范围。
