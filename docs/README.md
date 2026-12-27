# HungerCat MineCraft Launcher · 开发文档

主产品为 **Tauri v2 + Rust + React/TypeScript**；Electron 旧版已归档在 `HCMCL_old/`，Lite 为独立产品。
配套 PHP 服务端位于 `server/`（**不纳入版本控制**）。当前主版为 `0.9.0-dev2`，版本与验证记录见 [`plan.md`](../plan.md)。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 进程模型、IPC 契约、关键数据流与设计取舍 |
| [STRUCTURE.md](./STRUCTURE.md) | 目录结构与各板块职责（逐个模块说明） |
| [SETTINGS.md](./SETTINGS.md) | 设置注册表（单一真源）与跨板块联动、语言自动发现 |
| [I18N.md](./I18N.md) | 语言系统规范（JSON 分片、键命名、三语一致性） |
| [account-import.md](./account-import.md) | 外部账号导入方式、凭据迁移边界与格式来源 |
| [plugin-development.md](./plugin-development.md) | 桌面版 CE 插件 API v1、权限、页面、市场与本地打包 |
| [android-runtime.md](./android-runtime.md) | Android 进程内 JVM、运行时来源与限制 |
| [android-fcl-parity.md](./android-fcl-parity.md) | Android 启动流程与触控层：行为对齐、独立实现声明与合规自查 |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | 开发、构建、调试、打包与硬性约定 |

## 常用命令

```bash
npm run dev                # Tauri 开发环境（热更新）
npm run typecheck          # 前端 TypeScript 检查
npm run build:tauri:web    # 构建前端到 out/tauri
npm run build:tauri        # 完整 Tauri 构建与打包
npm run build:plugins      # 构建插件清单库、SDK 与 CLI
```

## 一分钟了解代码放哪

| 我要改… | 去这里 |
| --- | --- |
| 界面某个页面 | `src/renderer/src/pages/`（大页面已按板块拆成子目录） |
| 通用 UI 组件 / 弹窗 | `src/renderer/src/components/` |
| 界面文案（多语言） | `src/renderer/src/i18n/locales/<语言>/<板块>.json` |
| 设置默认值 / 配置项 | `src/shared/settings.ts`（注册表；见 [SETTINGS.md](./SETTINGS.md)） |
| 新增一门语言 | 新建 `src/renderer/src/i18n/locales/<语言>/` 放 JSON，无需改代码 |
| 某个原生业务接口 | `src-tauri/src/` 对应 Rust 模块与 `src/tauri/` 桥接 |
| 插件 API、沙箱与能力白名单 | `src/renderer/src/plugins/`、`src-tauri/src/plugins/`、`docs/plugin-development.md` |
| 业务逻辑（下载 / 启动 / 联机等） | `src-tauri/src/` 对应模块 |
| 渲染层能调用的 API 定义 | `src/shared/types.ts` 的 `LauncherApi` |
| 网络请求实现 | `src-tauri/src/` 对应业务模块；市场和资源通道按模块的固定 URL 策略执行 |

## 硬性约定（务必遵守）

1. **不要提交 `server/`** —— 服务端代码只留在本地，不进入仓库。
2. **未经明确要求不要 `git commit` / 提 PR**。
3. 注释与界面文案使用**中文**（英文、繁体为翻译文案，见 [I18N.md](./I18N.md)）。
4. 前端改动运行 `npm run typecheck`；交付前端产物运行 `npm run build:tauri:web`。
5. 纯源码回归脚本位于 `scripts/test-*.mjs`；插件改动另运行 `npm run build:plugins` 与 Rust 对应测试。
