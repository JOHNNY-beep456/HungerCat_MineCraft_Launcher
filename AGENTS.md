# AGENTS.md

给在本仓库工作的 AI / 协作者的**操作规则**。架构与目录说明见 [`docs/`](./docs/README.md)，
这里只写「会咬人的地方」和「怎么验证」。**踩过的坑都带现象与根因，别只抄结论。**

---

## 0. 三十秒速览

| 项 | 值 |
| --- | --- |
| 技术栈 | 主产品为 Tauri v2 + Rust + React/TypeScript；**Electron 版已归档到 `HCMCL_old/`（2026-11-14），不再随根构建**，仅作对照；Lite 为独立产品 |
| 样式 | **单文件** `src/renderer/src/index.css`（8000+ 行）+ Tailwind 工具类；皮肤靠 `[data-skin]` 切换 |
| 服务端 | PHP，位于 `server/`，**gitignore，不入库**，手动部署 |
| 当前版本 | 以 `package.json` 为准；当前 `0.9.1`（Android versionCode 10070），批次进度及验证时间点见 `plan.md` 第 43–122 节 |
| 社区版 | HCMCL CE 在独立仓库 `JOHNNY-beep456/HCMCL-CE`；本地 `HCMCL CE/` 是独立 Git 仓库，父仓库 `.gitignore` 已排除，禁止在父仓库内提交其文件；CE 已合并进原服务端（`server/ce/` 模块、`server/pages/` 页面、`api.php` 的 `/api/v1`、`data.json` 的 `ce` 字段、`server/admin/` 审核标签） |

```bash
npm run dev                # Tauri 开发（热更新）
npm run typecheck          # 必跑：web tsconfig（Electron 的 node tsconfig 已随归档移走）
npm run build:tauri:web    # 前端构建到 out/tauri
npm run build:tauri        # Tauri 完整构建 + 打包（Windows 出 NSIS；MSI 需要纯数字预发布段）
```

`HCMCL_old/` 内是 Electron 版完整源码、electron-builder / electron-vite 配置、打包脚本
（`build-all.mjs` 等）与只读对照测试；其内部相对路径保持原样，直接进该目录即可对照阅读，
不再从根目录运行。mac 构建工作流随归档移到 `HCMCL_old/build-mac.yml`（已停用）。

---

## 1. 硬性纪律

1. **不提交 `server/`**（含 SMTP 密码、管理员哈希）。用户要求"服务端文件"时，一律放进 `server/`。
2. **不擅自 `git commit` / `push`**，除非用户明确要求。
3. **不谎称已验证**。本机 **Electron 启动即退出**，Electron 界面与两宿主完整外观对照仍未实机确认；
   Tauri / SDL 的局部原生证据按实际平台、源码快照与场景记录，不能套用 Electron 的限制，也不能外推为全功能验收。
   未覆盖项必须写明「未验证」并给出依据，禁止用"应该没问题"糊过去。
4. **不为了推送而关闭证书校验**（`GIT_SSL_NO_VERIFY` / `sslVerify=false`）。
   本网络下 `git push` 报 `schannel: CRYPT_E_NO_REVOCATION_CHECK (0x80092012)`
   （无法访问证书吊销列表）——这是环境问题，**请用户在有条件的环境推送**，不要偷偷绕过。
5. 注释与界面文案用**中文**；i18n 三语（zh-CN / zh-TW / en）必须齐全。
6. 只改必要范围。用户说"只修这一处"就**不要**顺手重构别的模块。
7. 用户说"不要做测试了"时，就不跑功能测试，只做语法/构建校验。

---

## 2. Windows 文件完整性（Medium）—— **最容易踩且最费解**

**现象**：`electron-builder` 打包失败，报
`⨯ Exit code: 2. Command failed: ...-setup.exe`（像是安装包坏了，其实不是）。

**根因链**：工作区目录带 **Low** 完整性标签 → 新生成的文件继承 Low → NSIS 中间安装器是 Low 进程 →
写不进 `%TEMP%`（Medium）→ 安装器启动即退出码 2 → 整个 `--win` 步骤失败。

**正确做法（整棵树一起提，缺一不可）**：

```bash
icacls "<项目根>" /setintegritylevel "(OI)(CI)Medium" /T /C
npm run fix:integrity        # 只修 release/
npm run fix:integrity:all    # 整棵树（一次性修复）
node scripts/fix-artifact-integrity.mjs --check   # 只检查，有 Low 则退出码 1
```

**反面教材**：只把 `release/` 设为 Medium 会让构建**更糟** ——
`node_modules` 里的 `app-builder.exe` 仍是 Low，Low 进程写 Medium 目录被拒（写高）：
`⨯ mkdir ...\release\win-unpacked: Access is denied`。必须让构建工具自身也变成 Medium。

> Git Bash 会做路径转换，`icacls /setintegritylevel` 需加 `MSYS_NO_PATHCONV=1`。

---

## 3. 构建与发布

- 主项目的 Node.js 版本由根 `package.json` 的 `engines.node` 指定，`build-tauri.yml` 各平台用 `node-version-file: package.json` 读取。构建前用 `node -v` 核对本机版本，npm 默认只对版本不符发出警告。`@types/node` 独立发布，升级时核对同主版本可用的类型包，同步根项目、`packages/plugin-cli` 和锁文件。
- npm 12 在 `npm ci` 时可能拒绝锁文件中与当前注册表不同源的旧镜像地址（`EALLOWREMOTE`）。更新锁文件时可用 `--omit-lockfile-registry-resolved`，保留 `integrity` 和本地工作区链接；用干净目录执行 `npm ci` 及前端构建验证。已有 `node_modules` 时增量安装可能不会触发这个问题。
- **Windows 构建 / 测试的两道坎**（2026-11-14 定位，2026-11-22 再次确认后者仍在）：
  - ~~`LINK : fatal error LNK1181: 无法打开输入文件“combase.lib”`~~ —— **0.8.2 已从根上修掉**：
    根因不是 SDK 缺文件，而是 `src-tauri/src/lyrics/native.rs` 自己写了
    `#[link(name = "combase")]` 声明 `RoInitialize` / `RoUninitialize`，而现代 Windows SDK
    **本来就不提供 `combase.lib`**（combase.dll 是系统组件，只有 DLL 没有导入库）。
    本机曾用 `.local/sdk-shim/combase.lib` 垫片绕过，CI 上没有垫片就直接红。
    现在改为 `windows::Win32::System::WinRT::RoInitialize`（Cargo.toml 的 windows features
    需含 `Win32_System_WinRT`），链接走 crate 自带的 umbrella 库，**不再需要任何垫片**。
    `.local/sdk-shim` 可以留着不用，但新代码不要再 `#[link(name = "combase")]`。
  - 链接过后测试 exe 启动即 `0xc0000139 (STATUS_ENTRYPOINT_NOT_FOUND)`：**测试可执行文件没有应用清单**，
    静态导入的 `comctl32.dll!TaskDialogIndirect` 只会绑定到 System32 的 v5.82（无此导出）。
    修复：`src-tauri/build.rs` 在 Windows target 输出
    `cargo:rustc-link-arg=/MANIFESTDEPENDENCY:…Common-Controls v6…`，让测试 / cdylib 链接自带 v6 依赖。
    诊断时先别信「SDK 已补齐」——用 `dumpbin //imports` + `mt -inputresource` 核实。
- **`tauri build` 的前端阶段可能被 Node 安全删除垫片拦住**（2026-11-22）：
  现象是 `beforeBuildCommand \`npm run build:tauri:web\` failed`，栈里是
  `[safe-delete] 操作失败: spawnSync …genie-trash…win32-x64.exe ETIMEDOUT`，
  根因是 vite `prepareOutDir` → `emptyDir` → `fs.rmSync` 被注入的 `NODE_OPTIONS=--require …shim` 劫持去走回收站。
  **这不是项目代码问题**：构建命令内临时清空该变量即可（只影响清空自身产物目录）：
  ```powershell
  $env:NODE_OPTIONS = ''; npx.cmd tauri build --bundles nsis
  ```
  别为此改 `vite.config` 的 `emptyOutDir`，也别删 `out/` 里别人的东西。
- **全平台出包在 `.github/workflows/build-tauri.yml`**，触发条件是 **push tag `v*`**
  （或手动 `workflow_dispatch`）。mac 本机做不了（要 `hdiutil` / `codesign`），Linux 的
  `.deb` / `.AppImage` 也依赖对应工具链；**Windows 三架构本机都能编**（2026-11-28 实测
  0.8.2 的 x64 / x86 / arm64 各出 `nsis` + `msi`，配方见 plan.md §65）。CI 的价值是把三端
  与 MSIX 一次汇总，不是「本机编不出来」。
  - Windows job 用 `ilammy/msvc-dev-cmd` 切目标架构（x64 / x86 / amd64_arm64），
    否则 `LIB` 会指向 x64 的 `kernel32.lib`；arm64 还要把 `C:\Program Files\LLVM\bin` 加进 PATH
    （ring 的汇编需要 clang）。
  - 打标签会汇总成 **Draft Release**，工作流按标签去掉 `v` 后精确匹配 `CHANGELOG.md` 的 `## 版本号（日期）` 标题，缺少条目会停止汇总。即使个别架构失败也可能生成草稿，发布前要核对作业和附件。
  - 发布矩阵为 Windows x64 / x86 / arm64、Linux x86_64 / aarch64 / armv7l、macOS x86_64 / aarch64。armv7l 仅出 deb；Linux / macOS 由 Actions 构建。该工作流**不构建 Android**；同步 versionCode 不代表 Android APK 已出包。
  - **更新日志 / Release 正文只写更新日志条目**：GitHub Release 与 `CHANGELOG.md` 的对应版本小节只保留版本标题与
    更新日志列表，**不要**附加「说明」「产物」等段落（产物清单直接看 Release 附件）；`README.md` 也只写项目介绍与
    最新版更新日志，不再保留旧版本日志。需要替换 Release 正文时用
    `gh release edit <tag> --notes-file <临时文件>`（通过 `releases/tags/<tag>` 的 `id` 走 API 核对 body），改完删除临时文件。
  - **联机内核必须按架构在 CI 里现编**：`resources/easytier/` 不入库，而
    `tauri.windows.conf.json` 又把它列为 bundle resources —— 缺文件时 Tauri 直接报
    `resource path ... doesn't exist` 而中止（0.8.2 的首次 CI 就是这么红的）。
    Windows job 先用 `build-easytier-npcap-free.ps1 -Arch <arch>` 构建（结果走 actions/cache），
    再由 `scripts/ci-windows-resources.mjs` 校验存在性与 **PE machine**：
    x64 缺失直接失败；x86 / arm64 缺失则**删掉 resources 映射**降级出包并打 `::warning::`。
    仓库里现有的 `resources/easytier` 只有 x64（历史包把 x64 内核塞进 x86/arm64 属既有缺陷，
    运行时会因架构不符被判「文件损坏」）。
- **MSIX 不在 Tauri 的打包目标里**（只有 `nsis` / `msi`）。本仓库用
  `scripts/package-msix.ps1` 调 Windows SDK 的 `makeappx` 手工封装：
  - 包内结构与 NSIS 安装后的文件一致：`hcmcl-tauri.exe` + `easytier/*.exe` + `Assets/*.png`
    + `AppxManifest.xml`（`Windows.FullTrustApplication` + `runFullTrust` 受限能力）。
  - 图标用 `src-tauri/icons/icon.png`（1024²）按 contain 缩放出 50 / 44 / 71 / 150 / 310 / 310×150。
  - **Manifest 的 Version 必须是四段纯数字**：脚本拒绝带 `-` 的预发布版本。
  - CI 里用 `-Sign` 生成**每次构建都不同**的自签证书并导出 `.cer`：
    用户装包前要信任该证书；上架 Store 必须把 `Publisher` 换成 Partner Center 的标识。
    不要把自签 `.pfx` 传到产物里。
  - MSIX 的沙箱语义与 NSIS 不同（安装钩子不执行、写安装目录会被重定向），
    **安装行为未实机验证**，只验证了结构（makeappx pack / unpack 双向通过）。
- **Tauri 安装包覆盖旧 Electron 版**（2026-11-14 已用真实 Electron HKLM 安装实测通过）：
  - 旧 Electron 的注册身份不是 `com.hungercat.launcher`，而是 GUID
    `92545c4c-67bc-5d37-9e32-fd7da970a258`。卸载键位于
    `Software\Microsoft\Windows\CurrentVersion\Uninstall\<GUID>`；安装路径要读
    `Software\<GUID>` 的 `InstallLocation`。`src-tauri/installer-hooks.nsh` 分别查 HKCU / HKLM，
    NSIS `installMode` 必须为 `both`，复用旧目录并传对应的 `/currentuser` / `/allusers`。
  - 卸载器先复制到 `$PLUGINSDIR`，再以 `_?=` 同步执行 `/S /KEEP_APP_DATA --updated`，
    有界等待旧主程序消失（60×500ms）；卸载失败或残留必须中止安装，不能静默形成两版并存。
    目标目录之外的旧 Tauri 安装也会清理，但不删除应用数据。
  - `CheckIfAppIsRunning` 必须在 PREINSTALL 宏中展开；放在文件顶部函数会因
    `nsis_tauri_utils` 插件尚未注册而编译失败。它负责处理旧版运行中的占用，静默安装结束旧进程，
    GUI 模式先询问；标准用户 UAC、HKCU Electron 和 GUI 弹窗仍未实机验证。
  - 本机以真实 `0.7.5-alpha3` Electron 安装到 `C:\Program Files\HungerCat MineCraft Launcher`，
    再装 `8.0.0-dev1`：旧 GUID 项与主程序移除，新版留在原目录；错误版本另装的 Tauri 及其 HKCU
    卸载项也被清理，两个真实用户数据目录保持存在。最终包再次 `/S` 烟测后只有一个 HKLM 新版安装项。
  - 静默安装烟测用 PowerShell `Start-Process -Wait -ArgumentList '/S'`；`installMode=both` 后
    直接从 Git Bash 启动可能报 `Permission denied`（提升权限需求），不能据此认定包损坏。
  - 用户数据迁移在 `src-tauri/src/storage/migration.rs`：旧 Electron 在 `app.ts` 调用
    `app.setName('HungerCatLauncher')`，所以真实目录是 `%APPDATA%\HungerCatLauncher`，不是带空格的
    产品名。无新状态文件时首启迁移；已有状态文件但未迁移过时也会一次性补迁，成功落盘后写
    `.electron-migration-v1.json`，避免重复导入。补迁时新版非默认设置、现有账号及选中账号优先，
    默认项采用旧值。两条路径均用合成数据实测通过；合成夹具删除后真实目录已恢复。
  - 设置逐键白名单校验，账号字段白名单 + 凭据进 keyring，`uapis/ai` 两个 .bin 秘密经 DPAPI
    （Windows）/ basic_text 明文（Linux）解密进 `api:*` 槽位；homepages/wallpapers 有界复制
    （2000 文件 / 单文件 512MiB，不覆盖不删除）。macOS safeStorage（v10/v11）与
    feedback-session.bin 不迁移；CurseForge Key 在 Tauri 无对应字段，跳过。便携版 exe 旁 `./HCMCL`
    不在本模块范围。**迁移失败必须保留当前数据或回落默认数据，不能阻断启动**；测试构建不触发真实迁移。
- mac 产物默认**未签名**（`CSC_IDENTITY_AUTO_DISCOVERY: false`），首次打开需右键 →「打开」。
- **Windows arm64 没有原生下载器**：`resources/native/` 只有 `win32-x64` 与 `win32-ia32`
  两个 `.node`，没有 arm64 版 —— 与工具链无关（本机 clang / arm64 MSVC 都可用），是没编没发。
  运行时会自动降级为 TS 下载器，功能等价但更慢。不要以为打包坏了。
- **多架构 Windows 打包**（2026-11-22 首次实测，2026-11-28 用 0.8.2 完整复验）：
  本机 MSVC 的 `lib\x86` / `lib\arm64` 与 SDK 的 `um` / `ucrt` 各架构目录都齐全，
  缺的只是**环境变量指错**——`LIB` 默认指向 x64。交叉编译必须显式切 `INCLUDE` / `LIB` / `PATH`：
  ```powershell
  $msvc='C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Tools\MSVC\14.44.35207'
  $sdk='C:\Program Files (x86)\Windows Kits\10'; $ver='10.0.26100.0'
  $env:INCLUDE="$msvc\include;$sdk\Include\$ver\ucrt;$sdk\Include\$ver\um;$sdk\Include\$ver\shared;$sdk\Include\$ver\winrt;$sdk\Include\$ver\cppwinrt"
  $env:LIB="$msvc\lib\arm64;$sdk\Lib\$ver\um\arm64;$sdk\Lib\$ver\ucrt\arm64"   # x86 换成 lib\x86 / um\x86 / ucrt\x86
  $env:PATH="$msvc\bin\Hostx64\arm64;$env:PATH"                                # x86 换成 bin\Hostx64\x86
  $env:NODE_OPTIONS = ''                                                       # 见上文回收站劫持
  npx tauri build --target aarch64-pc-windows-msvc --bundles nsis,msi
  npx tauri build --target i686-pc-windows-msvc    --bundles nsis,msi
  ```
  - **`combase.lib` 垫片已不需要**：自 `lyrics/native.rs` 改用 `windows` crate 的 `RoInitialize`
    后，`.local/sdk-shim` 不再是构建前提（2026-11-28 在无 `LIB`、无垫片下 `cargo build --release`
    链接通过）。原先「每个架构各生成一份 combase.lib」的步骤已从本文删除，**别再加回去**；
    历史 LNK1181 的成因见 §2 的说明。
  - **arm64 还要 clang**（ring 的汇编），否则 cc-rs 报 `failed to find tool "clang"`：
    本机在 `VC\Tools\Llvm\x64\bin`（**不是** `C:\Program Files\LLVM`，CI 上才是），
    把它加进 `PATH` 并设 `LIBCLANG_PATH` 指同一目录。
  - **x86 联机内核的 thunk-rs 会自己从 GitHub 下载 VC-LTL / YY-Thunks**：本网络常报
    `Download libraries from "https://github.com/Chuyu-Team/VC-LTL5/..." failed`。
    构建前设镜像即可，不要改脚本或关校验：
    ```powershell
    $env:VC_LTL_URL='https://ghfast.top/https://github.com/Chuyu-Team/VC-LTL5/releases/download/v5.2.2/VC-LTL-Binary.7z'
    $env:YY_THUNKS_URL='https://ghfast.top/https://github.com/Chuyu-Team/YY-Thunks/releases/download/v1.1.7/YY-Thunks-Objs.zip'
    ```
    编完记得把 `resources/easytier` 还原成 x64（先备份，脚本会直接覆盖）。
  - **联机内核必须按架构现编再打包**：`resources/easytier/` 是单一目录，三架构共用，
    所以只能「换内核 → 打包」串行做，编完**记得还原成 x64**，否则下次本机构建带入错架构内核。
    ```powershell
    .\scripts\build-easytier-npcap-free.ps1 -Arch x86    # 或 -Arch arm64 / x64
    ```
    `x86` 需要 `YY_THUNKS` 缓存（`thunk-rs` 只对 x64/x86 生效，`cfg(target_arch=="x86")` → `x86`，
    其余一律 `x64`），`arm64` **不经过 thunk-rs**。
    产物在 `easytier-src-*/target/<triple>/release/`，拷进 `resources/easytier/` 前先验 PE machine。
  产物在 `src-tauri/target/<triple>/release/bundle/{nsis,msi}`。**MSI 只被版本号的预发布段卡住**：
  `0.8.0-beta5` 的 `beta5` 不是纯数字，wix 直接失败；`0.8.0` / `0.8.2`（实测）三份 msi 都正常出包。
  `vcvarsall.bat` 的架构参数与 Rust triple 不是一回事：x86 用 `x86`，**arm64 交叉环境用 `x64_arm64`**。
  - 验证别只看「出包了」：`7z l` 列 NSIS、`7z x` 拆 MSI 的 CAB，逐一核对包内
    `easytier-core.exe` / `easytier-cli.exe` 的 **PE machine** 与主程序一致（0.8.2 三架构已核对）。
