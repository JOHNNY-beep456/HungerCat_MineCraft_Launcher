# 本项目不接受PR！！！

# HungerCat MineCraft Launcher

基于 **Tauri v2 + Rust + React** 的 Minecraft Java 版启动器，覆盖 **Windows / macOS / Linux / Android**，界面采用 **Apple Design** 风格，微软登录使用**免申请的 OAuth 设备代码流**。

---

## 当前版本：0.8.7

正式版。整合 `0.8.7-dev1` 的便携版 Java 自动检测修复、`0.8.7-dev2` 的拖拽导入修复与 `0.8.7-dev3` 的 TUI 主题合并 / 纯命令行模式。

- **便携版自动检测不到 HCMCL 自动安装的 Java**：`java:install` 改为以数据根为基准（便携版落在
  `exe/HCMCL/java/<主版本>/<短名>/…`），去掉重复的 `java/` 嵌套并缩短目录名；Windows 上超长可执行路径
  改用 8.3 短路径拉起 Java。旧的 `java/java/` 布局无需重装即可被检测。
- **从资源管理器拖文件到窗口没有反应**：模组 / 资源包 / 光影 / 整合包投放区改接 Tauri 原生拖放事件并按指针
  位置路由；Rust 侧把真实拖放落下的文件登记进与文件选择器同一份一次性授权表。
- **TUI 主题**：删除旧蓝底字符框 TUI 风格，原「命令行风格」改名并成为唯一的「TUI 主题」（固定深色）；
  旧配置里的 `cli` 读取时自动迁移为 `tui`。
- **纯命令行模式**：TUI 主题下点击窗口底部提示符 `PS C:\Users\名字>` 进入全屏命令行（保留顶部标签栏，
  仍可拖动 / 关闭窗口）；`help` / `/?` 输出命令指南，`gui` 返回 TUI 界面，另有 `page`、`versions`、
  `launch`、`clear`，支持 ↑/↓ 翻历史与 Ctrl+L 清屏。
- **版本号**：`0.8.7`（纯数字，MSI / MSIX 可用），Android `versionCode` 9891。
- **产物**：已由 CI 全平台构建并发布 Release（25 个产物，Latest）——Windows 三架构 NSIS / MSI / 便携 ZIP / MSIX，
  Linux `deb` / `AppImage`（x86_64、aarch64、armv7l deb），macOS `dmg`（Intel / Apple Silicon，未签名）。

### 上一版：0.8.6

正式版。整合 `0.8.6-dev1` 的两套终端观感主题、`0.8.6-dev2` 的 TUI 导航调整与 `0.8.6-dev3` 的下载重定向询问。

- **两套新主题**（`设置 → 外观 → 主题`）：
  - **TUI 风格**：黑底 + 蓝色面板，面板边框是字符拼成的 ASCII 框（`-`、`|`、四角 `+`），按钮写成 `[ 启动 ]`，
    标题栏是 DOS 风格灰底菜单条，窗口底部有可点击的功能键栏（`1启动游戏  2主页 …`），等宽字体 + 点阵感的新宋体。
  - **命令行风格**：整窗一块黑，无面板底色；大标题写成 `$ 标题`，按钮写成 `[ 命令 ]`，主按钮青底黑字，
    导航为纯文字、当前项带 `>` 提示符，底部固定一行 `PS C:\Users\名字>` 加闪烁方块光标。
  - 两套主题**固定深色**，自带主色与背景，不显示自定义壁纸；移动端与极简模式不受影响。
- **TUI 风格不显示常规导航栏**：侧栏 / 顶栏不再出现，页面切换只靠底部功能键栏，内容区占满整行。
- **实例管理 → 模组的「校验」按钮并入筛选栏**：紧跟在「可更新」后面，不再单独占一行（对所有主题生效）。
- **资源下载遇到重定向（302 等）时先询问**：弹出对话框显示新地址，点「继续下载」才跟随，点「取消」则停止；
  同一目标主机本次运行只问一次；重定向目标只接受标准 HTTPS；移动端仍直接报错。
- **版本号**：`0.8.6`（纯数字，MSI / MSIX 可用），Android `versionCode` 9887。
- **产物**：已由 CI 全平台构建并发布 Release（25 个产物）——Windows 三架构 NSIS / MSI / 便携 ZIP / MSIX，
  Linux `deb` / `AppImage`（x86_64、aarch64、armv7l deb），macOS `dmg`（Intel / Apple Silicon，未签名）。

### 上一版：0.8.6-dev3（资源下载重定向先询问）

开发版。资源下载遇到重定向时改为先询问，只在本机出过 Windows x64 NSIS 安装包，未发版。

- **资源下载遇到重定向（302 等）时先询问**：桌面端弹出对话框显示新地址，点「继续下载」才跟随，点「取消」则停止；
  同一目标主机本次运行只问一次；重定向目标只接受标准 HTTPS；移动端仍直接报错。
