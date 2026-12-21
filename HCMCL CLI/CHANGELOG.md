# 更新日志

## 0.1.3（2026-12-20）

### 修复
- **模组加载器安装**：Forge / NeoForge 安装器运行前自动补齐 `launcher_profiles.json`（缺失会直接报 no minecraft launcher profile）；安装器输出改为管道收集并在失败时附带尾部；Forge 安装推荐版并在 1.20.1 实测通过；NeoForge 版本筛选忽略 alpha/beta/pre/rc/snapshot 并按自然版本号排序，`1.21` 前缀也正确；元数据 / 安装器支持 BMCLAPI 回退；Fabric 元数据与库支持 BMCLAPI 镜像和库 SHA-1 校验，整合包可指定 `fabric-loader` 版本。
- **启动实例退出码 1**：现代版本的原生库是 `natives-<os>[-arch]` 分类器库而不是旧 `natives` 映射，此前从未解压到 natives 目录；现按架构选择对应原生库并解压。库列表按 `group:artifact:classifier` 去重、子版本覆盖父版本，避免重复的旧 ASM 等库冲突；额外补全缺失的 `-cp` / `-Djava.library.path`、日志配置参数、auth 占位字段与 Fabric `-DFabricMcEmu` 去空格；Forge / NeoForge 的 `BootstrapLauncher` 不再把原版 client jar 放进 `-cp`（修复 module minecraft 包冲突）。已在 Windows 实测 1.20.1 Fabric 与 Forge 47.2.0 启动进入游戏加载。
- **Java 自动检测 / 下载**：检测会递归扫描数据根 `java/`、游戏目录 `java/`、`JAVA_HOME` / `PATH` 与系统常见 Java 安装目录；兼容性规则与桌面版一致（精确版本，或需求 ≥16 时允许更高版本）；缺失兼容 Java 时启动或安装加载器可自动下载 Adoptium JRE；自动安装的 Java 不再固定写进 `javaPath`（旧配置指向数据根 `java/` 时启动会清掉）；Adoptium 归档先尝试镜像前缀再直连，缓存先校验 SHA-256，损坏时重下；解压先到 staging 目录再替换并验证 `java -version`，Unix 补齐可执行权限。
- **下载与安装**：`download` 支持 SHA-1 / SHA-256 / SHA-512 并行校验、网络读取失败自动重试、`.part` 文件名不再与同目录同主名文件冲突；资源索引与日志配置也校验并下载；旧版资源索引支持 virtual / map_to_resources 复制；安装版本 JSON 在所有下载完成后才落盘。
- **账号与刷新**：微软 / Yggdrasil 令牌过期前自动刷新；同角色重新登录覆盖旧账号；Modrinth App `app.db` 不再先按 UTF-8 读取导致导入失败；PCL2/官方/HMCL 导入路径标注修正。
- **Modrinth / 整合包**：模组仅安装到带加载器的实例并严格匹配 MC 版本与加载器，找不到兼容版本直接报错而不是安装第一个；资源包 / 光影要求游戏版本匹配；下载校验 SHA-1/SHA-512；更新检查遵循相同兼容规则；导出 `.mrpack` 写入实际加载器依赖；整合包文件必须带哈希校验；重命名安装时清理旧文件。
- **其它**：最大并发设置生效（此前硬编码 8/16）；切换实例后内容页、修改游戏目录后的内容与 Java 状态会刷新；修复 NeoForge 被误标为 Forge、Modrinth / 实例上下文不解析继承链；修复退出联机时未广播离开；修正帮助页 1–9 页、输入弹窗提示等。
- **CI / 文档**：npm 发布工作流改为 `hcmcl-cli-windows-*` 目录并在各包目录内发布；README 页面表与边界说明同步。

### 发布
- npm 主包 `hcmcl-cli@0.1.3` 与六个平台包 `hcmcl-cli-windows-x64` / `-windows-arm64` / `-linux-x64` / `-linux-arm64` / `-darwin-x64` / `-darwin-arm64` 均更新为 `0.1.3`。

## 0.1.2（2026-12-20）

- 同步内置二进制版本与 npm 包版本为 0.1.2（修复 0.1.1 二进制 --version 仍显示 0.1.0 的问题）。

## 0.1.1（2026-12-20）

- 修复 npm 平台包命名：Windows 平台包发布为 `hcmcl-cli-windows-x64` / `hcmcl-cli-windows-arm64`（`win32` 名称触发 npm 垃圾包检测）。
- 新增：重定向确认、公告/反馈、HMCL/官方/PCL2/Modrinth App(SQLite) 账号导入、Modrinth 更新检查、`.mrpack` 导出与更新、局域网 UDP 联机房间/聊天。
- 发布到 npm：`hcmcl-cli@0.1.1` 及 6 个平台包。

## 0.1.0（2026-12-20）

首个 npm 发布的纯终端（TUI）版本。

- Rust + ratatui 全屏 TUI：启动 / 实例 / 版本下载 / 资源下载 / 账号 / 设置 / 关于，7 个页面。
- 账号：离线账号、微软设备代码流登录、Yggdrasil 外置登录；凭据存系统 keyring；离线 UUID 与 HCMCL 一致。
- 版本：Mojang 版本清单（官方 / BMCLAPI 镜像），原版安装（客户端 jar、库、natives、资源索引与对象，SHA-1 校验）。
- 加载器：Fabric 最新稳定版（meta 接口 + 库下载）、Forge 推荐版、NeoForge 最新稳定版（官方安装器 `--installClient`，10 分钟超时）。
- Java 自动安装：Adoptium Temurin JRE，按平台自动选择 zip/tar.gz，SHA-256 校验后解压。
- 启动：Java 自动检测（`JAVA_HOME` / `PATH` / 常见安装目录）、JVM 参数、natives 解压、日志实时输出、停止进程树。
- 资源：Modrinth 搜索与安装（模组 / 资源包 / 光影），按选中实例的 MC 版本与加载器匹配文件。
- 整合包：导入 Modrinth `.mrpack`（自动安装原版 / Fabric 依赖、下载文件并校验 SHA-1/SHA-512、解压 overrides）。
- 内容页：列出当前实例模组 / 资源包 / 光影，支持启停（`.disabled` 重命名）、删除与刷新。
- 设置：游戏目录、内存、Java 路径、官方 / BMCLAPI 镜像、并发数；独立数据根，`--data-dir` 可复用桌面版设置。
- npm 分发：`hcmcl-cli` 主包 + 按平台可选依赖的原生二进制包；无启动器自动更新。