- **NSIS 安装器的退出码只有 0 和 1**（2026-11-26 核对生成的 `installer.nsi`）：模板全文没有
  `SetErrorLevel`，成功是 0；section 内 `Abort`（旧版清理失败、WebView2 下载失败、写文件被拒）是 1；
  **用户点「取消」同样是 0，和成功无法区分**。所以给 Microsoft Store 填「标准安装场景 / EXE 返回
  代码值」时不能按 MSI 语义写 1602 / 1618 / 3010——那只是声明，安装器永远不返回；
  它也没有单实例锁、从不要求重启。真要对齐标准码必须自定义 `bundle.windows.nsis.template`，
  在 `.onUserAbort` 等处 `SetErrorLevel`（Tauri 的 hook 宏插不进这些位置）。
- **Store 的「安装参数」填 `/S`**（NSIS 大小写敏感，`/s` 无效）。安装器实际支持 `/S` 静默、
  `/P` 被动、`/NS` 不建快捷方式、`/UPDATE`、`/currentuser` / `/allusers`、`/R` + `/ARGS=`，
  以及 `/D=<目录>`（必须是最后一个参数且不能加引号）。`INSTALLMODE` 默认就是 `both`
  （`tauri.conf.json` 没写时 Tauri 也是 both），所以两个范围参数都在命令行生效。
- **推送到 GitHub 时 schannel 报 `CRYPT_E_NO_REVOCATION_CHECK`**：这是网络侧吊销列表不可达，
  不是凭据问题。**不要关证书校验**；正解是换 TLS 后端并让它用系统根证书（校验照旧，只是不走 CRL）：
  ```powershell
  # 把 Windows 根/中间证书导出成 PEM 一次即可
  Get-ChildItem Cert:\LocalMachine\Root, Cert:\CurrentUser\Root, Cert:\LocalMachine\CA, Cert:\CurrentUser\CA |
    Where-Object RawData | Sort-Object Thumbprint -Unique | ForEach-Object {
      "-----BEGIN CERTIFICATE-----"; [Convert]::ToBase64String($_.RawData,'InsertLineBreaks'); "-----END CERTIFICATE-----"
    } | Set-Content "$env:TEMP\win-root-ca.pem" -Encoding ascii
  ```
  ```bash
  git -c http.sslBackend=openssl -c http.sslCAInfo="$TEMP/win-root-ca.pem" push origin main
  ```
  `gh api` 走 Go 的 TLS 栈，通常不受影响，可用它判断「网络通、只是 git 的 schannel 不行」。
- **Linux / macOS 由 `.github/workflows/build-tauri.yml` 构建**（本机只有 Windows 工具链）：
  - Linux：`ubuntu-22.04`（x86_64）+ `ubuntu-24.04-arm`（aarch64），出 `deb` + `AppImage`。
  - **Linux armv7l 只能交叉编译**（0.8.0 首次跑通，run `45819646535`）：托管运行器没有 armv7 硬件。
    `ubuntu-22.04` 上 `dpkg --add-architecture armhf`，再把 `/etc/apt/sources.list` 里每行 `deb `
    改写成 `deb [arch=amd64] `（否则 apt 认为 armhf 无源而静默跳过），另挂
    `ports.ubuntu.com/ubuntu-ports` 的 jammy 三组源（main/universe/restricted/multiverse），
    然后装 `libwebkit2gtk-4.1-dev:armhf` 等——`libc6-dev` 是 `Multi-Arch: same`，可以和 amd64 共存，
    不会再撞文件冲突。构建时设 `PKG_CONFIG_LIBDIR` 只指向 `/usr/lib/arm-linux-gnueabihf/pkgconfig`
    与 `/usr/share/pkgconfig`，`CC_/AR_/CARGO_TARGET_…_LINKER` 指向 `arm-linux-gnueabihf-*`。
    **只出 `.deb`**：AppImage 的 linuxdeploy / FUSE 运行时是架构相关的，交叉打包不成立。
  - macOS：**拿不到 arm64 运行器**（`macos-14` 报 `configuration 'macos-14-arm64-us-default'
    is not supported`，`macos-13` 已退役会一直排队），因此在 `macos-15-intel` 上**交叉编译**
    `x86_64-apple-darwin` 与 `aarch64-apple-darwin` 两个 target，各出一个 dmg。
  - **AppImage 打包会 panic**：`couldn't find a square icon to use as AppImage icon`——`bundle.icon`
    缺省候选里只有 `.ico`/`.icns`，没有方形 PNG。用 `npx tauri icon src-tauri/icons/icon.png -o <临时目录>`
    生成 32/64/128/128@2x 与 `icon.icns` 复制到 `src-tauri/icons/`，并在 `tauri.conf.json` 显式列出。
- **Android 由 `src-tauri/gen/android` 的 Gradle 工程构建**（2026-11-23 首次打通；x86_64 / x86 / arm64 均出包，arm64 自 0.8.0-beta10 起可用）：
  - 前置：Android SDK（`platform-tools`、`platforms;android-36`、`build-tools;36.0.0`）+ NDK `27.2.12479018`
    + JDK 17+；Rust 目标 `x86_64-linux-android` / `i686-linux-android` / `aarch64-linux-android`。
    本机 SDK 在 `F:\Android\Sdk`（非默认位置），构建前必须显式导出：
    ```powershell
    $env:ANDROID_HOME='F:\Android\Sdk'; $env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
    $env:NDK_HOME="$env:ANDROID_HOME\ndk\27.2.12479018"; $env:JAVA_HOME='C:\Program Files\Java\jdk-21'
    $env:NODE_OPTIONS=''
    npx.cmd tauri android build -t x86_64     # 或 -t i686 / -t aarch64
    ```
  - **JDK 的 PKIX 校验会挡住 Gradle 下载**：本机 TLS 由中间设备签发，JDK `cacerts` 不认，
    报 `unable to find valid certification path to requested target`。**不要为此关证书校验**，
    加 `$env:JAVA_TOOL_OPTIONS='-Djavax.net.ssl.trustStoreType=Windows-ROOT'` 让 JDK 直接用系统根证书库。
    若 `services.gradle.org` 仍被中断，从国内镜像（如 `mirrors.cloud.tencent.com/gradle/`）下 zip，
    再把 wrapper 的 `distributionUrl` 临时指向 `file:/…`（构建后记得还原）。
  - **必须关闭 Gradle 配置缓存**：`gradle.properties` 里保持 `org.gradle.configuration-cache=false`。
    维护版 `BuildTask.kt`（哈希锁定、调用 Tauri CLI）在执行期读 `project.providers`，开着会直接失败：
    `Invocation of 'Task.project' … unsupported with the configuration cache`。
  - `tauri android build` 出的是 **unsigned** APK，需自行对齐与签名：
    ```powershell
    zipalign -p -f 4 app-universal-release-unsigned.apk app-aligned.apk
    apksigner sign --ks <keystore> --ks-key-alias hcmcl --out <name>.apk app-aligned.apk
    apksigner verify --print-certs <name>.apk
    ```
    密钥在本机 `.local/android-keystore/`（`/.local/` 已 gitignore）。**同一应用升级必须沿用同一签名**，
    丢失后只能卸载重装。
  - `-t x86_64` 的产物文件名仍叫 `app-universal-release-unsigned.apk`（universal flavor + 只含该 ABI 的
    `abiFilters`），别误认为多架构包；用 `aapt2 dump badging <apk> | Select-String native-code` 核实。
  - **编译检查的任务名带 flavor**：改完 Kotlin 用 `:app:compileUniversalReleaseKotlin`；
    写 `:app:compileReleaseKotlin` 会报 ambiguous variant，报错文本像代码问题、实际是任务名不对。
    只改 Rust 时 `cargo check --target aarch64-linux-android --lib` 需要先导出
    `CC_aarch64_linux_android` / `AR_aarch64_linux_android` / `CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER`
    指向 NDK 27.2 的 `aarch64-linux-android24-clang.cmd`，否则报找不到 `aarch64-linux-android-clang`。
  - **出包前先把 `out/tauri` 挪走**：沙箱的删除钩子会卡在 `safe-delete ETIMEDOUT`，
    vite 清空目录失败导致整个 `tauri android build` 失败。改成 `Move-Item out\tauri .local\trash\…` 再构建。
  - **Android 已具备完整启动链路（0.8.0-beta11 起）**：JRE 原生库（含 `libjvm.so`）与 LWJGL for Android
    的 8 个图形库由 `scripts/prepare-android-runtime.mjs` 从 `.local/android-runtime/`（JRE tar + 
    `PojavLauncher.apk`，均已 gitignore）装进 `jniLibs/<abi>/`，类库镜像、`boot.jar` 与
    `assets/runtime/lwjgl/lwjgl-glfw-classes.jar` 进 `assets/runtime/`，再由 `src-tauri/src/android_jvm.rs`
    在进程内 `JNI_CreateJavaVM`。**构建 Android 前必须先跑 `npm run android:runtime`**。
  - **`useLegacyPackaging` 不能关**：进程内 `dlopen("libjvm.so")` 与 `java.library.path` 都需要
    `nativeLibraryDir` 下的实体文件，默认的「留在 APK 内直接映射」两条路都会落空。
  - **平台判据分两个**：`runtime::launch_supported()`（只排除 iOS）决定能否发起启动；
    `runtime::native_game_supported()`（仅桌面）决定是否走 spawn 子进程的桌面路径。
    `launch_start` 用前者，`spawn_process` / `detect_java` / 安装器用后者。
  - **Android 启动的三段式**：`runtime::start_in_process` 组装 spec → `android_host::show_game`
    （`ndk-context` 取 ART 的 JavaVM + Activity，经其类加载器在主线程调 `GameHost.start`）→
    `surfaceCreated` 里先 `JREUtils.setupBridgeWindow` 再起游戏线程 → JNI `nativeStartGame` →
    `android_jvm::launch` → `hcmcl.Boot.launch`。**顺序不能改**：GLFW 在建窗时就要拿到 `ANativeWindow`。
  - `net.kdt.pojavlaunch.utils.JREUtils` 的包名/类名由 `libpojavexec.so` 的 `Java_...` 符号决定，
    改动它等于让图形桥静默失效。
  - **触控层（0.8.0-beta12 起）**：`top.johnnyblog.hcmcl.controls` 是自研实现，与 FoldCraftLauncher
    没有任何代码关系（只参考了「虚拟按键可自定义」这一功能形态），不要往里粘第三方源码。
    布局是自有 JSON（`hcmcl.controls/1`，坐标 0..1 相对值）放在 `filesDir/controls/*.json`，
    与游戏数据分离；默认布局写在 `ControlLayout.default()`，不要在别处再复制一份。
    **FCL 是 GPL-3.0，代码级借用会传染**：用户明确要求「不得被认定为衍生作品」，
    参考来源只允许是公开文档、设备上的行为观察、Minecraft/LWJGL/OpenJDK 公开规范。
    边界与七项可对照差异写在 [`docs/android-fcl-parity.md`](./docs/android-fcl-parity.md)，新增触控能力前先读它。
  - **布局管理（0.8.0-beta16 起）**：编辑模式可复制当前布局为新布局、改名、切换、删除，
    并可导出 / 导入 JSON 到 `getExternalFilesDir(null)/controls`（数据线可取）。
    **切换布局前必须 `releaseAll()`**——旧布局按住的键在新布局里没有对应控件，不松开就永久卡住。
    导入要校验 `schema`，重名加序号而不是覆盖；新建入口是「复制当前」，不要改成空白画布。
  - **`ControlsView` 里的 `layout` 字段会遮蔽 `View.layout(...)`**：在 `EditText(context).apply { … }`、
    匿名内部类等处直接写 `layout.name` 会解析到 View 的方法而编译失败。必须先
    `val current = this@ControlsView.layout`（`rename()` 与 `duplicateLayout()` 都踩过，别第三次）。
  - **输入事件的三个跳**：`ControlsView`（ART）→ `GameHost.native*` → `android_host` 的 JNI 入口
    → `android_jvm::input`（把 UI 线程附着到进程内 HotSpot）→ `hcmcl.Boot.key/look/mouse/scroll`
    → `org.lwjgl.glfw.CallbackBridge` → `libpojavexec` 的事件队列。中间任何一环都不能省：
    触控事件属于 ART，GLFW 队列属于 HotSpot，两者只能靠 JNI 连。
  - **引导 jar 自带 `org/lwjgl/glfw/CallbackBridge`**：随包类库里的同名类是残缺的（只有 `sendData` 桩），
    图形层真正注册的是 `nativeSendKey/nativeSendChar/nativeSendCursorPos/nativeSendMouseButton/
    nativeSendScroll/nativeSendScreenSize`。引导 jar 在系统类加载器上，父优先委派会盖住类库版本；
    七个发送入口由 `android_jvm::register_input` 用 `dlsym("noncritical_send_*")` 主动登记，
    并优先 `RTLD_NOLOAD` 取**已加载的那份** `libpojavexec.so`（否则会得到没有窗口的第二份实例）。
  - **`GameHost` 不能用 `setZOrderOnTop(true)`**：那会让 Surface 盖住整个窗口，触控层就看不见了。
    改法是游戏期间把启动器的 WebView `GONE` 掉，退出时恢复。
  - **窗口尺寸只有桌面版**（0.8.0-beta13）：`game_window_size::resolve_options` 的桌面分支要真实采样
    显示器与窗口装饰；Android 走 `mobile_decision()`，尺寸 = 屏幕（`GameHost.displaySize()` 经
    `android_host::display_size()` 取回，横向、取不到则 1280×720），`fullscreen` 恒为 false
    （Surface 已占满屏幕，传 `--fullscreen` 只会让 GLFW 去找不存在的显示器）。
    设置页的「游戏窗口尺寸」整行在移动端不渲染。
  - **`free_memory_mb()` 的 `/proc/meminfo` 分支必须同时覆盖 `linux` 与 `android`**：Android 的
    `target_os` 不是 `linux`，漏掉就会以「无法测量剩余内存」拒绝启动。
  - **屏幕尺寸查询必须带超时**（0.8.0-beta14）：`android_host::display_size()` 在独立线程里调
    `GameHost.displaySize()`，`recv_timeout(2s)` 超时回落 720P 并记日志。JNI 调用一旦挂住就没有下限，
    裸 `recv()` 会把「尺寸拿不到」变成「启动页永久转圈」——现象和真正跑起来之前的等待完全一样，极难区分。
  - **多 Java 运行时由 `src-tauri/src/android_runtime.rs` 决定（0.8.0-beta15）**：按版本清单的
    `javaVersion.majorVersion` 选 17（内置）/ 21 / 25（首次启动下载）。`SOURCES` 表只登记**核对过 sha256**
    的来源，下载走流式 + 长度与 SHA-256 双校验，失败删 `.part`；`.tar.xz` 用 `lzma-rs`（纯 Rust）解，
    不引入 liblzma 的 C 代码。解压后必须给 `lib/**/*.so` 与 `bin/*` 补 `0o755`——xz 包里的权限是 0644，
    `dlopen` 需要可执行映射。完整性判据是 `lib/server/libjvm.so` + `lib/modules` + `release` 三者齐全。
  - **`JNI_CreateJavaVM` 不可重入，且 bionic 按 SONAME 去重**：同名 `libjvm.so` 第二次 `dlopen` 只会拿到
    先加载的那份，所以自定义运行时要 `dlopen(<home>/lib/server/libjvm.so)` **绝对路径**。
    `android_jvm` 的 `ACTIVE` 记住「本次建 VM 的主版本 + 目录」，换版本时明确返回「重启应用后再启动」，
    不能悄悄跑在旧版本上。
  - **清单里的桌面路径参数必须丢弃**（0.8.0-beta16）：`jvm` 段的 `-Djava.library.path=` /
    `-Dorg.lwjgl.librarypath=` 指向桌面目录，JVM 取**最后一个**同名属性，留着会覆盖算好的值。
    同时在 `android_jvm` 里补 `-Dorg.lwjgl.librarypath`（LWJGL3 的 `SharedLibraryLoader` 与 JNA 各认
    自己的属性，只设 `java.library.path` 时 `stb`/`tinyfd`/`openal` 会在跑到一半才报找不到库）、
    `-Djna.tmpdir` / `-Dio.netty.native.workdir`（默认 `/tmp` 在 Android 不存在）、
    `-Dfml.ignoreInvalidMinecraftCertificates` / `-Dfml.ignorePatchDiscrepancies`、`-Dlog4j2.formatMsgNoLookups`、
    `-Dminecraft.launcher.brand/version`、`-XX:-UsePerfData`。
  - **Java 8 在 Android 上没有可用来源**（2026-11-25 复核四条路）：Pojav 的 `jre8-*` 全是
    for sandboxed iOS（Mach-O）；Pojav Android 版只在需登录的 Actions 产物里；Termux 的 JDK8 按 Termux
    前缀构建、不可重定位；FCL 源码树里的 jre8 是 **pack200 形态**（`lib/resources.jar.pack`），
    而 `unpack200` 自 JDK 14 起已移除。声明需要 8 的版本按 17 启动并在控制台写明原因，
    要真正支持还得补一份 `javac --release 8` 的引导 jar（现有是 class 61，且完整性判据是 `lib/rt.jar`）。
  - **Android 暂不支持中途停止游戏**：进程内 JVM 不能按信号终止，`System.exit` 会连启动器一起退出；
    `launch_stop` 在 Android 返回可读说明而不是假装停掉。
  - **文字输入是第四类事件**（0.8.0-beta17）：`Boot.text(String)` 整串进来按码点切开发给
    `CallbackBridge.sendChar`，**不要**改成逐字一次 JNI（中文输入法一次提交多个字符）。
    Kotlin 侧 `GameKeyboard` 用 1×1 透明 `EditText` + 自定义 `InputConnection`，
    文字**绝不能留在输入框里**——留在里面会让下一次 `deleteSurroundingText` 的字符数对不上。
    改 `Boot.java` 后必须同时升 `src-tauri/android-boot/VERSION`，否则已装设备不会重新解压 assets。
  - **`windowSoftInputMode` 必须是 `adjustNothing`**：`adjustResize` 会在弹出输入法时改变
    `Surface` 尺寸，触发一次 `surfaceChanged` 与画面重建；输入法应当浮在画面上而不是挤动游戏。
  - **摇杆输出仍是离散方向键**：随包 `CallbackBridge` 没有轴事件入口，`kind=stick` 只是
    圆形外观 + 可见死区，**不要**在文案或文档里写成「模拟摇杆」。
  - **陀螺仪要注销**：`Gyro.release()` 在 `GameHost.hide()` 里调用，漏掉会一直挂在 Activity 上；
    姿态差超过 30° 一律当噪声丢弃，否则切前后台会让视角甩飞。
  - **运行时删除的拒绝对**：内置 17（随 APK）与「本次会话已创建过 JVM 的那一版」都不能删；
    后者是因为 `libjvm.so` 已在进程里，删目录只会让下次启动拿到残缺运行时。
  - **体积隔离**：`jniLibs/` 与 `assets/runtime/` 只进 APK，桌面打包不读这两个目录，Windows / macOS /
    Linux 安装包体积不受影响。这两处均已 gitignore，由脚本再生成。
    **前端只需拦截 iOS**（`runtime.tsx` 的 `NATIVE_GAME_SUPPORTED` + `PlatformBlockedNotice`），
    设置页 Java 区块在移动端换成内置运行时说明。移动外壳由 `<html data-platform>` 驱动
    （`App.tsx` 强制底部导航、隐藏自定义标题栏与指针光晕）。
  - **Android 路径必须走 `path_alias` 的「末级严格、祖先放开」策略**：`/data/user/0` 与 `/data/data`
    是同一目录的两种写法，且 `/data` 只有执行权限、没有读权限。任何「逐级 `symlink_metadata` 拒绝链接」或
    「从 `/` 逐级 `openat`」的写法在 Android 上都会误判。当前规则：末级（启动器自建对象）任何平台都拒绝链接；
    祖先级只在桌面拒绝（`crate::path_alias::link_is_fatal(final_segment)`）；目录锚点打不开时退回 `O_PATH`
    （仍可 `openat`/`fstat`，只是不能枚举）。新增路径校验代码前先看 `modpack/access.rs` 的 `native` 模块。
  - **整合包成员允许改名，官方元数据按 URL 绑定**：中文社区包常给 `files[].path` 加中文前缀 /
    「 - 副本」等（如 `[螃蟹的路灯] ….jar`、`CozyUI+.zip`），安装目标仍用清单 path。
    `catalog::prepare_pack_modrinth` 走 `bind_modrinth_pack_by_url`（只按官方 URL 匹配版本文件、
    用官方 filename 建 BoundDownload），**不要**改回导出路径的「本地名 == 官方名」校验
    （`bind_modrinth_download` / `bound_modrinth_file` 的 filename 相等判断），否则改名包整体导入失败。
    本地安装名仍须过 `leaf()`；大小与 SHA-1/SHA-512 仍与官方元数据逐一对账。
  - **整合包加载器版本必须可往返**：导出清单要写实例里真实的加载器版本
    （Fabric / Quilt / Forge / NeoForge），**不要**写 `*` —— 导入侧 `validate_plan` 明确拒绝
    通配版本（`modpack/import.rs`）。导出识别加载器只按坐标 `group:artifact`
    （`net.fabricmc:fabric-loader`、`org.quiltmc:quilt-loader`、`net.minecraftforge:forge`、
    `net.neoforged:neoforge|forge`），不要退回「组名包含即命中」，否则会把
    bootstraplauncher 之类的同组依赖当成加载器。
  - **Forge 裸版本号在安装时补前缀**：Modrinth 清单写 `forge: "47.2.0"`、CurseForge 写
    `forge-47.2.0`，而 Maven 坐标是 `1.20.1-47.2.0`。`forge::parse_request` 只对
    「纯数字点分且不含横线」的 Forge 版本补 `{mc}-`；`latest`、已带横线的其它版本
    仍由 `matches_mc` 拒绝，不要放宽成「任何版本都补前缀」。
  - **删除实例必须带版本目录**：`manage:deleteVersion` 的第二参数是 `dirId`（同 `manage:mods`）。
    整合包可装进非生效目录，删除若省略 `dirId` 会落到当前生效目录，轻则「目录项不存在」，
    重则误删同名实例。新增实例级危险操作时同样要先确认目标目录。
  - **整合包来源随实例落盘**：从「资源下载」安装时，`instance.json` 会多一个
    `pack:{source,slug,versionId,versionNumber}`（只允许这四个键）。更新只认这份来源，
    本地 zip 导入没有来源就不显示更新；读侧 `modpack::source` 对缺失/损坏一律返回 `null`。
  - **便携版是真正绿色**：exe 旁普通文件 `portable.flag` + 数据根 `exe/HCMCL/` 同时成立才算便携
    （`storage.rs::portable_marker`），回退 `%APPDATA%` 时 `portable` 必须为 false；
    便携模式跳过 Electron 旧数据迁移。打包脚本 `scripts/package-portable.ps1` 会校验
    exe 与联机内核的 PE machine。
  - **Gradle wrapper 只在首次真正下载**：本机 `~/.gradle/wrapper/dists/gradle-9.6.1-bin/` 下已有完整解压副本，
    若 `gradlew` 又去 `services.gradle.org` 拉 zip（`Read timed out`），把已解压的 `gradle-9.6.1` 拷进 wrapper
    按官方 URL 算出的哈希目录并补 `gradle-9.6.1-bin.zip.ok`，即可离线复用，不必改 `distributionUrl`。
  - **Android 自有源码在 `HCMCL PE/`**（0.8.0-beta17）：引导 Java → `HCMCL PE/android-boot/`，
    手写 Kotlin → `HCMCL PE/app/src/main/java/`，由 `app/build.gradle.kts` 的
    `sourceSets`（`$rootDir/../../../HCMCL PE/app/src/main/java`）挂进 Gradle。
    **`generated/` 必须留在 `src-tauri/gen/android/app/src/main/java/`**：Tauri 每次构建会重新生成
    `Rust.kt` / `WryActivity.kt` 等同名类，搬出去就是两份定义、直接编译失败。
    `src-tauri/src/android_*.rs`、Gradle 骨架与 `scripts/*android*.mjs` 也不搬（Tauri 与 npm 脚本路径写死），
    原因与占用表见 `HCMCL PE/README.md`。改完 Kotlin 的验证命令不变：
    `.\gradlew.bat :app:compileUniversalReleaseKotlin`；只改引导 Java 时记得先跑
    `node scripts/build-android-boot.mjs`（`android:build` 不会自动重编 `boot.jar`）。