- **版本号**：`0.8.6-dev3`，Android `versionCode` 9886（仅登记，未出 APK）。
- **产物**：`HungerCat MineCraft Launcher_0.8.6-dev3_x64-setup.exe`（本机 NSIS；带预发布段的版本号不适用于 MSI / MSIX）。

### 上一版：0.8.6-dev2（TUI 风格去掉常规导航栏）

开发版。在 `0.8.6-dev1` 的两套终端观感主题基础上，TUI 风格不再显示常规导航栏。

- **TUI 风格去掉常规导航栏**：侧栏 / 顶栏（含侧栏里的账号入口）不再出现，页面切换由窗口底部的功能键栏
  承担，内容区占满整行宽度；移动端与极简模式不受影响。
- **实例管理 → 模组的「校验」按钮并入筛选栏**：紧跟在「可更新」后面，不再单独占一行（对所有主题生效）。
- **版本号**：`0.8.6-dev2`，Android `versionCode` 9885（仅登记，未出 APK）。

### 上一版：0.8.6-dev1（TUI 与命令行主题）

开发版。「设置 → 外观 → 主题」新增两套终端观感的皮肤，本轮只在本机出 Windows x64 NSIS 安装包，未发版。

- **TUI 风格**：黑底 + 蓝色面板，面板边框是一段段字符拼成的 ASCII 框（`-`、`|`、四角 `+`），
  按钮没有底块、文字写成 `[ 启动 ]`；标题栏是 DOS 风格的灰底菜单条，窗口底部有一条可点击的功能键栏
  （`1启动游戏  2主页 …`）。全部直角，等宽字体，中文用点阵感的新宋体，无毛玻璃与光效。
- **命令行风格**：整窗一块黑，没有面板底色；页面大标题写成一条命令（`$ 标题`），按钮写成 `[ 命令 ]`，
  主按钮青底黑字，导航是纯文字、当前项前带 `>` 提示符；窗口最底下固定一行 `PS C:\Users\名字>`
  加一个闪烁的方块光标（开启「减少动态效果」时静止）。
- **两套主题固定深色**：自带主色与背景（「外观」里的主题色与背景项置灰），不跟随浅色 / 深色 / 跟随系统，
  也不显示自定义壁纸。
- **版本号**：`0.8.6-dev1`，Android `versionCode` 9884（仅登记，未出 APK）。
- **产物**：`HungerCat MineCraft Launcher_0.8.6-dev1_x64-setup.exe`（本机 NSIS；带预发布段的版本号不适用于 MSI / MSIX）。

### 上一版：0.8.5（启动准备阶段可取消）

正式版。整合 `0.8.5-dev1` 的「准备阶段可取消」与 `0.8.4-hotfix1` 的实例启动修复。

- **准备阶段可取消**：`starting` / `downloading` / `launching` 时首页主按钮显示「取消启动」
  （危险色 + 停止图标），走已有的 `launch:stop`；`running` 仍是「停止游戏」。
  以前这几个阶段按钮一直是「启动 Minecraft」，连点两次就会收到「游戏启动仍在准备或收尾，请稍候」。
- **所有启动入口共用一份阶段**：新增轻量 `LaunchGate` 上下文（只含 `{ versionId, phase }`），
  实例列表、实例管理、存档「进入世界」三处同步——正在准备的那个实例按钮变「取消」，
  其它实例与其它入口直接禁用，不再把用户引到错误弹窗。
- **取消不算失败**：取消后落到空闲态，不弹「启动失败」诊断报告；重复点击还有 ref 同步守卫，
  同一帧连点不会真的发两次请求。
