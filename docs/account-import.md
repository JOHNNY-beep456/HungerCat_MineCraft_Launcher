# 外部账号导入

从「账号 → 导入账号」选择 PCL2、HMCL 或官方启动器，读取来源后勾选账号，再导入。读取和解析在主进程完成，预览只展示名称、账号类型和状态。来源文件与注册表均只读，不修改来源启动器的数据。

## 支持范围

| 来源 | 读取方式 | 支持与限制 |
| --- | --- | --- |
| PCL2 | 当前 Windows 用户的 PCL/PCL2/PCLDebug 注册表，或用户选择的 `.reg` 导出文件 | 识别公开设置字段中的离线、微软和第三方账号。加密字段需要已知源标识；公开调试源码的固定标识可处理，普通发行版的标识与 OAuth 客户端参数无法保证恢复。`CacheMs/CacheMsV2ProfileJson` 会解出角色名称、UUID、当前皮肤/披风与模型；`LoginMsJson` 里的其余微软角色按角色名展示，并与当前账号去重，缺少刷新参数时提示重新登录。也支持由用户提供的同字段明文 JSON 转换数据，但这不是 PCL 官方导出格式。 |
| HMCL 旧版 | `hmcl.json` 的顶层 `accounts`，或旧共享账号数组 | 识别离线、微软、authlib-injector 账号，保留角色 UUID、名称回退字段与离线皮肤模型。微软刷新缺少源 OAuth 客户端参数时，不使用 HCMCL 的默认客户端代替。 |
| HMCL 新版 | `config/accounts.json` 与配套 `config/private/account-private-data.json`；共享账号对应 `user-accounts.json` 与 `private/user-account-private-data.json` | 按 `accountID` 配对元数据和私密记录，使用 `profileID` 作为角色 UUID；支持 `plain` 与已核实的 `hmcl-obfuscated-v1` 封装，并验证认证标签。可一起多选，也可跟随第二次文件选择提示分别选择。未知封装或配套数据缺失不会恢复凭据。离线账号的 `skin.type` 与 `textureModel` 会迁移为皮肤模型。 |
| 官方启动器 | `launcher_accounts.json`、旧 `launcher_profiles.json` | 新格式读取微软角色和现有 Minecraft 访问令牌；旧 `authenticationDatabase` 仅展示需重新登录的角色。没有可靠的微软刷新授权参数时，仅允许现有游戏凭据临时使用。不会把 Minecraft 令牌作为微软令牌刷新。官方来源可直接使用页面上的「自动读取官方启动器」，由主进程定位默认 `.minecraft`，也可继续手动选择文件。 |
| Modrinth App | `%APPDATA%\ModrinthApp\app.db`（`minecraft_users` 表，只读） | 读取全部已登录微软账号，保留访问令牌、刷新令牌与到期时间；OAuth 客户端、scope 和 Live 端点使用 Modrinth App 的公开常量。数据库被运行中的 Modrinth App 占用时读取会失败，页面提示先完全退出。移动端不提供该来源。 |

导入会保留 HCMCL 账号模型能表示的全部字段：名称、UUID、访问/刷新/客户端令牌、微软授权参数、第三方认证根地址与站点名、皮肤 URL、披风 URL 和皮肤模型。

不要把“支持读取”理解为所有来源都可以免登录或连贴图一起迁移。PCL 普通发行版的加密格式、缺失的 HMCL OAuth 构建参数，以及官方文件未包含的刷新信息，都可能要求重新登录；HMCL 离线账号的本地皮肤文件、PCL 内置贴图等文件型资源不复制，只迁移可表示的模型或 URL。实现不扫描系统凭据库，也没有依据将所有官方启动器凭据描述为某种操作系统加密格式。

## 其他启动器实例导入

「实例」页提供两个 Java 版来源，均只读来源、只向当前版本目录复制，不修改来源启动器：

- **官方启动器**：后端定位默认 `.minecraft`，先登记与文件选择器相同的目录身份授权，再复用「从 `.minecraft` 导入」的扫描、冲突策略与确认弹窗。没有 `versions` 目录或找不到默认位置时返回明确错误。
- **Modrinth App**：通过只读 SQLite 连接读取 `instances`/`instance_content_sets`（旧版本为 `profiles`），在页面列出名称、游戏版本与加载器。导入时按所选实例创建隔离实例：Fabric/Quilt 走既有加载器安装，Forge/NeoForge 走既有安装事务并补齐 Modrinth 省略的 Minecraft 前缀，原版在基础版本缺失时走既有下载安装；随后复制 mods、config、saves、options.txt 等实例内容。
- 复制会跳过宿主生成的 `<实例>.json`、`instance.json`、`natives` 与 `.hcmcl-*` 保留名，拒绝符号链接，并限制文件数量、单文件与总量。复制或安装失败时删除本次新建的实例目录；重名时自动追加序号，不覆盖已有实例。
- 移动端、找不到默认目录、数据库被占用或实例含未知加载器时明确拒绝，不猜测版本或加载器。