- **版本号涉及五个文件**，必须同时改：`package.json` 的 `version`、`package-lock.json` 的
  `version` 与 `packages[""].version`、`src-tauri/tauri.conf.json` 的 `version`、
  `src-tauri/Cargo.toml` 的包版本，以及 `src-tauri/Cargo.lock` 内 `hcmcl-tauri` 的版本。
  出 beta16 时就漏了 `package-lock.json`（停在 beta12 两处），而 versionCode 由 `build.gradle.kts`
  按版本名算 `8000 + beta*100`；**版本名里没有 `beta` 时它直接取 `tauri.conf.json` 的
  `bundle.android.versionCode`**，所以 `0.8.0`（9800）/ `0.8.1-dev1`（9810）必须手动往大里改，
  否则已装设备装不上。核对方式（把版本前缀换成本次的实际值）：
  ```bash
  grep -n '"version": "0.8.1-dev1"' package.json package-lock.json
  grep -n '^version = "0.8.1-dev1"' src-tauri/Cargo.toml
  grep -n -A2 'name = "hcmcl-tauri"' src-tauri/Cargo.lock
  grep -n '"version": "0.8.1-dev1"\|versionCode' src-tauri/tauri.conf.json
  ```
- **用户只说「打包 win x64」时版本号不动**：按当前版本号重新打 NSIS x64 包，同名安装包会被覆盖，
  之前记录的 SHA-256 随之失效，`plan.md` 里要改成最新一次的值并注明是同版本号重打。
- 提交前的最低验证：`npm run typecheck` + 全量 `node scripts/test-*.mjs` + `npm run build:tauri:web`。
- **商店列表素材在 `assets/store/`**（9:16 竖版海报 1080×1920 等），**不进任何打包产物**，
  只在 Partner Center 后台上传；改这些图不需要重跑构建，但别把它们塞进 `src-tauri/` 的
  `bundle.resources`。海报是渲染图，**不能**当作桌面截图用于列表（截图必须真实界面）。
  另外标题里出现 "Minecraft" 是认证风险点（见 `plan.md` §64.8），对外素材优先弱化该词。

---

## 4. 前端 / 样式陷阱

### 4.1 不要手写 `-webkit-backdrop-filter`

本项目的 CSS 构建会做**前缀去重**：同时写标准属性与前缀属性时，**只保留前缀版**，
标准属性被删掉 → 磨砂静默失效。**只写标准属性** `backdrop-filter`。

### 4.2 CSS 3D 模型：绝不用 `backface-visibility: hidden`

**现象**：玩家 3D 模型「随机缺一块」，且在整数角度停住时看得见。

**根因**：CSS 3D 没有 z-buffer，背面剔除靠「法线 · 视线」符号。面转到几乎侧对镜头时点积≈0，
浮点误差让判定**帧间翻转** → 面瞬间消失。自转动画是 `steps()` 离散的，长期停在整数角度，
正好把临界帧停得最久。

**做法**：封闭盒子**不要剔除背面**（远面由深度排序画在近面之后）。
回归测试：`node scripts/test-player3d.mjs`（会断言不该出现 `backfaceVisibility`）。

### 4.3 液态玻璃皮肤

- 控件（按钮/芯片/下拉）在 `[data-skin='mac']` 下曾被复位成**中性灰实块** → 难看。
  正解：**近实心白 + 镜边渐变 + 柔和阴影**（参考 Apple Liquid Glass 演示里纯白滑块的做法）。
- 双背景镜边技法：`padding-box` 层**必须不透明**，否则镜边渐变会铺满整个元素。
- 小件（开关滑块、分段选中珠）挂 SVG 折射 `backdrop-filter: url(#hc-liquid-glass)`；
  **不要**给大面积面板挂，`feDisplacementMap` 开销与面积成正比。
- 必须保留 `@supports not (backdrop-filter…)` 实色降级、`prefers-contrast: more`、
  `prefers-reduced-transparency` 分支。

### 4.4 i18n JSON 手改容易坏

追加键时注意**逗号**：锚点是中间项时，插入的每一项都要带尾逗号；锚点是最后一项则不能带。
**改完必须 `JSON.parse` 校验**再落盘。回归测试：`node scripts/test-i18n.mjs`。
`locales/ja/` 目前是空目录（既无 `meta.json` 也无分片），i18n 的自动发现不会把它当成可选语言；
新增键只需覆盖 zh-CN / zh-TW / en，但不要顺手删掉该目录。

### 4.4.1 新增一套皮肤要登记的地方

皮肤由 `settings.experimental` 单字段表达，少登记一处就会出现「下拉里没有 / 保存被拒 / 明暗不一致」：

1. `src/shared/types.ts` 的 `experimental` 联合类型（连同上方的说明注释）；
2. `src-tauri/src/storage.rs` 里 `validate_setting` 的 `experimental` 枚举——**漏了保存设置会被后端以
   「设置 experimental 的类型或取值无效」拒绝**；
3. `src/shared/settings.ts` 的 `SKIN_LOCKS`（皮肤若接管主题色 / 背景要登记，否则设置页不会置灰、
   壁纸仍会盖在皮肤背景上）；
4. `src/renderer/src/pages/settings/rows.tsx` 的 `SkinThemeRow` 下拉选项；
5. 三语 `core.json` 的 `settings.row.<id>`；
6. `src/renderer/src/index.css` 里以 `[data-skin='<id>']` 为作用域的一整段（模板见 `minecraft` / `ba` /
   `tui` 段）。

**移除皮肤**（如 0.8.8-dev6 移除 `pcl2`）：同时删掉上面 1–6 的登记、拖动条 / 滚动条两处规则，并在
`storage.rs::decode_state` 把旧快照里的该皮肤名迁移为合理的回落值（不能继续写回非法枚举，否则老配置会被拒），
再补一条旧配置迁移测试。**不要动账号导入里的 PCL2 来源**（那是账号格式，不是皮肤）。

没有浅色档的皮肤（终端观感的 `tui`）另外登记在 `@shared/settings` 的 `FIXED_DARK_SKINS`：
`store.tsx` 的 `theme` 判定据此直接走深色，CSS 里就不必逐条对抗浅色规则。

`tui` 是**命令行（终端）主题**（旧的两套终端皮肤已合并：原「命令行」改名 TUI，原蓝底字符框 TUI 已删除；
旧快照里的 `experimental: 'cli'` 在 `storage.rs` 的 `decode_state` 里迁移为 `tui`，新写入的 `cli` 被拒绝）。
按钮文字用 `.btn::before/::after` 包上 `[ ` ` ]`（伪元素是 flex 子项，要用负外边距抵消 `.btn` 的 `gap`）；
窗口底部那条可点击的 `PS C:\Users\名字>` 提示符由 `components/TerminalDock.tsx` 渲染（在 `App.tsx` 外壳的
纵向 flex 容器里作为最后一项，仅桌面且非极简时渲染），点击进入 `components/CommandConsole.tsx` 覆盖内容区
（`fixed top-12 bottom-0`，保留顶部标签栏以便拖动 / 关闭窗口）：`help` / `/?` 打印命令指南，`gui` 退出回正常的
TUI 界面，另有 `page` / `versions` / `launch` / `clear`。命令行下的启动复用 `useRuntimeActions().launch`，
与页面上的「启动」按钮同一条链路。中文落到 `NSimSun`（小字号点阵渲染）。

`ba` 是 **BA 主题（蔚蓝档案）**：浅色「晴空」+ 深色「夏莱夜色」**随系统明暗**，不放进 `FIXED_DARK_SKINS`；
角色图在 `src/renderer/src/assets/ba/`（含 `SOURCES.md`），版权归 NEXON Games / Yostar，不属 GPL 范围，
只用于主题装饰；装饰层 `components/BaThemeDecor.tsx` 放在 `.app-background` 内（含三角网格、斜向条纹 `.ba-decor-stripes`、
斜向光束与双光环），首页吉祥物水印由 `[data-skin='ba'] .launch-controls::after` 提供（浅色阿罗娜 `arona.webp`、
深色白子 `shiroko.webp`，勿改成 `overflow:hidden` 或把版本选择下拉裁掉），`::before` 则是启动卡片顶部蓝青饰条；
加载动画在 `components/ui.tsx` 的 `Spinner` 里按 `settings.experimental === 'ba' && mode !== 'minimal'` 用翻转的
阿罗娜 Q 版替换 `CatFishLoader`：正面 `arona-chibi.webp`（avatar2，水平镜像 `scaleX(-1)`），反面
`arona-back.webp`（avatar1，`rotateY(180deg)`），3D 翻转卡片用 `backface-visibility: hidden` 只针对这两张加载图
（不要套到 3D 玩家模型上）。BA 的斜切按钮 / 侧栏斜切选中项 / 标题蓝条 / 设置页蓝条都在 `index.css` 的 BA 段末尾：
主按钮与危险按钮用 `::before` + `clip-path` 斜切（文字保持正体、不裁切焦点框），侧栏选中项对 `.mica` 加 `clip-path`
并强制白字；通用 `.glass::before/::after` 隐藏规则必须排在 `.launch-controls` 的饰条 / 水印规则之前，别把水印隐藏了。
`mac`（液态玻璃）与 `frosted`（模糊玻璃）在 `pages/settings/rows.tsx` 的主题下拉中均可选。后者的根标记为
`data-skin="glass"` + `data-frosted="on"`；只匹配 `glass` 会误伤默认主题。两者的光源约定见 §4.20。

**BA 招募彩蛋（0.8.8-dev4，后续改为永久解锁菜单）**：

- 入口在 `pages/settings/UpdateSection.tsx`：仅 `experimental === 'ba' && mode !== 'minimal'` 时版本号 `.chip` 渲染成带
  `data-ba-egg="version"` 的按钮，2 秒内连续点击 7 次通过 `pages/ba-recruit/unlock.ts` 持久化解锁；`Sidebar.tsx` 的
  `NAV` 包含“抽卡”项，但 `visibleNav` 只在已解锁且当前为 BA 非极简模式时显示。解锁标记跨重启保留，切换到其它主题时隐藏。
  `router.tsx` 仍用 `React.lazy` 指向 `BaRecruitPage`（保持主包体积）。
- 页面与数据在 `pages/BaRecruitPage.tsx` + `pages/ba-recruit/`：
  - `data.ts` 是 18 名学生的本地名册（蓝 / 金 / 彩各 6，概率彩 3% / 金 18.5% / 蓝 78.5%，十连保底金+）与抽取逻辑；
    `portraits.ts` 静态导入 `assets/ba/portraits/*.webp`（白子复用 `assets/ba/shiroko.webp`），立绘来源 / 校验在 `SOURCES.md`。
    新增或替换学生时要同时改三语 `name/meta/desc`、立绘文件与 `SOURCES.md`。
  - `SignatureDialog.tsx` 是必须完成的签名板（Pointer Events + Canvas，未签不能确认）；**不要绕过签名直接抽取**。
  - `resources.ts` 通过 `window.api.mods.search('', kind, undefined, undefined, undefined, offset, 'all')` 真实查询
    **Modrinth / CurseForge**（蓝=resourcepack / 金=mod / 彩=modpack），先取第一页确定 `totalHits`，再随机翻页并随机挑选，
    过滤 `downloadable === false`；失败 / 空结果抛 `RecruitResourceError`，由页面提示重试且**不写入任何本地伪造资源**。
    不要为了离线可用改回本地写死名单；`sourceNote` 已向用户说明 CurseForge 需配置 API Key。
  - `storage.ts` 用 `localStorage` 键 `hcmcl.baRecruit.v1` 保存学生收藏（次数、时间、资源快照数组）、最近一次签名与最近 10 抽结果，
    以及 `history: RecruitHistoryEntry[]`（`id / at / count: 1 | 10 / signature / results`，旧→新追加，最多 `MAX_HISTORY_ENTRIES = 30` 条，
    整份状态超过 `MAX_HISTORY_STATE_CHARS = 3_000_000` 字符时从最旧条目丢弃）。读取时按 `Student` 与资源类型白名单校验，
    缺资源的旧记录直接忽略；**没有 `history` 字段的旧快照**会用 `lastResults / lastSignature / lastResultsAt` 自动补 1 条历史，
    但显式 `history: []` 表示用户已清空，不能再被迁移逻辑复活。历史只在签名成功 + 资源真实抽取成功后由 `applyRecruitResults()` 追加，
    `clearRecruitHistory()` 只清历史（保留学生与最近结果）；`emptyRecruitState()` 清空全部。刷新后「我的学生」与「历史招募」仍显示立绘与真实资源。
  - 页面顶部第三个页签「历史招募」（`RecruitHistoryView` + `HistorySessionCard`）倒序展示、每页 10 条可「加载更多」；
    结果卡与当前招募结果共用 `RecruitResultCard`（历史里可展开资源简介与原页链接）；签名缩略图点击弹出放大预览（Esc / 遮罩 / 关闭按钮），
    清空历史需二次确认。回归测试：`scripts/test-ba-recruit-history.mjs`（esbuild 打包真实 `storage.ts` 在 Node 内存 localStorage 上测迁移 / 校验 / 上限 /
    预算裁剪 / 清空，加 UI 三语 CSS 源码断言）。