- **实例启动两处后端修复**（原 `0.8.4-hotfix1`，该版未单独发版）：资源索引修订不再被判死、
  JVM 参数去掉 `\\?\` 前缀（Forge Bootstraplauncher 的 `InvalidPathException`）。
- **Android 没有取消**：后端 `launch_stop` 对进程内 JVM 明确不支持中途停止，移动端准备阶段
  保持禁用按钮。自定义主页（iframe SDK）已有 `starting / running / busy` 与 `stopLaunch`，自行处理。
- **版本号**：`0.8.5`（纯数字，MSI / MSIX 可用），Android `versionCode` 9883。
- **产物**：CI 全平台构建——Windows 三架构 NSIS / MSI / 便携 ZIP / MSIX，Linux `deb` / `AppImage`
  （x86_64、aarch64、armv7l deb），macOS `dmg`（Intel / Apple Silicon，未签名）；推 `v0.8.5`
  标签后汇总为 Draft Release。

### 上一版：0.8.5-dev1（启动准备阶段可取消）

开发版，先于正式版验证「准备阶段取消 + 各入口禁用」这套交互；本轮只在本机出过 Windows x64
NSIS 安装包，未发版。Android `versionCode` 当时为 9882。

### 更早：0.8.4-hotfix1（修复实例管理「启动」失败）

该版未单独发版，修复内容已随 0.8.5 分发，保留作变更记录：

- **资源索引修订不再被判死**：`assets/indexes/<id>.json` 按索引 id 共享文件名，版本 JSON 里固化的
  `assetIndex.size/sha1` 只是写下它时的修订（1.20.1 索引 5 就有两个）。以前会报
  「资源索引大小校验失败，请重新安装实例」；现在索引本身只要求存在且可解析，**索引里的每个资源
  对象仍逐个按 hash/size 校验**，索引缺失、JSON 损坏、对象缺失照旧报错。
- **JVM 参数去掉 `\\?\` 前缀**：Windows 下 canonicalize 出来的启动根带 verbatim 前缀，拼进类路径、
  `library_directory`、`-Djava.library.path`、`-javaagent` 与安装器 `-jar/--installClient` 后，
  Forge 的 Bootstraplauncher 会抛 `InvalidPathException: Illegal character [?]`。现在交给 Java 前
  统一剥掉（`\\?\C:\…` → `C:\…`，`\\?\UNC\srv\share` → `\\srv\share`）。
- **已验证**：真机 Windows + Forge 1.20.1，实例页点「启动」可进主菜单（Forge 47.4.28、5 个 mod）。
- **版本号**：`0.8.4-hotfix1`（带预发布段，Android `versionCode` 9881）。
- **产物**：CI 出 NSIS、便携 ZIP、Linux `deb` / `AppImage`、macOS `dmg`；MSI / MSIX 需要三段纯
  数字版本，本次自动跳过（工作流按版本通道判定，不再让矩阵整体失败）。

### 更早：0.8.4（Java 自动安装修复、设置页刻度统一）

正式版。整合 Java 自动安装修复与设置页字号 / 控件刻度统一。

**Java 自动安装**
- **便携版安装不再「一闪而过」**：`java:install` 先于游戏目录校验分派，安装根统一到数据根
  （便携版为 `exe/HCMCL/java`，非便携为 `AppData` 下的 `java/`），换目录或换实例都不会让
  已装运行时找不到；旧的 `<游戏目录>/java` 仍会被检测到。
- **大包不再被 180 秒总超时掐断**：改为单候选整体时限 + 分块停滞超时。
- **GitHub 资产 502/不通时走镜像**：官方地址失败后按 `ghfast.top`、`gh-proxy.com` 前缀重试，
  镜像只加速，完整性仍以 Adoptium 官方 SHA-256 与大小为准。
- **失败给出阶段与原因**：元数据 / 下载 / 校验 / 解压 / 探测 / 发布 / 保存分阶段报错，
  下载阶段汇总官方与各镜像的每次失败。
- **不再重复下载**：元数据与归档缓存在数据根；元数据接口不可达时回退上次缓存，
  归档校验通过即直接复用。
- **32 位 Windows**：架构映射与 PE 头校验支持 x86，不再直接判「架构不受支持」。

**设置页**
- **字号阶梯**：页标题 28px → 板块标题 17px → 子标题 14px → 行标签 13px → 说明 12px。
- **控件统一 32px 高 / 13px 字**：数字输入框、下拉、按钮、分段控件与行标签同档，行与行重心对齐；
  开关保持 28px 居中。样式限定在 `#root .settings-page` 下，其它页面不变。

- **版本号**：`0.8.4`（纯数字，MSI / MSIX 可用；Android `versionCode` 9880）。
- **全平台由 CI 构建**：推 `v0.8.4` 标签触发 `build-tauri`，Windows x64/x86/arm64 的
  NSIS / MSI / 便携 ZIP / MSIX，Linux `deb` / `AppImage`，macOS `dmg` 汇总为 Draft Release。

### 上一版：0.8.4-dev2（设置页字号与控件刻度统一）

设置页排版统一的开发版，功能与文案不变。

- **字号阶梯**：页标题 28px → 板块标题 17px → 子标题 14px → 行标签 13px → 说明 12px，
  不再出现「板块标题 20px 挨着 13px 行标签」的断层。
- **控件统一 32px 高 / 13px 字**：数字输入框、下拉、按钮、分段控件都收到与行标签同一档，
  行与行的重心对齐；开关保持 28px 居中，不挤也不突兀。
- **分段控件紧凑档**：`Segmented size="sm"`，设置页 9 处使用；其它页面尺寸不变。
- 样式全部限定在 `#root .settings-page` 下，其它页面的输入框 / 按钮仍是原来的 36 / 38px。
- **版本号**：`0.8.4-dev2`（Android `versionCode` 9878）。

### 上一版：0.8.4-dev1（Java 自动安装修复）

Java 自动安装修复的开发版，只动后端安装链路，弹窗交互与三语文案不变。

- **便携版安装不再「一闪而过」**：`java:install` 先于游戏目录校验分派，安装根统一到数据根
  （便携版为 `exe/HCMCL/java`，非便携为 `AppData` 下的 `java/`），换目录或换实例都不会让
  已装运行时找不到；旧的 `<游戏目录>/java` 仍会被检测到。
