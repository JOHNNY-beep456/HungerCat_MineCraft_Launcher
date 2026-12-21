# HCMCL CLI

HungerCat MineCraft Launcher 的**纯终端（TUI）**版本，npm 包名 `hcmcl-cli`。
启动器本身**没有自动更新**（升级请用 `npm install -g hcmcl-cli@latest`）。

```bash
npm install -g hcmcl-cli
hcmcl          # 或 hcmcl-cli
hcmcl --help
hcmcl --data-dir "C:\Users\你\AppData\Roaming\top.johnnyblog.hcmcl"
```

- 通过 npm 平台包分发原生二进制：Windows / Linux / macOS 的 x64 / arm64（`hcmcl-cli-windows-x64` / `hcmcl-cli-linux-x64` / `hcmcl-cli-darwin-x64` 等，Windows 包名用 `windows` 以避开 npm 对 `win32` 名称的垃圾包误判）。
- 纯 Rust + ratatui 实现，全屏终端界面，按 `Tab` / 数字键 `1`–`9` 切换页面，`q` 或 `Ctrl+C` 退出。
- 默认使用独立数据目录（Windows `%APPDATA%\hcmcl-cli`、macOS `~/Library/Application Support/hcmcl-cli`、
  Linux `~/.config/hcmcl-cli`），不会修改桌面版数据。`--data-dir` 可指向桌面版 HCMCL 数据目录以读取其中的
  设置（游戏目录 / 内存 / Java 路径 / 镜像）。

## 页面与操作

| 页面 | 功能 | 按键 |
| --- | --- | --- |
| 1 启动 | 当前账号 / 版本 / 内存 / Java 检测 / 日志；启动与停止游戏 | `l`/`Enter` 启动，`s` 停止，`v` 切版本，`a` 切账号，`r` 刷新 |
| 2 实例 | 扫描 `versions/*` 已安装实例（解析继承链与加载器）；设为当前版本；为原版安装 Fabric 最新稳定版、Forge 推荐版、NeoForge 最新稳定版；导入 Modrinth `.mrpack` 整合包 | `↑↓`，`Enter` 选中，`f` Fabric，`g` Forge，`n` NeoForge，`i` 导入整合包，`r` 刷新 |
| 3 版本下载 | Mojang 版本清单（可按 `f` 切换正式版/全部），安装原版（客户端 / 库 / natives / 资源索引与对象） | `↑↓`，`Enter` 安装，`r` 拉取清单，`f` 切换筛选 |
| 4 资源下载 | Modrinth 搜索（模组 / 资源包 / 光影），按当前实例 MC 版本与加载器严格匹配后安装 | `/` 搜索，`t` 切类型，`↑↓`，`Enter` 安装 |
| 5 账号 | 离线账号、微软设备代码登录、Yggdrasil 外置登录、切换 / 删除、导入 HMCL / 官方 / PCL2 JSON 与 Modrinth App `app.db` | `a` 离线，`m` 微软，`y` Yggdrasil，`i` 导入账号，`d` 删除，`Enter` 选中 |
| 6 设置 | 游戏目录、内存、Java 路径、官方 / BMCLAPI 镜像、最大并发、自动下载安装 Java（按所选版本所需主版本，Adoptium） | `↑↓`，`Enter` 编辑/切换/安装 |
| 7 关于 | 版本、数据目录、功能边界、公告与反馈（发送邮箱验证码 / 提交反馈） | `a` 刷新公告，`c` 发送反馈验证码，`f` 提交反馈 |
| 8 内容 | 当前实例的模组 / 资源包 / 光影列表，启停（`.disabled`）、删除、Modrinth 更新检查、导出 `.mrpack`、按源整合包更新 | `↑↓`，`空格` 切换启停，`d` 删除，`u` 检查更新，`e` 导出整合包，`p` 更新整合包，`r` 刷新 |
| 9 联机 | 局域网 UDP 广播房间与文本聊天（端口 25577） | `c`/`j` 创建/加入，`s` 离开，`m` 发送消息 |

- 凭据（accessToken / refreshToken）存入系统 keyring，`cli-state.json` 不保存 token；过期前会尝试自动刷新。
- 下载文件按 SHA-1 / SHA-256 / SHA-512 校验（版本、资源、Java、整合包）；不自动跟随未知重定向到非 HTTPS 地址；网络瞬时错误自动重试。
- 离线 UUID 与 HCMCL / Java 离线模式一致（`md5("OfflinePlayer:<name>")` 设 v3 位）。
- Java：自动检测数据根 `java/`、游戏目录 `java/`、`JAVA_HOME` / `PATH` 与系统常见安装位置（递归扫描）；自动安装 Adoptium Temurin JRE（SHA-256 校验，解压到数据根 `java/jre-<major>`）；启动或安装加载器时缺失兼容 Java 会自动下载安装，自动安装的 Java 不固定写入 `javaPath`。
- Forge / NeoForge：自动补齐 `launcher_profiles.json` 后调用官方安装器 `--installClient`（10 分钟超时，失败附带输出尾部）；Forge 支持推荐版；NeoForge 支持 maven 元数据与镜像回退；官方安装器与 Java 下载均先走镜像候选再直连。
- 整合包导入：`.mrpack`（Modrinth index.json，原版 / Fabric 依赖（可指定 `fabric-loader` 版本）、文件 SHA-1/SHA-512 校验、overrides/client-overrides 解压、继承实例配置）。
- 重定向确认：下载客户端不自动跟随重定向；3xx 仅接受标准 HTTPS，同一目标主机本次运行首次重定向需 TUI `y`/`n` 确认（最多 5 次）。
- 账号导入：HMCL `accounts.json`（离线 / 微软字段）、官方启动器 `launcher_accounts.json`、PCL2 JSON 的 `LoginLegacyName` 离线账号、Modrinth App `app.db`（SQLite `minecraft_users` 只读）。
- 公告与反馈：关于页按 `a` 获取公告；`c` 发送反馈邮箱验证码（`api.php?action=feedback_send_code`），`f` 提交反馈（`feedback_submit`）。
- Modrinth 资源更新检测：内容页按 `u` 对已记录安装来源的资源检查并下载更新；不兼容当前实例的版本不会静默安装。
- 无启动器自动更新：源码不包含任何更新检查 / 下载 / 安装通道。

## 与桌面版 HCMCL 的范围边界

纯 TUI 不包含桌面专属能力：皮肤/主题、自定义背景/壁纸、窗口标题栏/托盘/多窗口、3D 玩家模型、
自定义主页 iframe 渲染与 HTML 编辑器、歌词 HUD / 弹幕 / AI 悬浮球 / AI 语音 / HUD、Android/iOS。
AI 文本对话按用户要求排除，也不包含启动器自动更新。

与桌面版仍有差异的边界：联机是局域网 UDP 广播房间/文本聊天，未实现 EasyTier 内网穿透/成员发现/语音/弹幕；
整合包自动安装支持原版与 Fabric（含指定 `fabric-loader` 版本），需要 Quilt / Forge / NeoForge 的整合包会明确报错；
账号导入不迁移加密的 PCL 缓存皮肤等桌面专有字段。

## 开发与打包

```bash
cargo test
cargo build --release
node scripts/package-npm.mjs --stage win32-x64 target/release/hcmcl-cli.exe
cd dist-npm/hcmcl-cli-windows-x64 && npm publish --access public
cd ../hcmcl-cli && npm publish --access public
```

跨平台构建见 `.github/workflows/publish-hcmcl-cli.yml`（在父仓库根目录）。

## 许可证

GPL-3.0-or-later，见 [LICENSE](./LICENSE)。