- i18n 在 `locales/{zh-CN,zh-TW,en}/ba.json`，`test-i18n.mjs` 会检查静态引用；学生 / 资源数据为动态键，改动时三语同步手查。
- **先签名后揭晓（不要回退）**：签名前主界面只显示蓝 / 金 / 彩三档 `.ba-mystery-card` 卡背，签名弹窗只显示 `.ba-signature-veil` 卡背（**不得**放任何学生立绘）；只有签名确认后，加载遮罩 `.ba-fetching-student`、结果卡 `.ba-result-portrait` 与「我的学生」`.ba-student-portrait` 才展示学生立绘。

### 4.5 资源更新是「按类型分栏 + 串行应用」

- 一次 `resources.checkUpdates` 会把**模组 / 资源包 / 光影**一起判定，结果放在同一个
  `updates: Record<path, ResourceUpdateInfo>` 里。任何计数、全选、批量动作都必须先按
  `kind` 过滤到当前分栏（`InstanceManagePage` 的 `tabKind`）——早期 `updatableCount` 直接数
  `Object.keys(updates).length`，在模组页把光影也算进去了。
- **批量更新必须串行**：`resources.applyUpdate` 每项都要拿根目录跨进程写锁并重扫目录，
  并发提交只会互排队，还让首项迟迟完不成。串行还有个好处——中途失败时已完成的项仍是完整状态。
- **批量中途不要 `reload()`**：刷新会换掉 `currentResourceSnapshot`，后续项的前置校验
  （`scopedUpdates[up.path] === up` 与快照路径比对）全部失效。统一在全部结束后 reload。
- 同样地，批量执行期间要禁用「检查更新」与单行删除 / 启停，否则会清空目标列表或改动文件集合。

### 4.6 自定义主页：只启动核对一次，运行期占住文件

- **联网核对只在启动时做一次**：`pages/customhome/probe.ts` 是模块级会话缓存，
  `ensureProbe(id)` 对同一 id 只发一次请求，失败也保持失败（`force` 只给用户点「重试」用）。
  `components/HomepageSession.tsx` 挂在 `Shell` 根上触发，所以用户不打开主页也会在启动时核对；
  但**这一次排到首个空闲帧**（`runWhenIdle`），不挡首帧——`verify` 要读文件、算 SHA-256 再联网。
  **不要**把核对逻辑塞回主页组件——切页重挂会变成反复联网。
- **不再弹全屏闸门**：运行期给 `HomepageGate` 传 `inline`，卡片直接渲染在内容区，状态由
  「启动游戏」导航图标呼吸（`index.css` 的 `.nav-blink`）表达。只有管理页（`HomepagePage`）仍用弹窗。
- **旧哈希不能套到新内容**：`CustomHomePage` 放行时会重新 `read` 并比对 `sha256`，不一致就
  `ensureProbe(id, true)` 重新核对并中止放行。改这块时别把比对删了——会话复用之后它是唯一的兜底。
- **运行期占用主页文件**：`homepage:hold` 用 `Repository::hold` 打开 `homepages/<id>.html`
  并**把句柄留在 `homepage::State.held` 里**。Windows 上该句柄只授予 `FILE_SHARE_READ`，
  期间写入 / 改名 / 删除都会失败（`native.rs` 的 `homepage_native_windows_denies_shared_writes_and_deletion`
  已锁定这条行为）；Unix 没有等价强制语义，只保证读的是同一 inode。
  **改主页的通道（`importFile`/`download`/`installNumbered`/`update`/`remove`）会先自动释放占用**，
  否则导入会报「文件正被占用」这种看起来像权限问题的错误。

---

### 4.7 启动链路：首帧骨架、并行加载与空闲帧排期

「打开启动器」这一段由三层组成，改任何一层都要同时看另外两层，否则会把白闪或卡顿装回去。

- **首帧底色 + 静态骨架都在 `src/renderer/index.html` 的内联 `<style>` 里**（Tauri CSP 的
  `style-src` 含 `'unsafe-inline'`，所以能内联样式；但 `script-src` 只有 `'self'`，
  **绝不能**内联 `<script>`——`test-tauri-html-policy.mjs` 会拦）。
  `html { background-color }` 是 WebView 在样式表到达前的兜底底色；`#hc-boot` 是骨架本体。
- **骨架只对主窗口显示**：`html[data-window='main'] #hc-boot` 才 `display:flex`，
  `main.tsx` 在模块顶层按 `?window=` 参数写这个标记。受限窗口（`debug` / `devtools` / `hud` /
  `danmaku` / `ai-hud` / `ai-ball` / `mini`）共用同一份 `index.html`，若骨架默认可见，
  它们会在透明窗口里先闪一块不透明底板。
- **淡出靠 `html[data-boot='ready']`，靠 CSS 隐藏，不做 DOM 查询**：`main.tsx` 在界面提交后
  先 `await waitForBoot(3000)`（见下一条），再由双 `requestAnimationFrame` 置这个标记，
  **失败分支也要置**，否则错误文字会被骨架盖住，表现成「永远转圈」。
  `test-tauri-ai-hud.mjs` 的入口夹具提供 `documentElement.dataset/style`、可控时钟和 `waitForBoot`，
  校验平台标记及主窗等待，受限窗口必须跳过启动检查；缺少这些依赖会让 VM 在渲染前报错。
- **桥接安装是同步的，入口 chunk 要并行加载**：`installTauriApi()` 返回时 `window.api` 已在位，
  所以 `bootstrap()` 在 `await installation.ready` 之前就发起 `import('./App')`（仅主窗口），
  事件注册的 IPC 往返与入口 chunk 的解析重叠。**不要改回「先 await ready 再 import App」**——
  那是白等一个往返。前提是 App 模块顶层只读 `window.api`、不依赖已注册的事件订阅。
- **分清「看不见的杂活」与「用户看得见的检查」**：
  - 看不见的（`installed:list`、`versionDirs:list` + `system:memory`、主页皮肤 / 披风补全）
    一律 `runWhenIdle`（`src/renderer/src/startup.ts`），不占首帧；保留各自的 `alive` / 取消语义
    （卸载后迟到回调不得 `setState`）。
  - **看得见的检查一律 `bootStep()`，在载入遮罩里做完**（主页联网核对就是这一类）。
    以前它走 `runWhenIdle`，结果是界面先出来、侧栏首页图标一边闪一边提示「正在核对」，
    看起来像「界面都能用了却还没准备完」。现在 `bootStep(label)` 登记一步，
    `main.tsx` 在撤骨架前 `await waitForBoot(3000)`，步骤做完才淡出。
  - **上限是硬要求**：`waitForBoot` 超时后照常撤骨架，剩下的检查继续在后台跑。
    不要把上限调大到「等网络一定返回」——那就是拿启动时间赌网络。
  - **`markBootReady()` 只能放在 `App.tsx` 的 `Shell` 里**（`if (ready) markBootReady()`）。
    React 的 effect 是**子先父后**，Shell 是 `HomepageSession` 的祖先，所以它标记就绪时
    子组件登记的步骤已经在册；挪到 provider / `main.tsx` 就会变成「先判定没有步骤 →
    遮罩撤掉 → 检查才开始」，正好退回要修的那个毛病。`scripts/test-boot-gate.mjs` 守着这条。
  - 载入界面里的步骤文字写的是 `#hc-boot-task`（`index.html` 的静态节点），
    由 `startup.ts` 直接写 `textContent`，**不要**为此把 React 挂到骨架上。
- **除首页外，页面全部按需加载**（`builtin-plugins/routes.tsx` 的 `React.lazy`，入口为 `pages/router.tsx`）。加页面时照抄现有写法：
  `const XxxPage = lazy(() => import('./XxxPage').then((m) => ({ default: m.XxxPage })))`，
  **保持变量名与导出名一致**，switch 分支里继续写 `return <XxxPage />` ——
  `scripts/test-tauri-ai-chat.mjs` 对 `case 'chat': … return <AiChatPage />` 这段源码文本做正则断言，
  改名或改写这一行会直接把测试判红。三条硬约束：
  1. `HomeRoute`（内置主页 / 自定义主页）必须**静态导入**，它是首屏；
  2. 内置页 Suspense 边界在 `builtin-plugins/routes.tsx` 的 `withSuspense`，插件管理与沙箱的边界在 `pages/router.tsx`，调用方（`App` / `Win10Desktop`）不要再包一层；
  3. 不经过 `renderPage` 的实例管理页用导出的 `LazyInstanceManagePage`，两个入口都要包
     `<Suspense fallback={<PageFallback />}>`。占位刻意留空（本地 chunk 只要几毫秒，画「加载中」反而闪）。
  改完看 `npm run build:tauri:web` 的产物：`App-*.js` 应保持在 160 kB 量级，
  若某次改动把它顶回 400 kB，说明有页面又被静态引入了。
- **实例管理页的筛选栏是「一行」**：全部 / 已启用 / 已禁用 / 可更新，以及紧跟其后的内容，都通过
  `ResourceFilterBar` 的 `afterFilters` 插槽放进同一行（模组分栏的「校验」按钮 + 摘要就在这里），
  不要在筛选栏下面另起一行放按钮；更新检测状态靠 `ml-auto` 贴在行尾。行的结果是 `flex-wrap`，
  窄窗口下会自然折行。校验的结果明细（加载器、问题列表）仍单独一行，放在筛选栏下方。
- **资源下载（`catalog.rs`）的客户端不自动跟随重定向**（`Policy::none`），遇到 3xx 走
  `follow_redirects`：`redirect_location` 只接受标准 HTTPS（无账号、非 443 端口、片段、控制字符），
  再由 `confirm_redirect` 弹原生对话框问用户；同意的主机记进 `REDIRECT_APPROVED`，本次运行只问一次。
  对话框需要主进程句柄（`catalog::init`，在 `lib.rs` 的桌面 setup 里登记）；没有句柄时（移动端、测试）
  按「未确认」处理，即与旧版相同的报错。连续重定向上限 `MAX_REDIRECTS = 5`。
  `write_export_download` 负责安装、导出、CurseForge 大文件与资源更新；CurseForge 小成员走 `read_small_pack_member`，共用 `export_to` 的官方绑定和换源逻辑。Modrinth 整合包成员走 `modpack/network.rs`，保留逐跳公网 DNS 检查和 Modrinth / MCIM 重定向确认。
- **外壳是 `fixed inset-0`，不要改回 `relative h-full`**：外壳的定位基准必须是视口。
  用 `h-full` 时它依赖「祖先高度链」，一旦 `#root` 或其上游多出顶部间距（实测 151 px，
  来源与本机 Chromium 离线渲染不符，只在真实 WebView2 上出现），外壳会整体下移而高度仍按
  100% 算 —— 顶部一条空白带、底部（含主页启动按钮）被裁掉；而 `.app-background` 是 fixed，
  照样铺满视口，肉眼极难判断是「空了」还是「被推下去了」。
  定位手法见 `plan.md` 第 60 节：把 `out/tauri` 拷出来注入假 `window.api`，
  用 `chrome --headless --dump-dom` 把 `getBoundingClientRect()` 写进 `document.title` 直接读坐标；
  再注入 `#root{padding-top:151px}` 做加压实验。

---

### 4.8 新增设置字段：TS 注册表与 Rust 默认值必须同时改

`src/shared/settings.ts` 的 `SETTINGS_DEFS` 只是「前端认为有这些字段」。主进程另有一份口径：

- `storage.rs` 的 `defaults()` 决定**允许哪些键**——`apply_settings` 遇到未注册的键直接返回
  「未知设置字段」，整条 `settings:set` 失败（界面上表现为「点了没反应」）；
- `validate_setting()` 决定**取值是否合法**：枚举 / 数字范围 / 布尔都必须在对应表里登记，
  否则会落到「当字符串校验」的默认分支，数组和对象会被判非法；
- `decode_state()` 从 `defaults()` 起算再叠加磁盘快照，所以**老配置缺新键会自动补默认值，不需要迁移**。

因此新增一项设置的顺序是：`types.ts` 加字段 → `SETTINGS_DEFS` 加 `default`（+ 可选 `ui`）→
`storage.rs` 的 `defaults()` 加同名键 → `validate_setting()` / `BOOLEAN_FIELDS` 加校验 →
（`control: 'custom'` 时）`rows.tsx` 的 `CUSTOM_ROWS` 登记组件。少任何一步都不会在编译期报错。

背景色自定义（`plan.md` 第 61 节）的三个额外约定：

- **`customBackgroundColors` 固定 3 槽位**，不按 `customBackgroundCount` 截断数组 ——
  截断式存储会让用户 1 → 2 → 1 色来回切时必须重挑颜色；Rust 侧要求恰好 3 个 `#RRGGBB`。
- **生效判定只有 `customBackgroundBlockedBy()` 一个口**（皮肤接管背景 / 有壁纸 / 极简模式）。
  设置页置灰与 `store.tsx` 是否下发 `data-custom-bg` 都走它，不要在别处再写一份判断。
- **CSS 规则必须排在壁纸规则之前**：`:root[data-theme][data-skin][data-custom-bg='on'] .app-background`
  与壁纸规则特异性相同，同特异性靠来源顺序决胜，壁纸必须能压住自定义色。

---

### 4.9 MSIX / Microsoft Store：清单、身份与三种形态的差异

同一个 exe 现在有三种分发形态，行为**必须不同**，判断口只有一个：`packaged::is_packaged()`
（`src-tauri/src/packaged.rs`，`GetCurrentPackageFullName`）。

| 形态 | 安装目录 | `%APPDATA%` | 更新 |
| --- | --- | --- | --- |
| 免安装 / NSIS | 可写 | 真实目录 | 自建更新源 + 下载安装器 |
| MSIX（商店 / 侧载） | **只读**（`WindowsApps`） | 重定向到 `%LOCALAPPDATA%\Packages\<PFN>\LocalCache\Roaming` | **只能走商店** |

四条红线：

- **不要往 exe 旁边写任何东西**。现在只有 `storage.rs` 读 `portable.flag`（只读不建）；新增日志 / 缓存 /
  配置一律走 `app_data_dir()`。写 `WindowsApps` 在侧载包上直接失败，认证也会扣分。
- **包形态下必须关掉自更新**。`services.rs` 的 `update_call` 已改为：`update:check` 返回
  `latest: null`、下载通道返回错误。改这段时保持「判定在联网之前」，否则仍会去自建更新源查版本。
  理由不只是政策：覆盖安装会在 `WindowsApps` 之外再落一份免安装副本，两份争同一份用户数据。
- **清单要同时写两套标记**：`EntryPoint="Windows.FullTrustApplication"`（Win10 1809~1903 认这个）
  加 `uap10:RuntimeBehavior="packagedClassicApp"` + `uap10:TrustLevel="mediumIL"`（19041+ 认这个，
  缺了会被当成 appContainer，启动即崩、写注册表失败）。`uap10` 要进 `IgnorableNamespaces`。
- **Identity 只能来自 Partner Center**：`package-msix.ps1 -Store` 会拒绝侧载默认值
  （`top.johnnyblog.hcmcl` / `CN=HungerCat`）并要求 `CN=` 前缀。CI 从仓库 Variables 读三值，
  未配置时整段跳过。

打包链路的两个具体坑：

- **bundle 的校验用 `makeappx unbundle`**，不是 `unpack` —— 后者只认单个包，对 bundle 报
  `0x80080203 missing a required footprint file`。`.msixupload` 就是「bundle（可带 `.appxsym`）的 zip
  改后缀」，Partner Center 直接接受。
- **`.ps1` 含中文时必须存成 UTF-8 BOM**。Windows PowerShell 5.1 读无 BOM 的 UTF-8 会按 ANSI 解码，
  注释里的字节可能被解成引号，整个脚本报「表达式或语句中包含意外的标记」。`scripts/test-msix-store.mjs`
  会检查这一点，别把 BOM 删掉（`package-msix.ps1` / `package-msix-bundle.ps1` 都带 BOM）。

商店包**不进 GitHub Release**：Release 是给直接下载用户的，那里是自签侧载包；商店产物只作为
Actions 产物（`hcmcl-store-upload`）交付。完整流程见 [`docs/store-submission.md`](./docs/store-submission.md)。

---

### 4.10 启动面板：长版本名不许把操作按钮挤成竖排

**现象**：实例名很长（如 `1.21.8-Forge_58.10.0-Optifine_J6_pre16`）时，版本下拉与右侧「管理」
互相挤，按钮被压成两行「管 / 理」。

**根因**：布局规则只写在单一皮肤作用域里（当时是 `[data-skin='pcl2']`，该皮肤已在 0.8.8-dev6 移除）——
换个皮肤（默认 glass）就没有任何约束，看起来像「只修好了一个皮肤」。现在规则是**全局**的（`index.css` 第 4560 行附近）：
`.launch-version-row { flex-wrap: wrap }`、`-summary` / `-actions { flex: 1 1 auto; min-width: 0 }`、
`-actions > .btn { flex-shrink: 0; white-space: nowrap }`，只写 flex 布局、不碰皮肤令牌。
**不要**把它复制回某个 `[data-skin]` 块，也不要用 `flex: 0 0 100%` 强制换行 —— 宽面板会变两行。
版本名靠 `truncate` 出省略号，别改成 `overflow: hidden` 硬裁剪。

这条目前**没有源码级回归断言**（记录在 `plan.md` §68），改这块时按 360 / 600 px 两档手动核对。
2026-11-30 已在浏览器里量过 pcl2 / glass × 360 / 300 px：四种组合「管理」按钮均 32px 高、
文字单行，版本名出省略号，面板 `scrollWidth == clientWidth`（无横向溢出）。pcl2 皮肤虽已移除，
全局规则对 glass / minecraft 等所有现存皮肤同样有效。

### 4.11 启动骨架至少显示 0.5 秒

`main.tsx` 顶部 `BOOT_SPLASH_MIN_MS = 500`，撤骨架前按
`remaining = BOOT_SPLASH_MIN_MS - (performance.now() - bootSplashShownAt)` 补足等待。
本地安全核对几十毫秒就结束，没有这段等待骨架会一闪而过像界面抖动。
`scripts/test-boot-gate.mjs` 有断言（改常量或删 `remaining` 分支会直接红），别绕过它。

### 4.12 透明浮层窗口必须清掉 index.html 的解析期底色

**现象**：桌面歌词 / AI HUD 整块显示为不透明黑板，卡片浮在黑底上（用户截图，采样像素 `#04060F`）。

**根因**：`src/renderer/index.html` 的 `<style>` 里 `html { background-color:#04060f }` 是为防
**主窗口** WebView2 首帧白闪加的，但它对**所有**窗口在解析期生效。透明浮层
（`hud / danmaku / ai-hud / ai-ball / mini`）共用这份 index.html，`body`/`#root` 虽被
`hc-tauri-ai-hud--page` 等规则清成透明，`<html>` 这层仍不透明 → 整窗黑板。

**做法**：`main.tsx` 模块求值期对上述 windowKind 立即
`document.documentElement.style.backgroundColor = 'transparent'`（内联样式压过解析期 stylesheet）。
这些窗口创建时 `visible(false)`、内容就绪后才 show，显示前模块已执行，故无黑闪；
主窗口保留解析期底色，白闪防护不变。**不要**改成在 index.html 加内联 `<script>` 提前标记
（`test-boot-gate.mjs` 断言 index.html 无内联脚本），也**不要**把解析期底色直接删掉（主窗口会白闪）。

---

### 4.13 设置页字号与控件刻度：只许用 `.settings-page` 作用域