- **大包不再被 180 秒总超时掐断**：改为单候选整体时限 + 分块停滞超时。
- **GitHub 资产 502/不通时走镜像**：官方地址失败后按 `ghfast.top`、`gh-proxy.com` 前缀重试，
  镜像只加速，完整性仍以 Adoptium 官方 SHA-256 与大小为准。
- **失败给出阶段与原因**：元数据 / 下载 / 校验 / 解压 / 探测 / 发布 / 保存分阶段报错，
  下载阶段汇总官方与各镜像的每次失败。
- **不再重复下载**：元数据与归档缓存在数据根；元数据接口不可达时回退上次缓存，
  归档校验通过即直接复用。
- **32 位 Windows**：架构映射与 PE 头校验支持 x86，不再直接判「架构不受支持」。
- **版本号**：`0.8.4-dev1`（Android `versionCode` 9877）。

### 上一版：0.8.3（资源筛选、整合包更新、便携版）

资源筛选、整合包更新与 Windows 便携版的正式版。

- **整合包更新**：从「资源下载 → 整合包」安装会记录项目与版本；项目详情页显示已安装版本，
  有新版本时可一键「更新到 vY」（装为新实例，旧实例保留）。
- **资源下载「版本」筛选**默认「全部」，也可选择具体正式版。
- **导入整合包可正常删除**：删除按版本目录定向，不再删错目录或报「目录不存在」。
- **整合包不再漏装加载器**：导出写入真实加载器版本；Forge 裸版本号自动绑定
  `1.20.1-47.2.0`。
- **Windows 便携版**：带 `portable.flag` 的免安装 ZIP，设置/账号与游戏目录都在解压目录。
- **单模组下载提速**：启用 HTTP/2 与更大的流/连接窗口、关闭 Nagle，并加大传输管道。
- **启动自动补前置**：启动前汇总缺失必需前置并静默安装，失败不阻断启动。
- **实例「校验」**：实例管理模组页只读检查归档完整性与加载器类型/状态。
- **版本号**：`0.8.3`（Android `versionCode` 9876）。
- 0.8.3-dev6 为上述功能的开发版；0.8.3-dev5 修复改名整合包导入失败；
  其他启动器导入的支持范围见 [`docs/account-import.md`](./docs/account-import.md)。

### 社区版 HCMCL CE

独立的插件优先社区版已建立：**GPL-3.0-or-later**、隔离 HTML/JS 插件运行时、
内置功能插件化、PHP 插件市场与开发文档站。

- 仓库：<https://github.com/JOHNNY-beep456/HCMCL-CE>
- 本地目录：`HCMCL CE/`（独立 Git 仓库；父仓库已忽略，避免嵌套提交）
- 服务端：CE 已合并进本仓库原 PHP 服务端：`server/ce/` 模块、`server/pages/` 页面
  （由前端控制器 `server/index.php` 分发 `/plugins`、`/docs`、`/developers`），
  API 由 `api.php` 分发，数据写入原 `server/data.json` 的 `ce` 字段，
  审核在 `server/admin/`（`/admin`）的「CE 插件审核」标签；
  后台资源与接口均为绝对路径，`/admin`、`/admin/` 均可正常登录使用，
  静态资源带 `?v=` 版本参数并对 HTML/CSS/JS 禁用强缓存，升级后无需手动清缓存；
  首页含 CE 区块；配置在 `server/config.php` 的 `HC_CE_*`（不使用 `.env`）。
  发布插件（开发者身份一律用**邮箱验证码**，不接入 GitHub 等第三方登录）：
  `/submit` 的「投稿 CE 插件」（`api.php?action=ce_submit`，上传即送审），或
  `/developers` 邮箱验证码登录后管理；审核结果邮件通知。
  路由：Apache 用 `server/.htaccess`，**Nginx 必须使用 `server/nginx-ce.conf`**
  （线上为 Nginx，`.htaccess` 不生效，否则 `/plugins` 与 `/api/v1/*` 会 404）。
  旧地址（`changelog.php`、`market.php`、`admin.php` 等）由同名存根 301 到新地址。
  全站固定采用一套**极简**外观：无玻璃模糊、无投影，但**保留全部动效**；
  顶部只保留「浅色 / 深色」切换（原「普通｜极简」切换与 `data-mode` 已移除）。
  打开页面有入场动画（页头落下、内容浮起、页脚淡入，后台侧栏滑入），
  更新日志时间轴条目淡入、最新版圆点呼吸；系统开启「减少动态效果」时自动关闭。
  部署与重写见
  <https://github.com/JOHNNY-beep456/HCMCL-CE/blob/main/docs/baota-deployment.md>
- **更新发布自动同步 GitHub**：GitHub 发布 Release 后，服务端可通过 Webhook（或 cron / 后台
  「立即同步」按钮）自动拉取更新日志与各平台产物，按架构填入 `tauriArtifacts` 与官网下载链接；
  正式版自动设为最新，预发布只登记。仓库、镜像前缀、Token 与 Webhook Secret 均可在后台直接配置，
  同步时还可选择把产物转存 S3、之后优先使用桶内下载地址；
  详见 [`docs/server-github-sync.md`](./docs/server-github-sync.md)。