## 状态与提交

- **可导入**：离线账号，或具备有效访问凭据和完整源刷新参数的微软账号。
- **临时可用**：现有 Minecraft 凭据尚未到期，但没有可用的微软刷新参数；到期后需要重新登录。
- **需要联网验证**：凭据需要刷新。微软账号沿用源 `clientId`、`scope` 和限定的微软端点；第三方账号保留完整认证根地址。
- **需要重新登录**：缺少可信身份、有效凭据或可用刷新条件，不可勾选。
- **账号已存在**：以 HCMCL 已有角色 UUID 判重，不覆盖已有账号或切换现有选中账号。

前三种状态默认勾选；在线账号提交时都要验证角色身份，返回其他 UUID 或请求失败时不保存。JWT 到期字段只用于展示和刷新决策，不代替在线鉴权。刷新可能轮换源令牌，使来源启动器之后需要重新登录；页面会提示此风险。

预览会话按渲染进程隔离，十分钟到期；取消、重新读取、窗口销毁和提交结束后均释放临时凭据。每次至多选择八个来源文件，每文件至多 8 MiB，预览至多五百条。支持 UTF-8 和带 BOM 的 UTF-16 文件。

## 实现位置与验证

- [`src-tauri/src/launcher_sources.rs`](../src-tauri/src/launcher_sources.rs)：官方启动器/Modrinth App 默认位置检测、只读 `app.db` 读取、实例列表与导入编排。
- [`src-tauri/src/desktop.rs`](../src-tauri/src/desktop.rs)：官方启动器自动定位时登记与文件选择器同源的目录身份授权。
- [`src/renderer/src/pages/InstancesPage.tsx`](../src/renderer/src/pages/InstancesPage.tsx)：官方启动器一键扫描与 Modrinth 实例选择、导入结果。
- [`src-tauri/src/account_import/parser.rs`](../src-tauri/src/account_import/parser.rs)：纯格式解析、字段校验与候选状态。
- [`src-tauri/src/account_import/files.rs`](../src-tauri/src/account_import/files.rs)：只读文件与注册表读取。
- [`src-tauri/src/account_import.rs`](../src-tauri/src/account_import.rs) 与 [`src-tauri/src/account_import/session.rs`](../src-tauri/src/account_import/session.rs)：临时会话、预览、取消与提交边界。
- [`src-tauri/src/auth.rs`](../src-tauri/src/auth.rs)：在线验证、令牌刷新与导入字段落库前校验。
- [`src/renderer/src/pages/AccountImportView.tsx`](../src/renderer/src/pages/AccountImportView.tsx)：来源选择、账号预览和结果，含简体、繁体、英文文案。

运行 `cargo test --lib account_import`、`cargo test --lib launcher_sources`、`cargo test --lib auth::tests::import`、`npm run typecheck` 与 `npm run build`。测试使用虚构凭据、内存 SQLite 与临时目录，不读取真实账号、注册表或启动器数据库，不访问外部认证服务。

## 格式来源

解析器按公开格式独立实现，不包含用户凭据。以下固定版本用于核对字段和协议：

- PCL：[`Meloong-Git/PCL@93ede5d9e638c99fcec853a9ba1eecd91ceee7f5`](https://github.com/Meloong-Git/PCL/tree/93ede5d9e638c99fcec853a9ba1eecd91ceee7f5) 的设置注册、字符串加密/哈希和登录缓存逻辑。公开调试版标识不代表正式发行版；不猜测源客户端 ID。
- HMCL：[`HMCL-dev/HMCL@3.16.4`](https://github.com/HMCL-dev/HMCL/tree/3.16.4)，提交 `fbcc17472f08e877d60d6b715734e8054e9e61ee`。核对 `AccountPrivateData`、`ProtectedPayload`、`LegacyConfigMigrator`、`MicrosoftSession`、`OfflineAccount`、`YggdrasilSession` 与 `AuthlibInjectorAccount`。`hmcl-obfuscated-v1` 使用的应用级常量在上游公开，不是某个用户的私钥；解码仍须验证 Poly1305 标签。
- OAuth：HMCL 的 `MicrosoftService` 与 `OAuth`。`XboxLive.signin offline_access` 链路使用 Xbox `d=` 前缀；HCMCL 原有旧式 scope 保持 `t=` 分支。微软刷新地址仅允许既有 Live 端点或 Consumers v2.0 端点，导入文件不能指定任意接收令牌的 URL。
- 官方文件：按 `accounts.*.minecraftProfile` 和旧 `authenticationDatabase.*.profiles` 结构处理，未保证兼容所有官方启动器历史版本。