**现象**：设置页左侧行标签 13px，右侧控件却是 36px 输入框 / 38px 按钮 / 约 40px 分段控件，
字号与高度都不同档，行与行的视觉重心对不齐；板块标题沿用 `.title`（20px）紧挨 13px 行标签，层级断层。

**做法**（0.8.4-dev2 起）：
- 字号阶梯固定为 页标题 28px（`.display`）→ 板块标题 17px → 子标题 14px → 行标签 13px
  → 说明 12px（`.caption`）。板块标题在 `settings/parts.tsx` 的 `Section` 里写 17px，
  不要改回 `.title`（那个 20px 是给页面级标题用的）。
- 行内「盒状控件」统一 32px 高 / 13px 字：规则写在 `index.css` 的
  `#root .settings-page .input` / `#root .settings-page .btn`（含 `select-2line` 与 `textarea`
  的放开高度分支）。**必须同时带 `.settings-page` 和 `#root` 两层**：只写 `.settings-page`
  会被各皮肤写在文件更后面、带 `:not()` 的 `.input` 规则（Material 46px、GitHub 32px 等，
  特异性 (0,3,0)）盖掉；`#root` 把它抬到 (1,2,0)。裸改 `.input` / `.btn` 更不行——会把其它
  页面的 36 / 38px 规格一起改掉。圆角留给皮肤令牌，别在设置页规则里覆写。
- 分段控件用 `Segmented size="sm"`：组内按钮 22px + 容器 `p-1`（8px）+ 边框 1px×2 = 整组 32px。
  默认档仍是其它页面在用的尺寸，别把默认值改小。
- 开关保持 28px，靠 `Row` 的 `items-center` 居中即可；不要为了「凑 32」把它拉高。
- 新增设置行若自带自定义控件，字号用 13px、盒状控件用 32px 高，否则会重新出现同档不一致。

---

### 4.14 实例启动：资源索引按 id 共享、JVM 参数不许带 `\\?\`

**现象**：实例管理右上「启动」→ 启动页转圈后报「启动失败」。2026-12-13 的现场有两条连锁错误，
后一条会被前一条挡住，修完第一条才会露出来：

1. `资源索引大小校验失败，请重新安装实例`
2. `java.nio.file.InvalidPathException: Illegal character [?] in path at index 2:
   \\?\C:\…\libraries/cpw/mods/bootstraplauncher/…jar`

**根因 1（索引修订）**：`assets/indexes/<id>.json` 按索引 id 共享同一个文件名，而版本 JSON
里固化的 `assetIndex.size/sha1` 只是「写这份 JSON 时的修订」。1.20.1 的索引 `5` 就有两个修订
（Forge 安装器那侧 `e1e23f09…/413067`，官方当前 `843dbe15…/413267`），谁后下载谁覆盖。旧逻辑
按固化值判死，导致用旧修订装过的实例永远启动不了。

**做法 1**：`runtime::validate_assets` 对索引本身只要求「存在、是普通文件、能解析」；版本 JSON
里的 size/sha1 对不上不再直接失败，**但索引里的每个资源对象仍逐个按 hash/size 校验**。不要把
这条放宽延伸到对象层——缺对象、索引不是合法 JSON、索引缺失都必须继续报错（已有回归测试
`shared_asset_index_revision_mismatch_stays_launchable` 锁定这三条边界）。

**根因 2（verbatim 前缀）**：`install_lock::canonical_root` 用 `fs::canonicalize`，在 Windows 上
返回 `\\?\C:\…`；启动用的 `root` 来自它，`inside()` 一路继承，于是类路径、`library_directory`、
`game_directory`、`-Djava.library.path`、`-javaagent`、安装器 `-jar/--installClient` 全带上
`\\?\`。Java 的 `Paths.get` 不认 `?`，Forge 的 Bootstraplauncher 直接抛 `InvalidPathException`。

**做法 2**：`runtime::java_path()` 在交给 JVM 前剥掉前缀（`\\?\C:\…` → `C:\…`，`\\?\UNC\srv\share`
→ `\\srv\share`）。**新增任何 JVM/JAR 参数字符串时都要走它**，不要再直接 `to_str()` /
`to_string_lossy()`；Rust 侧的文件 API 仍用带前缀的原路径（长路径能力不受影响）。
回归测试：`jvm_paths_strip_windows_verbatim_prefix` 与
`installer_paths_fix_argv_and_reject_foreign_jar_before_spawn`。

**验证边界**：真机 Windows + Forge 1.20.1 已实际起窗（`Minecraft* Forge 1.20.1`，Forge 47.4.28，
5 个 mod，主菜单正常）；其它加载器/版本的同类路径未逐个复测。

### 4.15 启动准备阶段：按钮必须变「取消」，其它入口直接禁用

**现象**：在首页或实例列表连点「启动」，第二次会收到后端
`游戏启动仍在准备或收尾，请稍候`（`StartState::reserve` 拒绝第二次派发）。以前
`starting / downloading / launching` 三个阶段的按钮文案一直是「启动 Minecraft」，用户看不出
「已经在启动了」，而 `busy` 要等一次渲染才生效，第一帧的连点能真发两次请求。

**做法**（0.8.5-dev1 起，`src/renderer/src/runtime.tsx`）：
- **`launchActiveRef` 同步守卫**：`launch()` / `installJavaAndLaunch()` 一进来就置位，
  不等 `setState`；`exited / error / 取消` 与 `stopLaunch` 确认后释放。**不要**改成只看
  `launchState` 判断，那就是回到「渲染前可重复点击」。
- **`LaunchGate` 是单独一个轻量上下文**（`{ versionId, phase }`，`phase` 只有
  `preparing | running | null`）。实例列表这类大列表要按「哪个实例在启动」改按钮，
  但不能订阅 `RuntimeContext`——那里每 80ms 就有下载进度更新，整页会跟着重渲染。
- **`phase` 必须让 `busy` 参与**：只按 `launchingVersionId` 判断的话，仅弹出「安装 Java」引导
  （还没真正开始）就会把列表判成 preparing。当前是 `launchingVersionId && busy` 才给 phase。
- **入口三处共用同一份 gate**：首页主按钮在 `preparing` 显示「取消启动」（`home.cancelLaunch`），
  实例列表 / 实例管理 / 存档「进入世界」对**本实例**显示「取消」（复用 `ins.cancel`）、
  对其余入口 `disabled`。新增启动入口时照此接 gate，不要各写一套状态。
- **取消不算失败**：后端取消会以 `state: "error"` 回一条取消文案，`isCancelMessage()` 命中后
  落到 `exited` 并**跳过 `diagnoseLaunch`**，否则用户点一次「取消」会收到一份「启动失败」诊断报告。
- **Android 不提供取消**：`launch_stop` 对进程内 JVM 明确返回「暂不支持中途停止游戏」，
  所以用 `LAUNCH_CANCEL_SUPPORTED`（非 android / ios）决定是否显示取消按钮，移动端保持禁用。
- 自定义主页（iframe SDK）已经拿到 `starting / running / busy` 与 `stopLaunch`，不在此列。

### 4.16 原生文件拖放（拖 mod / 资源包 / 整合包进窗口）

**现象**：从资源管理器把 mod 拖到实例管理「拖拽一个或多个 mod 文件到此处」区域没有反应。

**根因有两层，缺一不可**：
1. Tauri 默认 `dragDropEnabled: true`：Windows 上 OLE 拖放由 wry 原生层接管，WebView2 **不再派发**
   HTML5 的 `dragover / drop`，页面上原有 `onDrop` + `getPathForFile(File)` 完全收不到事件。
   原生层只发 `tauri://drag-enter/over/drop/leave` 事件，载荷带文件绝对路径与窗口内**物理像素**坐标。
2. 即使前端拿到了路径，`manage:installLocalMod` / `manage:installLocalResource` / `modpack:probe`
   都会调用 `desktop::require_picked_file`：文件必须登记在 `PickedFiles` 授权表里（原先只有原生
   文件选择器会登记）。拖放路径没登记就会被拒（「请使用文件选择器重新选择这个文件」）。

**做法**：
- `src/renderer/src/native-drop.ts` 统一监听 `getCurrentWebview().onDragDropEvent`：物理坐标按
  `window.devicePixelRatio` 换成 CSS 像素，用 `document.elementFromPoint` + `target.contains` 做命中
  （自动尊重遮罩与滚动），只在命中投放区时高亮并在 `drop` 时把 `payload.paths` 交给回调。
  投放区用 `useNativeDropTarget(ref, { onActive, onDrop })` 登记；原有的 DOM `onDragOver/onDrop`
  保留给非 Tauri 的浏览器环境，**不要**在 Tauri 下再走 `getPathForFile`（那里没有 DOM File）。
- 同时在 Rust 侧 `desktop::init` 给主窗口监听 `tauri://drag-drop`，把落下的普通文件用
  `picked_snapshot` 做快照后登记进 `PickedFiles`（`grant_dropped`），与文件选择器共用同一份一次性
  授权（窗口代际、元数据绑定、4096 上限一致）。主窗口 capability 只有 `allow-listen/unlisten`，
  前端无法伪造该事件扩大授权；不要把授权改成由前端 IPC 传路径。

### 4.17 拖动条与滚动条：所有主题必须一起换肤（0.8.8-dev5）

**现象**：同一套主题下，按钮 / 卡片都换了皮，但滑杆仍是浏览器默认灰条、首页内存条换主题后还停在旧颜色，
滚动条只有默认灰色圆角条或露出系统滚动条——看起来像「只做好了一个控件 / 一个皮肤」。

**做法**：
- **原生 range 只认 `.hc-range` + `--hc-range-fill`**：设置页 HUD 透明度、联机设置音量 / 各滑杆等
  所有 `input[type=range]` 都必须带 `hc-range` 类，并用 `components/ui.tsx` 的
  `rangeStyle(value, min, max)` 行内写入已填充百分比 `--hc-range-fill`（自动夹到 0..100）。
  不要再写裸 range（浏览器默认样式）或只靠 `accent-color`。联机设置保留 `mp-range` 兼容类即可，
  该类的旧样式已并入 `.hc-range` 基础段。
- **首页内存分配条**：`pages/HomePage.tsx` 的 `.mem-bar[role=slider]` 统一接收指针与键盘；
  `.mem-bar-track` 内的已用和预留段、手柄、气泡共用 `--mem-start` / `--mem-end`（0..1）。
  手柄位置限制在 1%..99%，手柄和提示均不接收指针。绘制和位移换算必须使用相同的 `span`：
  已知内存时为物理总量，探测失败时为备用上限减 1024 MB。按剩余内存换算会导致占用越高、手柄越跟不上鼠标。
  按下后冻结采样，松开 / 失焦 / 取消时恢复；只有自动分配和采样刷新启用位置过渡。
  分段和图例的颜色写在 `.mem-control`，不要在 JSX 里写内联 `background` / `transition`。
- **手柄共用 `--thumb-*`**：主题下 `:is(.mem-bar, .hc-range)` 同时控制两种手柄。原生轨道有边框时
  `--hc-range-inset` 要等于边框宽度，否则 WebView2 手柄偏下。WebKit 与 Mozilla 私有伪元素分开写，
  混写会让不识别其中一项的浏览器丢弃整条规则。玻璃光源只测固定滑杆，按 `--mem-position` /
  `--hc-range-ratio` 换算移动手柄的局部坐标，勿在 `pointermove` 中重测手柄。
- **样式集中在 `index.css` 末尾的「拖动条」与「滚动条」两段**：基础 `.hc-range` / `.mem-bar` 只提供
  默认玻璃皮肤令牌，11 套皮肤（glass 含 `[data-frosted='on']`、mica、mac、material 含
  `[data-material='expressive']`、github、winui3、winui2、minecraft、tui、ba、win10）分别用
  `[data-skin='...'] input[type='range'].hc-range` / `[data-skin='...'] .mem-bar` 覆写
  `--hc-range-*` / `--mem-*` 变量或轨道 / 滑块形状；极简模式由 `[data-skin][data-mode='minimal']`
  统一扁平化。新增皮肤时必须同时补这两组规则和滚动条规则，`scripts/test-theme-sliders.mjs` 会检查。
- **滚动条同样属于「可拖动条」**：所有皮肤的 `::-webkit-scrollbar` / `-track` / `-thumb`（含 `:hover`、
  `:active`）统一写在文件末尾的「滚动条 · 按主题样式」段，**不要再在各皮肤段落里分散维护**；新皮肤
  漏规则会退回全局默认样式。BA 招募页资源切换条的横向滚动条用高特异性选择器
  `[data-skin='ba'] .ba-student-resource-tabs::-webkit-scrollbar*` 单独覆写。
- **不要写 `scrollbar-width: thin`**：Chromium / WebView2 一旦读到非 `auto` 的 scrollbar-width，
  会忽略 `::-webkit-scrollbar` 并退回系统灰色滚动条（要隐藏用 `.no-scrollbar` 的 `none`）。
- 回归测试：`node scripts/test-theme-sliders.mjs`（同时检查五处版本号一致与 PCL2 主题已移除）。

### 4.18 我的世界（Java 版）主题：黑边倒角 + 物品栏槽位 + 深色泥土背景（0.8.8-dev6）

**定位**：不再是「基岩版库存灰」，而是 **Minecraft Java Edition** 的 GUI 语言：
- 面板 / 按钮：`2px` 黑色外框 + `inset 2px 2px 0 light / inset -2px -2px 0 dark` 的像素倒角
  （`box-shadow` 画倒角，`border` 留给黑边；按钮按下时倒角翻面并 `translateY(1px)`）。
- 物品栏槽位：`.input` / `.mica-well` 用 `#8b8b8b` 槽位底、左上 `#373737` / 右下 `#ffffff` 的
  反向倒角（深色档用 `--mc-slot*` 令牌反转），输入框文字用 `--mc-slot-text`，不要沿用面板深灰导致
  对比度不足。分段选中态 `.mica` 是凸起的 Java 按钮。
- 背景：浅色档是白色羊毛纹理 `white_wool.png`，深色档是深板岩纹理 `deepslate.png`（均取自
  `InventivetalentDev/minecraft-assets` 的 Java 1.20.4 客户端资源，16×16 PNG 平铺放大为 64px 并
  `image-rendering: pixelated`，CSS 通过 `./assets/minecraft/...` 引用、Vite 自动打包）。
  浅色白羊毛上背景文字用深色（`.app-body` 默认深色令牌）；只有深色档深板岩才把 `.app-body` 改成白色文字并给
  `main h1.display:not(.glass *)` 加硬投影。进入 `.glass*` / `.app-sidebar` / `.app-topnav` 后恢复面板文字令牌并显式
  `color: var(--mc-text)`。**改这块时别只改根令牌**：自定义属性不会自动重算已继承的 `color`，面板必须显式重设 `color`。
- 字体：内置方舟像素字体 `ark-pixel-12px-proportional-zh_hans.woff2`（Ark Pixel Font `2026.11.10`，SIL OFL-1.1），
  通过 `@font-face { font-family: 'HCMCL Ark Pixel'; ... }` 注册，Minecraft 皮肤的 body / input / button / select / textarea
  统一使用它，并设 `font-synthesis: none` 关闭人工加粗、`-webkit-font-smoothing: none` 保持像素硬边。它同时覆盖拉丁与中文点阵，
  不会再出现中英混排裂成两款字体；未覆盖生僻字回退系统 UI 字体栈。不要再改回纯系统字体，也不要删 `OFL.txt`；
  纹理与字体的来源 URL、SHA-256 与版权说明在 `src/renderer/src/assets/minecraft/SOURCES.md`（纹理属 Mojang / Microsoft，不属 GPL）。
- 也**不要**把 `#root *` 的全直角重置去掉（全部件圆角归零是 Java 皮肤约定）。
- 拖动条与滚动条同样走 Java 按钮语言：黑边凹槽轨道 + 草方块绿进度 + 凸起灰色手柄。

### 4.19 便携版自动更新：只选便携 ZIP，外部进程替换（0.8.9-dev1）

- `services.rs::selected_update(remote, target, portable)` 按后端 `settings["portable"]` 判断：Windows 便携版只接受 `kind="portable"` 且文件名以 `.zip` 结尾的产物，没有就返回无更新，**绝不能退回去选 NSIS / MSI 安装包**；安装版仍按 `artifact_rank` 选 NSIS / MSI。
- `update:downloadAndRun` 对便携 ZIP 先走 `download_tauri`（大小 + SHA-256），再由 `extract_portable_payload` 复核 ZIP 大小与 SHA-256、限制 64 条目 / 512 MiB、拒绝路径穿越 / 符号链接 / 非 `MZ` 主程序，只把白名单 `hcmcl-tauri.exe`、`portable.flag`、`easytier/easytier-core.exe`、`easytier/easytier-cli.exe`（允许单层顶层目录包装）解到同缓存目录 `portable-payload/`。
- 替换由脱离的 `powershell.exe -EncodedCommand`（UTF-16LE Base64、隐藏窗口、单引号路径转义）完成：等待当前 PID 退出（120 秒上限，超时不改文件）、逐文件复制到目标目录临时文件后 `File.Replace`（不支持时回退复制）、失败按 `.hcmcl-old` 备份回滚、成功后 `Start-Process` 新 `hcmcl-tauri.exe` 并清理暂存 / ZIP / 空缓存目录；只动白名单文件，**保留 `HCMCL/`、`.minecraft/` 与用户其它文件**。后端随后调用 `desktop_shell::exit` 走正常退出清理链，不强制杀进程。
- 修改便携 ZIP 布局或新增便携产物文件时，必须同步 `PORTABLE_PAYLOAD_FILES`、提取白名单与替换脚本。前端 `UpdateInfo.kind` 来自服务端产物，便携模式文案使用三语 `shell.update.*Portable` / `settings.update.*Portable` 键。
- 回归测试：`cargo test --manifest-path src-tauri/Cargo.toml --lib portable`（便携 / 安装版产物选择、脚本路径转义、ZIP 白名单提取、路径穿越 / 非 MZ / 缺标记拒绝）。

### 4.20 液态玻璃 / 模糊玻璃鼠标光源（0.8.10-dev1）