- 首版版本：`0.1.0-dev1`，桌面 Windows / macOS / Linux；Android 延后到 CE 0.2。

### 独立 Lite 版 HCMCL Lite

纯 C++17 + SDL2 自绘的轻量启动器，位于 `HungerCat MineCraft Launcher Lite/`（父仓库已忽略）。
2026-12 起**仅支持 Windows**，Linux/macOS 构建与打包脚本已删除，CMake 在其它平台直接报错。

- 界面统一为深色简约风格：图标侧边栏、卡片描边、统一选择器/输入框/按钮；启动页按「主视觉 → 启动配置 → 启动方式」重排，未选实例/账号时禁用启动并提示原因，数字键 1–8 切换导航。
- Windows x64 Release 全量 CTest **18/18**；打包夹具 **8/0**；隔离解压 `--ui-smoke-test` 退出码 0。
- 产物：`HungerCat MineCraft Launcher Lite/dist-native-20261201-ui/`（便携 ZIP、更新 ZIP 与 SHA-256），未签名、未上传。


### 上一版：0.8.3-dev1（账号导入无损增强）

账号导入的无损增强开发版：把 PCL2 / HMCL 中 HCMCL 能表示的账号字段尽量完整迁移。

- **PCL2 档案信息**：解析加密的 `CacheMs/CacheMsV2ProfileJson`，补齐角色名称、UUID、
  当前皮肤、披风与皮肤模型；`LoginMsJson` 里同一角色的占位不再重复。
- **HMCL 离线皮肤模型**：新旧格式的 `skin.type` / `textureModel` 都会迁移为经典 / 纤细模型；
  本地皮肤文件与内置贴图资源不复制。
- **名称回退**：HMCL 元数据、私密数据与旧版扁平记录的 `profileName` / `displayName` /
  `username` 都参与回退，减少只缺名称就被判无效的账号。
- **提交不丢皮肤**：离线账号的皮肤 / 披风 URL 与模型会随导入落库；在线账号在远端档案
  未给出贴图时保留来源中的可用字段。
- **边界不变**：PCL 正式版与 HMCL 的微软 OAuth 客户端 ID 不在账户文件中，缺少时仍要求
  重新登录，不会用 HCMCL 默认客户端代替。
- 版本号：`0.8.3-dev1`（Android `versionCode` 9870）。

### 上一版：0.8.3（Microsoft Store 上架准备）

面向 **Microsoft Store** 的分发准备版：功能不变，改的是「打包成商店包之后必须换掉的行为」。
商店包可以产出，**尚未提交认证**。

- **包形态下更新交给商店**：以 MSIX 包身份运行时，检查更新不再提示自建源的新版本，
  下载 / 自动安装通道直接拒绝并提示去 Microsoft Store 更新。
- **MSIX 清单补齐 Windows 10 2004+ 的标记**（`uap10:RuntimeBehavior` + `uap10:TrustLevel`），
  与原有的 `EntryPoint` 并存；缺这两个属性时会被当作 appContainer，装完启动即崩。
- **商店包产出方式**：`scripts/package-msix.ps1 -Store` 打单架构商店包，
  `scripts/package-msix-bundle.ps1` 合成 `.msixbundle` / `.msixupload`；
  CI 配置三个仓库变量（`STORE_IDENTITY_NAME` / `STORE_PUBLISHER` / `STORE_PUBLISHER_DISPLAY_NAME`）
  后自动产出，未配置时跳过。商店包不进 Release，只作为 Actions 产物交付。
- **版本号**：`0.8.3`（Android `versionCode` 9860）。
- **上架操作手册**：[`docs/store-submission.md`](./docs/store-submission.md)
  （含 Partner Center 步骤、清单要点、AppData 重定向等这个应用特有的坑）。

> 商店版与直接下载版是**两套用户数据**：MSIX 会把 `%APPDATA%` 重定向到包私有目录，
> 重装 / 卸载会连带清理；默认游戏目录在「文档」下，不受影响。

### 更早：0.8.2（背景色自定义、启动检查移入载入界面、全平台自动化出包）

- **启动检查在载入界面里完成**：主页安全联网核对这类「启动时只做一次」的操作，现在由载入
  遮罩等它结束（最长 3 秒）再露出界面，遮罩上会显示「正在校验主页安全性…」。
  以前是界面先出来、侧栏首页图标再一边闪一边提示「正在核对」，看起来像还没准备完。
  超过 3 秒会先放行，检查在后台继续（结果照常更新）。
- **背景色自定义**（设置 → 通用 → 自定义背景色）：可选 1 / 2 / 3 种颜色 ——
  1 种为纯色，2 种为渐变并可选择**纵向 / 横向 / 斜向**，3 种为三色渐变，带实时预览。
  **仅在背景色真正生效时可调**：界面主题固定了背景、已设置自定义壁纸、或处于极简模式时，
  子控件会置灰并写明原因（总开关仍可关掉，避免卡在「开着但不生效」的死角）。