- `App.tsx` 在桌面 `mac` / `frosted` 下只挂载 `components/LiquidGlassLight.tsx`，它同时绘制环境光晕和镜边；其它主题继续挂 `CursorGlow`。两者同挂会叠出双光晕和两套帧循环。
- `src/renderer/src/liquid-glass-light.ts` 只在窗口坐标系内平滑一次指针位置，再把局部坐标写到 `--lg-light-x/y`。旧版投影到最近边缘，在输入框中线上下会突然切边；**框外坐标允许为负或超过控件尺寸**，矩形距离仅用于范围剔除。两层径向渐变共用中心，分别由 `[data-skin='mac']` 与 `:root[data-frosted='on']` 登记镜面 / 柔光半径、颜色、强度及范围。
- **不要把 `@property` 改回 `inherits: false`**：伪元素 `::before` 需要从所属控件继承变量，否则反光环会恒为 0；嵌套控件（如 `.mica-well` 内的 `.mica`）靠控件选择器上的默认 0 值阻断继承泄漏。
- 控件选择器 `.btn`、`.chip`、`.mica`、`.mica-well`、`.input:not(.select-seamless)`、`.mp-input`、`.mp-hotkey`、`button[role='switch']`、`button[role='checkbox']`，以及大块玻璃容器 `.glass`、`.glass-strong`、`.glass-soft`。小控件用 `::before` 1px 遮罩环，大块容器用独立的 `::after` 遮罩环，避免覆盖 `.glass` 既有静态 `::before` 镜边与内容；两者共用同一套控件变量但各自有降级规则。**不要把 Tailwind `absolute` 的 `.mica` 改成 `position: relative`**：定位规则必须继续排除 `[class~='absolute']`、`[class~='fixed']`、`[class~='sticky']`，否则会破坏侧栏 / 分段控件选中态。
- 原生 `input` / `textarea` 用 `background-origin: border-box` + `background-clip: border-area`，末层 `none` 保留整块底色。旧 WebView 用缓存尺寸裁成四条 1px 背景。降级只清 `background-image`，别给输入框写 `opacity` / `display:none`（会把文字一起隐藏）。伪元素的原点要另计 `clientLeft/Top`；定位选择器的 `:not(...)` 必须紧跟控件，换行空白会误改子元素定位。
- 指针事件只驱动一个 rAF，控件矩形在初始化 / 滚动 / 缩放 / `ResizeObserver` / `MutationObserver` 变更后统一测量；不要在 `pointermove` 里直接遍历 `getBoundingClientRect()`。动态光源不修改 `backdrop-filter` / `filter`。
- `frame()` 用 18ms 位置时间常数、40ms 淡入、75ms 淡出，首帧前多次移动取最后一次；`paintLight()` 仅写变化的值。离窗时光晕与镜边同步淡出，失焦或隐藏立即清理；达到目标后停止排帧。禁用控件及其后代由 `closest` 排除，分段控件的 `.mica-well` 需同步 `aria-disabled`。
- 降级必须同时存在于 TS 与 CSS：`prefers-reduced-motion: reduce`、`prefers-reduced-transparency: reduce`、`prefers-contrast: more`、`[data-reduced-motion='true']`、`@supports not (backdrop-filter)` 与极简模式都关闭反光。
- 回归测试：`node scripts/test-liquid-glass-light.mjs`（窗口坐标换算、模拟动画帧、反向跟随、滚动、淡出、停帧与 CSS 遮罩断言）。

---

### 4.21 桌面插件（0.9.0）

- 主版保留 `update:*`。源码与开发包直接位于主仓库，不能依赖 `HCMCL CE/` 工作区或复制它的去更新逻辑。新增内置页在 `builtin-plugins/index.ts` 和 `builtin-plugins/routes.tsx` 同步登记；侧栏、横向导航、Win10 桌面、TUI 共用 `usePluginNav()`。首页、设置、`_plugins` 始终可用，移动端不挂载外部插件。
- **同名插件更新后不能沿用授权或首页**：ID 与版本号不能唯一标识一次安装，重装时会复用。授权、打开页面、私有存储请求、卸载及首页选择都绑定 `revision`。安装后默认禁用，必须确认 `permissions` 和 `network.origins` 的完整并集，`net:origins:` 兼容写法在解析时合并。本地模式禁止市场请求，切换模式重建 iframe 以更换 CSP。
- **插件卸载和批量禁用用 `PluginDialog`**：Tauri 的 dialog 插件把 `window.confirm()` 换成异步函数，直接用 `if (window.confirm(...))` 会把 Promise 当成同意；主窗口还会拒绝未开放的原生对话框调用。实机验证要分别检查「取消」、Esc、确认三条路径，前两条不能改变插件状态或重置首页。
- **静态 SVG 的 `style` 属性可能被 WebView2 拦截**：Tauri 给 `style-src` 注入 nonce 后，`'unsafe-inline'` 对属性不再生效。`index.html` 的玻璃滤镜用 `width="0" height="0"` 和原有 `<style>` 中的选择器定位，避免 SVG 按默认尺寸占据顶部空间。不要放宽 CSP。
- 保持 `sandbox="allow-scripts"`、每帧独立票据、单次文档加载、WebView2 两级导航检查与 `MessageChannel`。插件只能通过 `plugins/capabilities.ts` 的白名单使用业务能力。插件清单和私有 JSON 不走 `resolveBackendValue`，否则用户字符串可能被当成三语提示截断。
- 开发说明见 [插件开发](docs/plugin-development.md)。修改后运行 `npm run build:plugins`、`npm run typecheck`、`node scripts/test-i18n.mjs`、`cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- plugins:: channels_are_exact_and_separated homepage::protocol::`。`sdk.js` 由 Rust `include_str!` 注入，改动后需重新编译主程序。

### 4.22 整合包备用地址与社区资源来源（0.9.1-dev1）

- Modrinth `.mrpack` 的 `files[].downloads` 是同一份经 `fileSize` / SHA 摘要验证的候选列表。绑定 Modrinth 官方版本元数据后，保留清单列出的 ForgeCDN / Modrinth 地址。改名目标继续取清单 `path`，每个候选都按同一组清单与官方摘要校验。
- `settings.communitySource` 在「设置 → 下载」选择 `mirror-first` / `auto` / `official-first`，用于 Modrinth / CurseForge 文件 CDN 候选；API 元数据、MC 游戏文件和版本清单来源保持各自设置。MCIM 映射限于标准 HTTPS 的已知 CDN 路径，API、查询参数和带凭据的 URL 不参与映射；其文件端点会重定向，继续走既有重定向确认。
- 单次传输失败时关闭本次 writer 的通道并等它退出。直接 `cancel.stop()` 会取消整次导入，导致备用地址失效且网络错误显示为「下载已取消」。用户明确取消仍要终止后续请求。
- 回归测试：`catalog/community.rs` 覆盖候选顺序、URL 编码和镜像范围；`modpack/remote.rs` 的 `renamed_member_retries_short_and_corrupt_sources_before_writing` 用回环 HTTP 验证长度不足、内容错误后换源，最终写入中文目标名。完整外网下载另行验证。

### 4.23 整合包内的模组 JAR（0.9.1-dev2）

- 同目标 JAR 已在覆盖层时，原流程仍先下载再覆盖；下载失败会让包内已有文件的导入中断。`modpack/remote.rs::prepare` 从已验证清单前缀内的 `Overrides` / `ClientOverrides` 建索引，只跳过 `plan::mod_jar_key` 命中的完整 `mods/…/*.jar` 目标（含 `mods/` 直属文件）。所有平台都沿用暂存路径的大小写折叠规则。同名异目录、`.jar.filepart`、`.jar.disabled` 和服务端覆盖文件均不能替代远程 JAR。
- CurseForge 明确给出完整目标时仍校验项目与文件 ID；仅有 ID 或裸文件名时需通过官方元数据确定目录与文件名，再判断是否跳过文件下载。不要用文件名猜目录。
- 不要从 `FullPackPlan` 删除跳过的清单项。`materialize::apply` 会重新解析原授权文件并比对计划，先写 `overrides` 再写 `client-overrides`。本地覆盖内容可与被覆盖的远程版本不同；MCBBS 无地址本地项仍校验声明的大小和摘要。ZIP CRC 错误应中止并清理未发布暂存。回归见 `modpack/import/tests.rs`。

### 4.24 小文件下载（0.9.1-dev2 同版本重打）

- 安装原版时，逐个对象从根目录检查两条路径，会让数百个小文件在发出请求前就花大量时间查文件属性。`downloads.rs::asset_tasks` 只在本次生成计划时复用公共目录检查结果。即使目录缺失也要检查每个名称；读缓存、创建临时文件、提交和旧版资源映射时仍要复核完整路径。`finalize_download` 必须等写入、同步、磁盘摘要和替换真正结束。
- 整合包曾为每个成员单独建客户端和磁盘暂存，导致同一 CDN 的小文件串行等待。`remote::prepare` 最多并发 4 个元数据查询，仍按清单顺序判定冲突和总量。`Session::apply_all` 受下载并发设置和 8 个传输的上限约束；仅已知大小且不超过 1 MiB 的成员可在内存暂存，大文件与未知大小成员共用一个磁盘槽。小成员不可清理该槽，否则会删除另一个任务的文件。写入仍由实例 `Stage` 串行执行。
- 整合包进度按成员保存当前字节数；备用源重试时替换该成员读数，不能把失败候选的字节重复计入。回调至少间隔 100ms 汇报一次，速度按采样窗口计算；字节读数回退时不产生负速度，过短的完成窗口报告 0，全部完成后总字节数收敛到实际接收量。
- 导入 `phase=done` 只代表任务结束；失败终态必须包含原始错误。App 根 Shell 上的 `ModpackImportFailures` 跨实例页和 Win10 外壳保留最多 3 条整合包失败原因直到用户关闭；实例页失败终态显示可选择的错误文本，不继续显示 Spinner。不要只依赖当前路由的局部 catch。
- `network::ClientPool` 仅在一次会话中复用；每次请求和重定向仍要重新解析并验证全部 IP，只复用来源和已验证地址列表均相同的客户端。批内失败时停止派发、等待所有在途任务收尾、保留首个错误；用户取消要能打断网络等待。回归：`cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- downloads:: modpack::remote:: modpack::network:: catalog::tests:: --test-threads=1`。

### 4.25 大型整合包成员分段下载（0.9.1-dev2）

- Modrinth / 社区来源的成员有声明大小且在 2–256 MiB 时，`modpack/network/ranges.rs` 按 1 MiB Range 拉取；每个 Range 仍通过 `network::open_response` 做逐跳 DNS / IP / HTTPS / 重定向检查。发送 `Accept-Encoding: identity`，严格核对 206、`Content-Range`、声明长度和实际长度；最后仍由 `remote::verify_payload` 核对清单全部摘要与目标大小。
- 仅首个 Range 被服务器忽略或拒绝且暂存尚未写入时允许退回整文件下载。分段各自最多尝试 5 次；同一候选已验证 206 响应头、正文中途断流时只补齐缺失尾部。分段按序写入，切换候选前清理整个暂存。Range 单独用 HTTP/1.1 连接池，避免一条慢连接阻塞所有分段。
- Range 的并发受会话共享信号量限制，容量为 `min(downloadConnections, concurrency(settings), 8)`，其中 `concurrency` 已考虑下载加速档位；小成员、整文件和各个 Range 都要持有传输许可，避免大型文件分段叠加到整包并发上限之外。共享磁盘暂存仍最多一个在途。
- `modpack::network::ranges` 回归覆盖重试、顺序与尾块、Range 不匹配、无 Range 回退和取消。没有桌面句柄时禁止自动批准备用镜像跳转，且错误须保留首个与最后一个候选原因；指定 Yancheng 附件的公网全量导入结果、29 项大小与摘要复核及环境边界记录在 `plan.md` §120。

## 5. 主进程 / Electron 陷阱（代码已归档至 `HCMCL_old/`，仅供对照）

### 5.1 `settings.set()` 必须补回派生字段

`set()` 为了「派生字段不落盘」会 `delete` 掉 `portable` / `gameDirAbs` / `*KeySet`，
但**内存缓存必须补回**，否则任何一次 `set()` 之后：

- `gameDirAbs` 丢失 → 资源管理器拿到相对路径 `./.minecraft` → 报「路径不存在或已被移动」
- `portable` 丢失 → 「默认版本目录」不再置灰（重启又好了）

回归测试：`node scripts/test-portable-paths.mjs`。

### 5.2 便携版路径

`PORTABLE_GAME_DIR = './.minecraft'` 是**相对启动器目录**的写法；用前必须
`resolvePortablePath()`。便携版进程工作目录是解压出的临时目录，**相对路径在 `readdir` 里必然失败**。

### 5.3 Forge / NeoForge 安装器（三个连环坑）

| 现象 | 根因 | 做法 |
| --- | --- | --- |
| 运行安装器后永远不动 | `spawn` 默认给 stdin 一条**永不关闭**的管道，Java 一读 `System.in` 就永等 EOF | `stdio: ['ignore', 'pipe', 'pipe']` |
| 卡住且无日志，最后输出 `Task: DOWNLOAD_MOJMAPS` | 安装器要从 `piston-data.mojang.com` 拉 client mappings，国内不可达，它内部**没有超时** | 跑安装器**之前**用启动器多源下载预置到 `<gameDir>/libraries/<client_mappings.path>`（镜像层能把 `piston-data/v1/objects/<hash>` 改写到 BMCLAPI） |
| `安装器未生成版本配置文件` | 靠「目录是否新增」识别产物；上次中断已建出目录 → 永远判不出 | 改用 **JSON 的 mtime 快照**（新增或 mtime 变新），加命名规则兜底，并给删除操作加「10 分钟内才删」的守卫 |

另外：安装器必须有 **2 分钟无输出看门狗**与 **10 分钟总超时**，超时用
`taskkill /pid <pid> /T /F` 杀**进程树**（`child.kill()` 只杀直接子进程），
错误信息要附「最近输出」。

### 5.4 加载器安装状态不能放组件里

安装分两段（合并 profile → 下载依赖库），Forge 还要跑安装器（分钟级）。
状态必须放在 `loader-install-store.ts`（按 `dirId|instanceId` 索引、`useSyncExternalStore` 订阅），
否则**离开页面再回来状态全丢**，而且 `busyRef` 复原会导致**重复安装**。

### 5.5 就地安装语义

加载器装进**已有实例**：把 profile 合并进 `versions/<id>/<id>.json`（`mergeVersions` 产出自包含 JSON），
**实例 id / 目录 / 存档 / 资源包不变**；原版 JSON 备份为 `<id>.json.vanilla.bak`（**只备份一次**）。
不要做成"新建实例"。

---

## 6. 服务端（PHP）规则

- **服务端外观与启动器默认主题**：`server/assets/tokens.css` 使用启动器默认主题令牌（实色表面 `#1d1d26` / `#ffffff`、主色 `#0a84ff`、控件 12px / 卡片 24px 圆角、Segoe UI 字体栈）；`base.css`、`components.css`、`pages/home.css` 复用这些令牌；`server/assets/flat.css` 负责管理后台与玻璃表面的统一收口，公开页由 `pages/shell.php` 在所有页面 CSS 之后加载，后台在 `admin/admin.css` 之后加载。修改 `admin/` 静态资源引用时同步更新 `server/admin/index.html` 的版本查询参数。默认外观使用实色表面与细描边，禁用玻璃模糊、渐变高光和投影，保留聚焦环与动效。

0. **CE 已合并进原服务端**：模块在 `server/ce/`，公开页面在 `server/pages/`（由前端控制器
   `server/index.php` 按路径分发：`/plugins`、`/docs`、`/developers`、`/submit` 等），
   API 由 `api.php` 的 `/api/v1` 分支处理，数据在 `data.json` 的 `ce` 字段，审核在
   `server/admin/`（`/admin`）的「CE 插件审核」标签（沿用原管理认证）。配置写 `config.php` 的
   `HC_CE_*`（**不使用 `.env`**）。改动时检查首页 CE 区块、上述页面、`/api/v1` 与审核标签。
   **开发者身份一律邮箱验证码，不接入 GitHub 等第三方登录**（后台仍用管理密码）：
   - 投稿页：`/submit` 的「投稿 CE 插件」→ 公共 POST `api.php?action=ce_submit`
     （`server/ce/developer.php` 的 `ce_submit_by_email`）：信息取自包内 `plugin.json`，上传即 `pending`；
     同一邮箱对同一 id 再投即新版本。
   - 开发者后台：`/developers` → `POST /api/v1/auth/email`（`server/ce/auth.php` 的 `ce_email_login`），
     会话 Cookie `ce_session`；`/api/v1/me`、`/developer/*` 需登录。
   - 验证码：发送走原站 `api.php?action=email_send_code`（`purpose=login|plugin` 只改邮件文案，
     `hc_mail_send_ce_code`），校验走 `hc_email_code_check`，与主页脚本投稿共用 `emailCodes` 与限流。
   - 需要同时改本站字段（验证码、限流）的 CE 流程用 `ce_site_update()`（整份 `data.json` 加锁写盘），
     只改 CE 数据用 `ce_data_update()`。校验失败要保留修改时返回 `['error'=>…]` 而不是抛异常。
   - `ce.users` 每行 `{ id, login(打码邮箱), display_name, email }`；对外只展示 `display_name`
     （取 manifest `author.name`），任何接口都不得返回完整邮箱。
   **线上是 Nginx**：`.htaccess` 不生效，`/api/v1` 路由（其余页面交给 `index.php`）以及
   `data.json` / `config.php` / `server.zip` / `.hc-security/` / `scripts/` / `feedback/` /
   `uploads/ce-plugins/` 与内部目录（`lib/`、`api/`、`ce/`、`pages/`）的访问保护
   必须由 `server/nginx-ce.conf`（宝塔伪静态）声明；改路由时两份同时改。
   **地址在 2026-11 改过**：页面为 `/`、`/changelog`、`/homepages`、`/homepages/docs`、
   `/plugins`、`/developers`、`/docs`、`/docs/<slug>`、`/submit`、`/admin`；旧 `.php` 地址由同名
   存根 301（透传 query）。`manage.php?token=…` 是已发邮件里的永久链接，地址与元素 id 不得改。
1. **所有服务端文件必须在 `server/` 内**。维护脚本（`migrate-*` / `test-*`）也要放进去，
   并加 **CLI 守卫**（`PHP_SAPI !== 'cli'` → 404）+ `.htaccess` 屏蔽。
2. **命令行 PHP 可能比 Web PHP 旧**（面板环境常见）。禁用 8.1+ 语法：
   - ❌ 一等可调用 `array_map(rawurlencode(...), …)` → ✅ `array_map('rawurlencode', …)`
   - ❌ `mixed` 类型声明 → ✅ 不写类型
   - ❌ `match` 表达式 → ✅ `switch`
   - `str_contains` / `str_starts_with` / `str_ends_with` 在 `lib/compat.php` 有垫片，可直接用
3. `curl_close()` 自 PHP 8.5 起废弃（会产生 Deprecated 输出污染 JSON）→ 用 `hc_curl_close()`。
4. 后台是**纯静态页面**（`server/admin/index.html` + `app.js`，没有 `<?php`），所以配置状态一律通过 API 拿，不能在里面写 PHP。
   页面内的资源与接口必须写**绝对路径**（`/admin/app.js`、`/api.php?action=…`、`/icon.webp`）：
   后台可能以 `/admin`、`/admin/` 或 `/admin/index.html` 打开，相对路径会拼成
   `/admin/api.php` 而返回 HTML，前端 `JSON.parse` 直接报 `Unexpected token '<'`。
   改动 `admin/` 下的 CSS/JS 后必须递增 `index.html` 里的 `?v=YYYYMMDD`（旧脚本已在用户
   浏览器缓存里，不换 URL 会继续按旧逻辑发请求）；同时 `nginx-ce.conf` 对 `/admin/`
   下发 `Cache-Control: no-cache`，`.htaccess` 对 html/css/js 同样处理。
5. **S3 私有桶**：绝不能把对象直链写进版本产物（会 `AccessDenied`）。
   写 `api.php?action=download&key=…`（下载代理现场签 5 分钟预签名 GET 再 302）。
   代理必须**白名单校验** key（只允许 data.json 里被引用过的对象）。
6. 上传直传 S3：`admin_s3_sign`（预签名 PUT）→ 浏览器直传 → `admin_s3_commit`。
   commit **重新推导对象键**，不信任前端传的 key。