- **修复外壳整体下移**：主页曾出现「标题栏下一条空白带 + 启动按钮消失」。原因是外壳用
  `h-full` 依赖祖先高度链，被上游间距推下去的同时高度仍按 100% 计算，底部正好被裁掉。
  现在外壳固定为 `fixed inset-0`（钉在视口上），不再受任何祖先影响。
- **启动提速**：首帧静态骨架（不再闪白底）、入口 chunk 并行加载、页面按需加载
  （`App-*.js` 437 kB → 164 kB）、非首屏请求改到首个空闲帧。
- **全平台产物由 `build-tauri` 工作流构建**（推 `v*` 标签触发，汇总成 Draft Release）：
  - Windows：`.exe`（NSIS）与 `.msi`，各 x64 / x86 / arm64；`.msix` 三架构（自签名，附 `.cer`）
  - Linux：`.deb`（x86_64 / aarch64 / armv7l）、`.AppImage`（x86_64 / aarch64）
  - macOS：`.dmg`（Intel / Apple Silicon），**未签名**，首次打开需右键 →「打开」
- **Windows 三架构也能本机交叉编译**，不必等 CI：切 `INCLUDE` / `LIB` / `PATH` 到目标架构，
  联机内核按架构现编（`scripts/build-easytier-npcap-free.ps1 -Arch`），再 `--target` 打包。
  完整配方与坑见 [`AGENTS.md`](./AGENTS.md) 与 [`plan.md`](./plan.md) 第 65 节。

> MSIX 由 `scripts/package-msix.ps1` 调用 Windows SDK 的 `makeappx` 封装（Tauri 只支持 NSIS / MSI）：
> 侧载包安装前需信任随包的开发证书。各平台的验证边界见 [`plan.md`](./plan.md) 第 58–65 节。

### 已发布的 0.8.0（首个正式版）

线上正式版仍是 0.8.0，重点是把桌面三端的安装包补齐。

- **Windows**：x64 / x86 / ARM64，各提供 `.exe`（NSIS）与 `.msi`。
- **Linux**：x86_64 / aarch64 的 `.deb` 与 `.AppImage`；armv7l 的 `.deb`（交叉编译）。
- **macOS**：Intel 与 Apple Silicon 各一个 `.dmg`，**未签名**，首次打开需右键 →「打开」。
- **Android**：完整启动链路、可自定义的触控布局、多 Java 运行时（17 内置 / 21 / 25 下载）；APK 需自行对齐与签名，未随 0.8.0 出包。