7. **旧 Electron 客户端的更新兜底**（2026-11-14）：版本没有 Electron 产物时，
   `hc_update_for_target` 允许回退到同 target 的 Tauri 安装包（win→nsis/msi、mac→dmg、
   linux→appimage），载荷带 `migrateRuntime: 'tauri-v2'` 标记；有 Electron 产物时绝不回退，
   Tauri 客户端（`runtime=tauri-v2` 查询）也绝不回退 Electron 产物。选择顺序与既有
   `hc_pick_version_for_target` 一致（latestVersion 优先，其次 publishedAt 最新）。
8. 语法检查用 `php -l` 并以**退出码**判定（PowerShell 管道会让输出乱码）。
9. **GitHub Release 自动同步**（`server/lib/github.php`，2026-12-09）：
   - 触发：Webhook `POST api.php?action=github_webhook`（HMAC-SHA256，事件只处理
     `release` 的 `published/released/prereleased`）、后台 `admin_github_sync`、CLI
     `php github-sync.php [--all] [--dry-run]`（CLI 守卫 + 与后台共用发布锁）。
   - 必须先 `hc_github_release_record()` 纯映射、再 `hc_github_upsert()` 合并；SHA-256 只取
     GitHub 资产 `digest`，**缺 digest 直接跳过并告警**，不要在服务端下载补算。
   - 正式版（非 pre-release）才设 `latestVersion`，且必须 `version_compare(..., '>')`；
     pre-release 只登记；`important` 保留后台手工值。
   - **同步版本必须可手工修改更新日志 / 预发布 / 重要版本**：同步记录带 `github` 元数据
     （tag / syncedAt / overrides）。`hc_github_upsert()` 合并已有版本时保留
     `overrides.notes / prerelease / important` 覆盖的本地值；后台保存（`hc_admin_set_update`、
     `hc_release_apply_artifact`）通过 `hc_version_mark_github_edits()` 只把真正变化的字段记为覆盖。
     升级前没有 `github` 元数据的记录，首次重同步时与 GitHub 数据不同的字段按本地修改保留并记为覆盖。
     不要改回「每次同步无条件用 GitHub notes / prerelease 覆盖」。
   - 产物识别新增两条硬规则：`win32-ia32` 必须在 `hc_tauri_target_kinds()` 里（客户端 32 位
     请求它）；`*_portable.zip` 没有平台字样时归 Windows（`hc_artifact_platform`）。
     自动同步还要求文件名带架构标识，避免无名 exe 覆盖正式包。
   - Token / Webhook Secret 可在后台保存到 `data.json` 的 `github` 段（该文件已被
     Apache `.htaccess` 与 Nginx 配置拒绝外部访问）；任何接口只回 `hasToken` /
     `hasWebhookSecret`，**绝不回显凭据**。`config.php` 的常量只是初始默认值。
     后台语义与 S3 一致：密码框留空 = 不修改，显式 clearToken / clearSecret 才清空。
     下载链接可加 `HC_GITHUB_DOWNLOAD_PREFIX`（后台叫「下载镜像前缀」，必须 https）。部署说明见
     [docs/server-github-sync.md](docs/server-github-sync.md)。
   - **可选转存 S3**（后台勾选「同时把产物上传到 S3」/ CLI `--upload-s3`）：先下载到临时文件，
     按 GitHub `digest` + `size` 校验，再 `hc_s3_put_file`；链接只写 `hc_s3_download_url()`
     （公开/私有桶都能用）。单个资产失败只告警并保留镜像 GitHub 链接。上传发生在取发布锁之前。
     服务端下载先直连 GitHub，失败自动改用镜像前缀重试；**镜像前缀只加在 GitHub 链接上，
     S3 地址不得再加前缀**。Webhook 永远不触发上传（避免超时），只有后台/CLI 会转存。
9. **站点只有一套「极简」外观，不要再加 `data-mode`**：2026-11-30 起「普通 / 极简」两档合并，
   顶部「普通｜极简」切换与 `hc-mode` 存储已删除（`shell.php`、`admin/index.html`、`assets/app.js`）。
   极简规则已从 `[data-mode='simple']` 条件里提成无条件：
   - `assets/base.css`：**只关质感、不关动效** —— 页头不模糊、全局 `box-shadow: none !important`；
     `transition` / `animation` 全部保留（时间轴淡入、圆点呼吸、弹窗弹出、加载转圈都正常）。
   - 打开页面时有入场动画：`.site-header` 用 `hc-page-drop`、`main` 用 `hc-page-rise`、
     `.site-footer` 用 `hc-page-fade`（三者都在 `base.css`，载入即播一次，`prefers-reduced-motion`
     下自动降为 0.01ms）。后台 `admin.css` 复用 `hc-page-rise`，侧栏另有 `hc-side-in`。
   - `admin/admin.css`：卡片 / 弹窗 / 按钮实色 `var(--surface-flat)` + 细描边，背景光斑不显示。
   需要层级就用描边与底色，不要靠阴影；**别再往这两个文件里加 `animation: none`**。
10. **自定义圆点列表要关掉原生序号**：更新日志时间轴是 `<ol class="timeline">`，浏览器会把
    `1. 2. 3.` 画进左侧 28px 留白，正好与圆点重叠、露出半截数字（用户截图报过）。
    `components.css` 的 `.timeline` 已写 `list-style: none`；条目的 `timeline-in` 与最新版圆点的
    `timeline-dot` 呼吸光晕正常播放。新增同类列表别忘 `list-style: none`。
11. **管理后台安全基线（2026-12-20，勿回退）**：
    - 管理会话在 `lib/admin-auth.php`：**仅 HttpOnly + SameSite=Strict（HTTPS 时 Secure）Cookie** 承载，
      服务端只存 token/CSRF 的 SHA-256；所有管理 POST 需 `X-CSRF-Token`（Cookie 与请求头一致且匹配会话 `csrfHash`）。
      密码只在 `admin_login`（POST，`X-Admin-Password` 或 POST `password`）校验；**不再接受**
      `X-Admin-Token` / `atoken` / GET `password`；`admin_login` / `admin_logout` 在 `api/admin.php` 鉴权前单独路由，
      其余 `admin_*` 只允许 POST。会话最长 12h / 记住设备 30 天 / 最多 20 个，旧 `expiresAt=0` 永久会话按 createdAt+30 天收敛。
    - 登录失败按 IP 指数退避锁定（`lib/security.php`，`.hc-security/throttle.json`），写操作与管理认证事件写
      `.hc-security/admin-audit.log`（JSONL，5MB 轮转；绝不写密码/明文令牌）。`.hc-security/` 必须可写——不可写时
      **失败关闭**（503）；部署必须像 `data.json` 一样拒绝 Web 访问（Nginx/Apache 配置已声明）。
    - 后台静态页启用严格 CSP（`script-src 'self'`）：`admin/index.html` **禁止内联 `<script>` / `onclick` / `onchange`**；
      主题初始化在外部 `admin/theme-init.js`，交互通过 `data-act` 在 `app.js` 末尾事件委托绑定。改 `admin/` JS/CSS 同步升
      `?v=YYYYMMDD`。CSP 元标签与 HTTP 头（`nginx-ce.conf` / `admin/.htaccess` / `hc_security_headers_admin()`）保持一致。
    - 响应头与 CORS：`hc_json` 下发 `nosniff` / `X-Frame-Options: DENY` / `Referrer-Policy: no-referrer` / API CSP，
      **默认不再下发 `Access-Control-Allow-Origin: *`**；确需跨域时在 config.php 定义 `HC_CORS_ORIGINS` 精确白名单。
      后台 HTTPS 由 `hc_security_is_https()` 判定；反向代理未传 `HTTPS=on` 时在 config.php 设 `HC_TRUST_PROXY_HEADERS=true`
      并配置 `HC_TRUSTED_PROXIES`（默认不信任任何转发头）。
    - `server.zip` 可能包含完整源码与凭据：**禁止随站点部署**（配置已拒绝访问），并从线上根目录删除；如曾暴露需轮换
      管理员密码、SMTP 密码、GitHub Token / Webhook Secret 与 S3 密钥。
12. **横向标签页 `overflow-x: auto` 必须同时 `overflow-y: hidden`**：CSS 规范下 `overflow-x: auto` 会把
    `overflow-y` 的计算值也变成 `auto`；`.tabs` 里 `.tab { margin-bottom: -1px; border-bottom: 2px }` 会让内容
    纵向溢出 1px，Windows 上一旦滚动条为默认样式就会出现一条带上下箭头的纵向滚动条（用户截图报过）。
    `components.css` 的 `.tabs` 已加 `overflow-y: hidden`、`padding-bottom: 1px` 容纳选中下划线，并隐藏窄屏横向滚动条
    （`scrollbar-width: none` + `::-webkit-scrollbar`）。同类 `overflow-x: auto` 容器同理。
13. **登录检查 / 加载提示必须能被 `hidden` 隐藏**：作者样式的 `.loading { display: inline-flex }` 会压过浏览器默认的
    `[hidden] { display: none }`，导致开发者后台登录成功后 `#boot` 仍显示「正在检查登录状态…」。`base.css` 已有
    `[hidden] { display: none !important; }`（勿删）；另外 `pages/developers.css` 的 `#panel { margin-top: var(--space-5); }`
    保证账号卡片与下方工具栏 /「新建插件」按钮之间留有间距。
14. **直接循环输出的相邻按钮要留间隙**：首页「所有平台与安装包」里 `.download-all p .btn` 是 PHP 循环紧挨着输出的，
    模板没有空白节点、`.btn` 也没有外边距会粘在一起；已在 `pages/home.css` 给 `.download-all p .btn` 加
    `margin: 0 8px 8px 0`（last-child 去右外边距）。同类循环输出按钮用 `.cluster` 或显式 margin。

---

## 7. 测试约定

- 每个 `scripts/test-*.mjs` 输出 `结果：N 通过 / 0 失败`，退出码非 0 即失败。
- 多数测试是**源码级断言**（正则匹配实现）。**移动代码时必须同步更新断言**，
  否则会留下"测试通过但早已失效"的假绿。
- 测试文件常见自伤：
  - 测试 VM 需要同时为 `native-invoke.ts` 和 `transport.ts` 加载真实的 `@shared/backend-text`；只模拟错误翻译会让成功响应缺少 `resolveBackendValue`。通道计数按调用、发送、事件分开，插件占 14 个调用和 1 个事件。
  - `const X = read(...)` 声明在使用之后 → **TDZ 报错**
  - 两个段落重复声明同名 `const` → 直接语法错误
  - 正则里 `\\` 与引号转义
- 现有测试清单：

```bash
# 一次跑全部（逐个执行，取结果行）；Electron 对照测试已随归档移到 HCMCL_old/scripts/
for t in scripts/test-*.mjs; do
  echo -n "$t : "; node "$t" 2>/dev/null | grep '^结果'
done
```

---

## 8. 交付前检查单

- [ ] `npm run typecheck` 0 错误
- [ ] 全量 `scripts/test-*.mjs` 全绿
- [ ] `npm run build:tauri:web` 成功（需要安装包时 `npm run build:tauri`；本机打包前先按第 3 节注入 `LIB` 并清空 `NODE_OPTIONS`）
- [ ] 新增/修改的 UI 文案三语齐全
- [ ] 改动涉及 Windows 构建产物时：`node scripts/fix-artifact-integrity.mjs --check src-tauri/target/release/bundle/nsis` 无 Low（交叉编译时改用对应目标目录；根 `package.json` 没有 `fix:integrity:check` 脚本）
- [ ] **改版本时五处一致**（第 3 节末尾的四个 `grep` 全部命中同一段版本号）
- [ ] **出 Android 包时**：`:app:compileUniversalReleaseKotlin` 通过 → `zipalign -p 4` → `apksigner sign` →
      `aapt2 dump badging` 的 `versionCode` 与 `native-code` 与预期一致 → 记录字节数与 sha256
- [ ] 报告里**明确写出哪些没有实机验证**及残留风险

---

## 9. 关于「无法验证」的诚实边界

本机 **Electron 无法启动**（启动即退出，多次尝试），因此 Electron 的界面、动画与交互，
以及 Electron / Tauri 完整外观对照仍不能声称已实机验证。

Tauri / SDL 已有部分隔离原生场景记录，只能证明对应平台与源码快照下实际执行的步骤。
合成授权不是服务端授权，空配置不是用户数据迁移，CDP / HWND 观察也不是完整产品验收。

以下事项仍须保留「未验证 + 依据 + 待验证点」：

- 未实际运行的界面外观、动画、交互与跨宿主一致性
- 真实发布包安装、干净机启动与数据迁移
- Forge / Minecraft / 真实账号、网络服务与设备端到端行为

不能用构建成功或历史局部 smoke 代替当前源码的这些结论。

---

## 10. Tauri v2 迁移专项验证纪律（2026-11-11）