安装包以 [Releases](https://github.com/JOHNNY-beep456/HungerCat_MineCraft_Launcher/releases) 中实际上传的文件为准。
只有 Windows x64 在本机做过安装与启动验证；x86 / ARM64、Linux armv7l、macOS 与 Android 均为构建层验证，见 [`plan.md`](./plan.md) 第 56 节。

Electron 版已归档到 `HCMCL_old/`（仅本地保留、不入库），不再随根项目构建。

## 功能特性

| 模块 | 说明 |
| --- | --- |
| 🪟 多平台 | Tauri v2 + Rust 内核，输出 Windows `NSIS`/`MSI`、Linux `deb`/`AppImage`、macOS `dmg` |
| 🎨 Apple Design | 液态玻璃材质、圆角、弹簧动画、动态渐变壁纸、浅色/深色/跟随系统主题；另有 Material Design 3、GitHub、WinUI、我的世界、PCL2、TUI 等风格 |
| 🔐 微软登录 | **设备代码流**，使用公共 client_id |
| 🌐 第三方登录 | Yggdrasil 外置登录（LittleSkin 等），支持自定义认证服务器地址 |
| 👤 账号管理 | 多账号、皮肤/披风展示、令牌自动刷新、账号切换；第三方账号头像经 LittleSkin 官方头像接口正确显示 |
| 💾 内存管理 | 已用内存 **每 30 秒动态刷新**；为游戏预留的内存自动 **不超过剩余可用内存** |
| 📦 版本管理 | Mojang 版本清单、版本列表/搜索/筛选、正式版与快照 |
| ⬇️ 下载引擎 | 资源/库文件并发下载、SHA1 校验、断点跳过、BMCLAPI 国内镜像 |
| ☕ Java 运行时 | 自动检测（JAVA_HOME/常见安装目录）、按版本主版本号匹配 |
| 🚀 启动引擎 | 自动构建 JVM 参数、子进程启动、实时日志、内存分配 |
| 🧩 版本隔离 | 每个版本独立的 saves/mods/config 目录（PCL 同款） |
| 🧵 加载器安装 | Fabric / Quilt 走官方 meta 接口免安装器；Forge / NeoForge 运行官方安装器一键安装 |
| 🛠 模组管理 | Modrinth（暂不支持 CurseForge）搜索、按版本/加载器匹配、一键安装到 mods 目录 |
| 📦 整合包导入/导出 | 导入 Fabric/Quilt 整合；导出支持勾选游戏设置、模组配置、服务器列表、存档、资源包、TACZ 枪支包、禁用模组、原理图 |
| 🎒 资源包 / 光影 | 资源包与光影的在线获取（Modrinth）+ 已安装列表管理、一键打开目录 |
| 🕹️ 离线模式 | 免账号离线登录（仅单机），离线 UUID 生成，与正版账号并存 |
| 🚀 国内加速 | 下载镜像可在设置中切换：Mojang 官方 / BMCLAPI 国内镜像（资源、库、客户端 jar 全覆盖） |
| ⚙️ 设置 | 主题、内存、镜像、并发数、Java 路径、游戏目录等持久化 |
| 🎵 网易云歌词浮层 | 实验性（默认关闭）：读取系统媒体会话里网易云音乐的「正在播放」，在游戏内 HUD 浮层上逐句显示歌词（仅 Windows；歌词经网易云接口实时获取） |
| 📱 Android | 进程内 JNI 启动 JRE（17 内置，21/25 按清单下载），LWJGL for Android 图形桥；可自定义触控布局（摇杆 / 键盘 / 陀螺仪）、游戏内输入法、运行时管理 |
| 🧱 覆盖安装 | Windows NSIS 可识别并清理旧 Electron 版与其它版本，复用原安装目录、保留用户数据 |

## 技术栈

- **桌面框架**：Tauri v2（Rust 后端 + 系统 WebView 前端）
- **构建**：Vite 5 + TypeScript（`vite.tauri.config.mts`）
- **界面**：React 18 + Tailwind CSS 4 + `motion`（弹簧动画）；主样式集中在单文件 `src/renderer/src/index.css`
- **打包**：Tauri Bundler（NSIS / MSI / deb / AppImage / dmg）+ Gradle（Android）
- **移动端**：进程内 JVM（JNI）+ LWJGL for Android + 自研 Kotlin 触控层（`HCMCL PE/`）
- **第三方认证**：Yggdrasil API + authlib-injector（自动下载并注入 JVM 参数）
- **头像服务**：LittleSkin 官方头像接口 `littleskin.cn/avatar/player/{name}`（含皮肤纹理裁切兜底）

## 目录结构

```
src-tauri/
├── src/                    # Rust 后端（组合根：lib.rs / main.rs）
│   ├── runtime.rs          # 启动编排（桌面 spawn 子进程 / Android 进程内 JVM）
│   ├── downloads.rs        # 下载与校验
│   ├── auth.rs             # 微软登录（设备代码流）
│   ├── account_import.rs   # PCL2 / HMCL / 官方启动器 / Modrinth App 账号导入
│   ├── launcher_sources.rs # 官方启动器与 Modrinth App 的默认位置、实例扫描与导入
│   ├── java_runtime.rs     # Java 检测与多运行时
│   ├── android_host.rs     # Android Activity 与图形桥（JNI）
│   ├── android_jvm.rs      # 进程内 HotSpot 与输入事件
│   ├── android_runtime.rs  # Android Java 运行时下载与校验
│   ├── homepage/           # 自定义主页与会话
│   ├── modpack/            # 整合包导入导出
│   ├── multiplayer/        # 联机（大厅 / 信令 / 语音中继）
│   └── services.rs         # 发布清单与更新通道选择
├── installer-hooks.nsh     # NSIS 覆盖安装与旧版清理钩子
└── gen/android/            # Android Gradle 工程
src/
├── renderer/src/           # React 前端（pages / components / i18n / index.css）
├── shared/                 # 跨端类型契约
└── tauri/                  # 前端调用 Rust 命令的 bridge
HCMCL PE/                   # Android 自有源码（引导 Java + 手写 Kotlin）
assets/store/               # 商店列表素材（9:16 竖版海报，不进打包产物）
```

> 架构、各板块职责、i18n 规范与构建调试流程详见 [docs/](./docs/README.md)。

## 开发与构建

```bash
# 安装依赖
npm install

# 开发模式（Tauri，热更新）
npm run dev

# 类型检查（web tsconfig）
npm run typecheck

# 前端构建到 out/tauri
npm run build:tauri:web

# 当前平台完整构建 + 打包（Windows 出 NSIS + MSI）
npm run build:tauri
```

### Windows（本地三架构）

需要 Visual Studio Build Tools；本机缺 `combase.lib` 时用 `.local/sdk-shim` 垫片补齐，
ARM64 还要 LLVM 的 `clang`：

```powershell
$env:NODE_OPTIONS = ''          # 避开沙箱删除钩子，否则 vite 清 out/tauri 会超时

npx tauri build --bundles nsis,msi                                     # x64
npx tauri build --target i686-pc-windows-msvc    --bundles nsis,msi    # x86
npx tauri build --target aarch64-pc-windows-msvc --bundles nsis,msi    # ARM64
```

产物在 `src-tauri/target/<triple>/release/bundle/{nsis,msi}`（x64 不带 triple 前缀）。
**MSI 要求版本号没有非数字预发布段**：`0.8.0` 能出包，`0.8.0-beta12` 与 `0.8.1-dev1` 都会被 wix 拒绝。

### Linux / macOS（GitHub Actions）

由 `.github/workflows/build-tauri.yml` 构建，推送 `v*` 标签触发，产物汇总到草稿 Release：

- Linux：x86_64 / aarch64 出 `deb` + `AppImage`，armv7l 交叉编译出 `deb`
- macOS：Intel 与 Apple Silicon 各一个 `dmg`（未签名）

### Android

```powershell
$env:ANDROID_HOME='F:\Android\Sdk'
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:NDK_HOME="$env:ANDROID_HOME\ndk\27.2.12479018"
$env:NODE_OPTIONS=''

npm run android:runtime      # 先把 JRE 原生库与 LWJGL for Android 装进 jniLibs/assets
npm run android:build:arm64  # 或 android:build:x86
```

`tauri android build` 出的是未签名 APK，需要自行 `zipalign` + `apksigner`；同一应用升级必须沿用同一签名。

> SDK 垫片、证书、交叉编译这些环境坑都记在 [`AGENTS.md`](./AGENTS.md)。

## 微软登录原理（免申请）

使用微软 OAuth 2.0 **Device Code Flow（设备代码流）**，无需注册任何 Azure 应用：

1. `POST https://login.live.com/oauth20_connect.srf`，使用公共 client_id `00000000441cc96b`（任天堂 Switch 版 Minecraft，免申请、社区广泛验证可用），scope 为 `service::user.auth.xboxlive.com::MBI_SSL`
2. 用户访问 `microsoft.com/link` 输入一次性代码并授权
3. 轮询 `login.live.com/oauth20_token.srf`（携带设备码响应返回的 Cookie）取得微软访问令牌
4. 令牌链：**Xbox Live (XBL) → XSTS → Minecraft 服务 → 玩家档案**

官方 Minecraft Launcher 的 client_id `000000004C12AE6F` 为等价备选方案，在 `src-tauri/src/auth.rs` 中可一行切换。

## 第三方登录原理（Yggdrasil）

除微软正版登录外，还支持 LittleSkin 等基于 **Yggdrasil 协议** 的第三方正版认证服务器：

1. 登录时调用 `{server}/authserver/authenticate` 校验邮箱/密码，取得 `accessToken` 与 `clientToken`，并从 `textures` 属性解析皮肤/披风。
2. 首次启动前自动下载 **authlib-injector.jar**（含国内镜像双回退），并以 `-javaagent:authlib-injector.jar={server}` 注入 JVM 参数。
3. 进入游戏后，皮肤、玩家头颅与服务器鉴权都会打到该第三方认证服务器。
4. 账号头像优先从 LittleSkin 官方接口 `littleskin.cn/avatar/player/{name}` 获取，失败时回退到皮肤纹理裁切头部。

> 提示：使用 Yggdrasil 外置登录时，游戏可能需要对目标服务器配置对应的「外置登录模式」，且第三方账号无法进入开启正版验证的服务器。

## 说明

- 首次启动某一版本时，会从镜像源下载该版本的资源、库文件与客户端 jar（数百 MB），随后再次启动会跳过已下载文件。
- 模组/资源包/光影通过 Modrinth 安装；CurseForge 需要申请 API Key，故默认未接入。
- Forge / NeoForge 通过运行官方安装器（需 Java）生成版本；支持现代版本（1.13+），旧版（≤1.12.2）的 Swing 安装器暂不支持无头安装。
- 离线模式仅用于单机游戏，无法进入开启正版验证的服务器。
- 内存分配上限由系统剩余可用内存动态限制，避免启动时预留内存超出系统内存导致卡死。
- **Android 版**：图形层只有 GL4ES 一套转发，没有渲染器切换与分辨率缩放；摇杆输出的是离散方向键组合（图形层没有轴通道，不冒充模拟量）；Forge / NeoForge / OptiFine 依赖桌面 `java -jar` 安装器语义，手机上不提供安装入口；退出游戏后的二次启动尚未验证。
- **Windows 覆盖安装**：NSIS 安装器会识别旧 Electron 版与其它版本目录，复用原安装目录并保留 `%APPDATA%\HungerCatLauncher` 数据；卸载或清理失败时中止安装，不会形成两版并存。

## License

本项目以 **GPL-3.0-or-later**（GNU General Public License v3.0 或更新版本）发布，
完整条款见 [LICENSE](./LICENSE)。SPDX 标识：`GPL-3.0-or-later`。

- 可以自由使用、修改、分发本项目，包括商业用途。
- 分发修改版或衍生作品时，须同样以 GPL-3.0-or-later 开源，并提供完整对应源码。
- 须保留版权声明与许可证文本；本软件不提供任何担保（见许可证第 15、16 条）。

> 2026-11-30 之前发布的版本使用「HCMCL 自定义开源许可协议 v1.0」；自本次起统一改为
> GPL-3.0-or-later。按旧协议已获得的授权不受影响。