- Electron 保留为功能与外观对照基线；共享 React / CSS 代码能够构建，不等于 Tauri 原生窗口、权限、游戏启动或数据迁移已经等价。
- Tauri / Wry 的 `destroy()` 只表示销毁请求已排队；只有精确实例收到 `Destroyed`，且 Window 与 Webview manager 两张表均释放后，才可认为标签可重建。异步收尾超时必须保留 owner / Gate lease，禁止把排队成功、UI 回调返回或窗口不可见当作完成。
- 退出链必须在 `app.exit` / `request_restart` 前尝试并等待固定语音热键线程、歌词查询与媒体线程、HUD、AI 悬浮球、开发工具及联机会话 / 弹幕 / 小窗各自的异步收尾；一项失败不能跳过其余项，任何一项未确认都保持进程存活并报告失败，不能在 UI 线程使用 `block_on` / 阻塞 `recv`。
- 当前双表核验使用 Tauri Rust `get_window` / `get_webview`，依赖 `unstable` 特性；升级时需复核 API 与事件顺序，不据此扩大前端 capability。开发工具存在或其清理未确认时仍拒绝重启；未知 builder 副作用保留 owner，不能自动清空为成功。
- OfflineTranslate 只能走专用固定 HTTPS 源和固定文件名，不能接受调用方 URL / 文件名，不能扩大通用 Modrinth / CurseForge 白名单；有界下载、禁止重定向、取消后等待真实 writer 收尾和 no-overwrite 事务必须保留。自算 SHA-512 仅证明本次提交字节一致，不证明来源真实性。
- 新增或冻结的原生/网络夹具必须注明是否执行。合成授权、空 profile、离线构建和源码夹具都不能冒充真实服务端授权、真实 URL、Minecraft / Fabric 兼容或发布验收；用户要求减少测试时只做与当前改动直接相关的定向检查。
- Windows GPU 策略必须在首个应用插件初始化时读取并冻结，不能移到 Tauri 应用 `setup`（配置主 WebView 已在它之前创建）。启动设置使用官方 `app.path().app_data_dir()` 及有界单布尔投影；不要从 WebView 的 LocalData 猜测设置路径或为了此查询初始化凭据库。进程附加参数保留继承值，不用单窗 `.additional_browser_args` 覆盖 Wry 默认；重启前还原本模块添加的禁用参数。`hardwareAccelerationBooted` 只表示启动请求快照，不等于实测 GPU 状态；非 Windows 策略不得冒充已接线。
- AI 悬浮球必须复用共享页面，采用固定来源、精确自有实例及独立业务白名单；其设置读取只投影 `language` / `aiVoiceEnabled`，不能借此开放账号、目录或主窗权限。几何与 native 操作留在 UI 回合，Storage 读写在后台且等待真实 writer，持久化只写 `aiBallX/Y`。事件使用指定 label 的 `emit_to`，不要把 `window.emit` 误当作单窗投递；主窗与悬浮球共用同一个一次性工具确认队列。
- 稳定 AI 球显示资源与执行中业务分别登记。重启许可必须对应同一 Gate 的全部精确存活资源，不能按数量抵消业务请求或提前 finish owner；冻结入口前后都须在 UI 回合核验固定来源、native 身份、manager 双表及同一资源票。运行中的操作 / writer、Closing / Uncertain / 缺失 owner 仍拒绝，真正释放继续等待既有销毁回执；其它域（含 HUD / 开发工具）的重启限制不因此放宽。
- Windows AI 语音只在 `aiEnabled && aiVoiceEnabled` 时登记固定 `Ctrl+Alt+V`，使用专用消息线程且不安装键盘钩子。投递前在 UI 回合核验精确自有 HUD / 球，状态事件用 `emit_to`；内部 `ai:voiceState` 仅返回开关布尔值，不能冒充系统注册成功。桌面 HUD 命令消费者与移动 / 内嵌只读卡片分离，仅开放快照、转写、聊天和状态四个入口，实际业务须活动可见且语音开启。录音仅显式切换时请求设备，60 秒 / 12 MiB 封顶；取消、页面结束及迟到权限 / 转写结果均须释放或失效，退出要等待热键线程真实结束而非仅发送注销消息。
- 游戏日志只从当前受管进程的既有有界输出消费点进入共享诊断，保留原 `launch:event` 与本地日志，不扫描历史日志、启动参数或账号对象。入缓冲前传入本次已知秘密并复用通用脱敏器，固定 `info` / `game`，不要把 stderr 自动判为错误；缓冲和诊断快照继续受条数及序列化字节预算约束。日志接入失败不能中止游戏，上传仍须原用户授权；通用规则不能保证识别任意未标注秘密，离线缓冲检查也不等于真实游戏或上传验收。
- 普通模组与 Fabric API 安装必须从目标实例的有界版本继承链确认 MC / 实际加载器，并将官方同一文件的兼容标签与哈希绑定；不能信任调用方 game 字符串、文件名或 Forge 子串推断 NeoForge。写入前和提交前复核同一配置证据、目录与隔离策略，配置变化则取消发布；不扫描全量模组来代替版本证据。required 依赖仍按共享界面的现有提示与用户确认处理，不暗装额外依赖，也不把三个标签夹具当作真实源、完整依赖闭包或游戏兼容验收。
- Windows 歌词只在 `hudEnabled && hudShowLyrics && mode != local` 时读取公开 SMTC 并查询固定网易云接口，不依赖游戏或 AI 开关。SMTC 的 `Cancel()` 只是请求，异步操作与 Gate 票必须持有到可确认终态；退出有界等待真实媒体线程，不能把超时或发送取消视为完成。曲目切换、关闭及迟到歌词响应须按 generation 失效；重复时间轴快照不能反复重锚，暂停、seek、逐句校准及系统时钟变化沿用 Electron 进度语义。共享三行卡片保留原样式与三语，HUD 只增歌词快照 / ±1 校准及精确自有窗口的穿透开关；穿透恢复只探测当前鼠标点，不保存轨迹。离线模型 / TSX 检查不等于真实 SMTC、联网歌词、系统热键、DPI 或鼠标穿透验收。
- 联机诊断使用官方 `app.path().resource_dir()` 下固定 `easytier/` 资源，不回落到开发 vendor、不接受调用方文件路径，也不为诊断启动 core / cli 或申请提权。文件状态及 Windows PE / 架构检查只证明当次基本可用性，不能当作签名、来源、许可或真实组网验收；Windows 资源映射只列明正式 core / cli，驱动和 vendor 不得混入。主窗来源、DocumentAccess 与 Gate 保持原门禁；后台读取和系统交接持有自己的请求票至真实返回，弹幕配置只投影既有五字段，不因诊断读取账号、密钥或通用游戏目录。权限查询只读当前进程令牌，未知错误不能伪报为普通权限；完整大厅、LAN、浮层、二进制许可 / 来源与双机互联需另行完成。
- Windows 受管 EasyTier 会话只从固定包资源复制 core 到本次 UUID 私有目录，保持只读程序句柄及目录身份；复制哈希只证明字节一致，不证明发行来源。进程先挂起、加入自有 Job 后再运行，保留 `--no-tun` / DHCP / 加密固定参数，不接受任意 exe、额外参数、不自动提权或按镜像名杀进程。就绪仅由当前代次的实际输出触发；成员只发布真实自己，不虚构对端。启动取消和 IPC waiter 离开后，后台 owner 仍持有 Job、管道线程、目录与 Gate，直到确认 Job 空、child 已回收、reader 已结束且私有目录清理完成才可变为 idle；收尾未知不得清票或允许退出 / 重启。启动中的内部通知不伪发空大厅退房事件；仅就绪与确认清理后广播。虚拟 IP 输出不证明 Minecraft、信令、LAN 转发或双机连通，纯状态夹具与编译结果不能代替原生验收。
- UDP 成员发现与聊天只能由当前受管 core 会话的同代次后台 owner 持有；不接受前端指定目的地址，不以报文中的 playerId / virtualIp 作为大厅身份认证。报文、成员表、离开抑制、去重表、历史、命令队列和每回合收发均设上限，控制字符与畸形字段须拒绝；正常多行聊天保留。聊天票持有至实际消费或拒绝，即使 IPC waiter 离开也不能提前 finish。退房先停止业务、释放唯一 socket、拒绝排队命令，再继续原 Job / child / reader / 目录收尾；不得以发送 player-left 或 UDP send 成功当作远端确认。物理 UDP 广播不等于 no-tun 跨网可达，协议无认证的边界与后续转发 / LAN 验收须明确保留。
- 联机 HUD 与 AI / 歌词共用同一窗口 owner，退房或 `closeHudWindow` 只能重算所有内容的需求，不能终止仍承载其它卡片的宿主。成员从真实活动会话投影，仅公开 `enabled` / `opacity` / 展示成员；HUD 内部快照不开放完整大厅、聊天、设置或主窗业务权限。设置在后台串行读取，只把小投影交付 UI；事件在短 UI 回合复核精确实例后按 label 投递并读取最新状态。前端等待 native listen 注册回执后再读无参快照，实时事件覆盖迟到快照，卸载须处理迟到 unlisten；Electron 与 Tauri 复用原卡片。`syncOverlays` 需要分别重算已接入的 HUD 与弹幕，不得用任一分支冒充其它联机浮层；编译 / 纯投影 / TSX 检查不证明真实窗口、玩家、DPI、穿透或组网验收。
- Windows 弹幕窗口必须保持独立固定来源、固定 `danmaku` label、透明置顶不抢焦点和鼠标穿透；只接收当前受管会话同代次的真实聊天，配置只投影既有五字段，不能读取账号、密码或主窗设置。页面必须先注册 `launcher:event` 监听再请求 `mp:danmakuConfig`，实时消息优先于迟到快照，卸载清理 listener / resize / timer。窗口 owner 只有在精确 `Destroyed` 且 Window 与 Webview manager 双表为空后才释放；控制请求绑定单调意图序号，过期请求报 superseded。预构建边界失败可在 UI 确认无 native 副作用后恢复，builder/native/队列不确定状态必须保留 owner / Gate；源码夹具和编译不等于真实窗口、DPI、穿透、socket 或组网验收。
- Windows 联机小窗使用固定 `mini` 来源、精确自有实例和独立窄白名单；外观只投影共享 Provider 所需字段，不读取壁纸、账号、目录或密钥。普通 close 只撤销本次显示请求并允许重开，应用退出才进入 terminal；二者都须等待精确 `Destroyed` 与 manager 双表为空后才释放 owner / Gate。状态与聊天投递不得在线程运行时内 `block_on`，前端先订阅再读快照，实时事件优先于迟到快照，卸载屏蔽迟到回调。内部 `mp:miniDrag` 不增加公开 LauncherApi 或通用 window capability；源码 / TSX 夹具不证明真实拖动、DPI、焦点、外观或联机验收。
- 账号导入只做来源字段到 HCMCL 账号模型的映射，不猜源 OAuth 客户端：PCL 正式版与 HMCL 的微软 Client ID 不在账户文件里（构建注入 / JAR 清单），缺失时只能标为重新登录或临时可用。PCL 的 `CacheMs*ProfileJson` 是加密项，未列入解密键时名称 / UUID / 皮肤会整体丢失；HMCL 离线皮肤的本地文件与内置贴图不在导入范围，只迁移模型。新增来源字段先对照上游提交，测试用虚构凭据，不读取真实账号。
- Modrinth App 与官方启动器导入只读固定默认位置：`%APPDATA%\ModrinthApp\app.db` 以只读 SQLite 连接读取 `minecraft_users` / `instances`（旧版 `profiles`），账号令牌只交给既有导入会话，不回传页面或日志；官方启动器实例导入必须先由后端登记与文件选择器同源的目录身份授权，再复用 `external_versions` 扫描与导入，不能新开绕过授权的复制路径。Modrinth 实例复制必须拒绝符号链接、跳过宿主生成文件、限制数量与大小、失败时只删除本次新建的实例目录；未知加载器、移动端、数据库被占用都要明确拒绝，不猜测。
- Android 进程内 JVM 的边界必须原样保留：`JNI_CreateJavaVM` 只在 `surfaceCreated` 之后调用（GLFW 建窗要 `ANativeWindow`），屏幕尺寸与其它 JNI 查询一律带超时并可降级，跨线程调用先 `attach_current_thread` 再释放。运行时选择按 `javaVersion.majorVersion` 走「内置 / 已下载 / 有来源可下载 / 明确拒绝」四条分支，**不允许**在无来源时静默换用别的版本而不写明。`SOURCES` 只登记核对过 sha256 的条目；新增来源前先下载实测哈希，不能把「上游文件存在」当作可下载。声明的验证只到 `cargo check --target aarch64-linux-android` 与 Kotlin 编译，编译通过不等于 Forge 能起、运行时可解压、触控可用——设备端表现（尤其 Java 8/21 的真实启动与触控手感）一律标注未验证。
- Java 自动安装（`java:install`）只写数据根：安装根是数据根下的 `java/`（便携版 `exe/HCMCL/java`，普通版 `AppData/<app>/java`），**不依赖当前游戏目录**；因此 `lib.rs` 在 `operation_game_dir` 之前就分派该 channel，弹窗点下即失败的多是元数据阶段。`javaRootAbs` 与 `portable` / `gameDirAbs` 一样是只读派生物，禁止从 `settings:set` 写入或落盘；改数据根会连带改变它，写断言时别把它当成持久化字段。检测侧 `runtime::java_scan_roots` 先扫数据根 `java/` 再扫各游戏目录 `java/`（兼容旧的 `<gameDir>/java` 安装）。下载链路的约束：**不设全局总超时**（只有单候选 `PACKAGE_ATTEMPT_SECS` + 分块停滞超时），官方失败后才按 `JAVA_MIRROR_PREFIXES` 前缀走镜像，镜像只加速、完整性仍以 Adoptium 官方 SHA-256 与大小为准，不能为了「能下」放宽摘要校验或扩大重定向域白名单。元数据与归档缓存都在数据根 `.hcmcl-cache/java/`：元数据接口不可达时回退上次成功缓存，归档校验通过即复用。错误必须带阶段前缀（元数据 / 下载 / 校验 / 解压 / 探测 / 发布 / 保存），否则前端只把它写进启动日志，用户看到的仍是「任务一闪而过」。32 位 Windows 走 Temurin x86（`target_platform` 的 `x86` 分支与 `binary.rs` 的 PE `0x14c`），是否有对应主版本以 Adoptium 元数据为准。

---

### Windows WebView2 空闲内存目标（0.9.1-dev2，2026-12-27）

- `hardware_accel::init()` 的 `on_webview_ready` 只对 `main` 主窗口调用 WebView2 `ICoreWebView2_19::SetMemoryUsageTargetLevel(LOW)`；best effort，不更改 `hardwareAcceleration`，不影响其它标签窗口的创建策略。
- 这是运行时的内存目标请求，不是上限保证。Windows x64 发布构建、默认启用 GPU、隔离 WebView2 数据目录的观测中，启动头 15 秒私有工作集约 134–135 MiB；首页打开后 35–300 秒进程树（启动器 + 全部 WebView2 子进程）观测值最高约 83.4 MB。只据此记录本机空闲样本，不外推其它 WebView2 Runtime、设备或启动峰值。
- Windows 真机窗口截图中公告弹窗、导航和首页可见；没有用 `--disable-gpu`。需要复测时复用临时便携目录和真实发布 exe，并按 PID 父子关系汇总 `WorkingSetPrivate`，不要只读取主进程。

### 主窗口内存与可见性（0.9.1-dev3，2026-12-28）

- 首页与简中兜底词典同步加载。`prepareLocale` 合并同语言的并发请求，主窗口、迷你窗和 AI 悬浮球须等词典就绪后再应用语言。主题、模型和文件管理器各有局部 `Suspense`，避免加载时卸载首页和业务监听。翻译历史清理要跳过当前页面和在途请求，避免长列表反复翻译。
- Windows 壁纸通过无参 `launcher_wallpaper_image` 返回二进制，只允许当前可信主文档读取已选的私有文件。保留 `DocumentAccess`、目录身份验证、单解码许可和生命周期门禁。Rust 取窗口物理尺寸，前端按 `devicePixelRatio` 换算，两端均按 128 px 向上分档。设置预览复用背景 Blob，换档、卸载与迟到响应都要释放旧 URL。其他平台继续用 `wallpaperData()`。
- Windows 隐藏原生窗口后，WebView2 仍可能报告 `document.hidden === false`。`hardware_accel::sync_main_visibility` 在 UI 线程按主 HWND 当前可见性和最小化状态设置 Controller `IsVisible`。失焦不代表隐藏；新增显示、隐藏入口要覆盖恢复路径，不能暂停整个 WebView。`useAdaptivePolling` 只用于界面读取，恢复时立即刷新，应用异步结果前检查 `current()`。下载、启动、联机与消息订阅保持运行。
- 回归：`node scripts/test-tauri-progress.mjs` 覆盖轮询代次与 Blob 释放；`cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- wallpaper:: hardware_accel:: desktop_shell:: document_access:: --test-threads=1`。实机按同一时间点比较完整进程树私有工作集；测试条件与结果见 `plan.md` §121。

## HCMCL CLI（npm 包 hcmcl-cli，纯 TUI）

- 目录 `HCMCL CLI/`：Rust + ratatui + crossterm 的纯终端启动器，**无 Tauri / WebView**，不加入根 npm workspace，
  不影响根 `src/` 与 `src-tauri/` 的 Tauri 构建；它有自己的 `.gitignore`（`target/`、`dist-npm/`）。
- 版本 `0.1.3`（2026-12-20 发布）与主仓库版本相互独立；npm 主包 `hcmcl-cli` 通过 `optionalDependencies` 依赖六个平台包
  `hcmcl-cli-<windows|linux|darwin>-<x64|arm64>`（Windows 平台包用 `windows`，`win32` 名称会被 npm 垃圾包检测拒绝），
  `bin/hcmcl.js` 按 `process.platform/arch` 解析并 spawn 原生二进制。
- **不包含启动器自动更新**：不要给 CLI 加 update 通道 / 自动检查逻辑；升级仅通过 npm 重装。
- 数据根默认独立（Windows `%APPDATA%\hcmcl-cli` 等），状态文件 `cli-state.json`；`--data-dir` 可指向桌面版数据目录
  首次导入 `storage-state.json` 的 settings 安全子集（只读，不覆盖桌面文件）；凭据放系统 keyring（Linux 使用 `linux-native`）。
- 已实现（0.1.3）：离线 / 微软设备码 / Yggdrasil 登录与过期自动刷新、版本清单（官方 / BMCLAPI）、原版安装（客户端 / 库 / natives / 资源/日志配置）、
  Fabric / Forge / NeoForge 安装、Java 自动检测与 Adoptium 自动安装、启动与日志 / 进程树停止、Modrinth 搜索安装与更新检查、
  `.mrpack` 导入导出与按源更新、内容页启停/删除、账号导入（HMCL/官方/PCL2 JSON、Modrinth `app.db`）、公告/反馈、重定向确认、
  局域网 UDP 联机房间/聊天。未迁移的桌面功能与差异见 `HCMCL CLI/README.md`，报告时不要宣称完全等价。
- **启动/加载器/Java 的坑（0.1.3 修复）**：
  - 现代版本（1.20.1 / 1.21.x）的原生库是 `natives-windows[-x86|-arm64]` 这类分类器库，规则里只有 `os.name` 没有 arch；
    `select_libraries` 必须按架构筛掉其它分类器，`native_extract` 必须提取这些分类器库（旧实现只认 `natives` 字段 → natives 目录为空 → 游戏退出码 1）。
  - 合并继承链时库要按 `group:artifact:classifier` 去重且**子版本覆盖父版本**（Fabric 的 ASM 更新版本要覆盖原版旧版本），否则类路径冲突。
  - `mainClass == cpw.mods.bootstraplauncher.BootstrapLauncher`（Forge/NeoForge 1.17+）时**不要把原版 client jar 放进 `-cp`**，
    BootstrapLauncher 会自己定位打补丁后的 `minecraft` 模块；否则 `java.lang.module.ResolutionException: Module minecraft contains package ...` 退出码 1。
  - Forge / NeoForge 官方安装器运行前 `game_dir/launcher_profiles.json` 必须存在（否则 `There is no minecraft launcher profile` 失败），
    内容最小为 `{"profiles":{},"selectedProfile":"","clientToken":"","authenticationDatabase":{},"selectedUser":{}}`。
  - Java 检测必须递归扫描数据根 `java/` 与游戏目录 `java/`、`JAVA_HOME` / `PATH` / 系统 Java 目录；兼容规则：`major == required` 或
    `required >= 16 && major > required`；缺失兼容 Java 时自动下载 Adoptium JRE，自动安装的 Java **不能**回写固定 `javaPath`。
    Adoptium GitHub 链接优先走镜像前缀（`ghfast.top` / `gh-proxy.com`）再直连，缓存先校验 SHA-256。
  - 启动参数需兜底补齐 `-cp` / `-Djava.library.path`、日志配置、`auth_session`（离线为 `0`），Fabric 的 `-DFabricMcEmu=` 要去掉首尾空格。
- 发布流程：`cargo test`、`cargo build --release`；版本号需同步 `Cargo.toml` / `Cargo.lock` / `package.json` 与六个 `optionalDependencies`；
  `node scripts/package-npm.mjs --stage <target> <binary>` 生成 `dist-npm/`（Windows 目录为 `hcmcl-cli-windows-x64` 等）；
  **先发布六个平台包，再发布主包 `hcmcl-cli`**，且必须进入各包目录执行 `npm publish --access public`（不能传相对目录名）。
  跨平台二进制由 `.github/workflows/publish-hcmcl-cli.yml` 在 GitHub Actions 构建（本机只有 Windows 工具链）。
- 工作流注意：`workflow_dispatch` 仅当 workflow 在默认分支存在时可用；临时分支可用 `cli-v*` 标签触发构建。
  macOS arm64 不能指定 `macos-14`（无 arm64 runner），统一用 `macos-15-intel` 交叉编译；Windows arm64 需要
  `ilammy/msvc-dev-cmd` 的 `amd64_arm64` 环境与 LLVM clang。

## HCMCL Lite（独立产品，Windows 单平台）

- 目录：`HungerCat MineCraft Launcher Lite/`，纯 C++17 + SDL2 自绘，**不在父仓库入库**（根 `.gitignore` 已排除）。构建入口为 `scripts/build.ps1`，打包入口为 `scripts/package-windows.ps1`；`build.sh`、`package-linux.sh`、`test-package-linux.sh` 已于 2026-12 删除，CMake 对非 Windows 平台直接报错。
- 验证命令（VS 2022 BuildTools 自带 CMake）：
  `cmake --build <build-dir> --config Release`，再 `cmake --build <build-dir> --config Release --target RUN_TESTS`。2026-12-01 Windows x64 全量 **18/18 CTest**，native-window 94.89s。
- 打包：`package-windows.ps1 -BuildDir <build> -Executable <build>\Release\HungerCatLite.exe -Version 0.7.6-dev2 -Architecture x64 -LicenseManifest <manifest.json> -RuntimeDirectories <VC143.CRT x64> -RuntimeLibraries @('msvcp140.dll','msvcp140_codecvt_ids.dll','vcruntime140.dll','vcruntime140_1.dll') -DistRoot <新的 dist 目录>`。命令行用 `-File` 传数组会被合并成单个字符串，必须在当前 PowerShell 会话用 `&` 调用。
- 界面约定：侧边栏固定 208px，内容区从 x=256/y=138 开始；`button/choose/field` 等共享控件的 id 是 native-window 测试的点击契约，改布局时保留 id 与可滚动可达性。卡片使用 `rounded(panel)` 自动 1px 描边；新增颜色优先复用 `bg/panel/cardBorder/line/fg/muted/blue/red`。
- 当前产物：`dist-native-20261201-ui/`（便携 ZIP、根级更新 ZIP 与 SHA-256）。未签名、未上传；真实游戏启动、外网账号与人工跨 DPI 视觉仍未验收。
# Pirten 会话自动交接规则（Codex CLI / AGENTS.md）

## 78~80 轮自动交接硬规则

为避免触发单会话 100 次调用上限或 250K 输入上下文上限（本站不启用上下文压缩），请在长任务中严格执行以下交接流程：

1. **主动计数与预警**：
   - 在连续开发与工具调用过程中，持续关注当前会话累计工具/助手轮次与上下文体积。
   - 正常阶段专注于端到端代码修改、命令验证与排查，无需提前打断任务。

2. **触发交接时机（满足任一条件即执行）**：
   - 当前会话助手/工具轮次达到 **78~80 轮**；
   - 或自估当前上下文输入已接近 **180K~200K tokens**（长日志、大文件较多时提前触发）。

3. **交接动作（写入 `HANDOFF.md` 后停下）**：
   - 立刻将当前进行中的最小改动收尾到可编译/可定位状态，不要在临近上限时开启新的大重构。
   - 在项目根目录创建或覆盖写入 `HANDOFF.md`，必须包含以下 5 节：
     1. **当前总目标与验收标准**（一句话说明最终要做成什么、怎么算通过）
     2. **已完成改动清单**（精确列出改过的文件路径、关键函数/符号与改动要点）
     3. **已运行验证与真实结果**（命令、通过项、当前仍存在的失败点与原样报错摘要）
     4. **未完成事项与下一步第一条指令**（按顺序写明新会话接手后立刻要做的 1~3 步）
     5. **关键约束与已排雷结论**（明确不能碰的边界、已经试过但行不通的方案）
   - 写完 `HANDOFF.md` 后，在回复中明确提醒用户：
     > 「当前会话已接近 80 轮安全交接点，我已把完整进度、文件清单与下一步指令写入 `HANDOFF.md`。请新开一个会话，首句直接发送：`阅读 HANDOFF.md 继续执行`，即可无缝续接。」

4. **新会话接手规则**：
   - 当用户要求阅读 `HANDOFF.md` 继续时，先完整读取 `HANDOFF.md` 与其中提到的关键文件，再从「下一步第一条指令」继续推进，不要重复做已完成的改动。
   - 全部任务验收完成后，可按需更新或清理 `HANDOFF.md`。
