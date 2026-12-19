# 服务端 GitHub Release 自动同步

服务端（`server/`，纯 PHP + `data.json`，不随仓库分发）可以直接从 GitHub Release
生成更新日志与下载链接：GitHub 发布 Release 后，Webhook 会通知服务端拉取该版本，
自动写入 `versions[]`，正式版还会被设为「最新」，启动器随即能检查到更新。

## 1. 配置

**推荐直接在后台配置**：登录 `/admin` →「更新发布」→「GitHub 自动同步」卡片，填写仓库、
镜像前缀、自动发布开关、Token 与 Webhook Secret，点「保存配置」即可。后台保存的配置写入
`data.json` 的 `github` 段（`data.json` 已被 `.htaccess` / Nginx 拒绝外部访问），
接口只返回「是否已设置」，**不会回显 Token / Secret**。

`server/config.php` 末尾的 `HC_GITHUB_*` 常量只作为**初始默认值**（后台保存过的键会覆盖常量）：

```php
define('HC_GITHUB_REPO', 'JOHNNY-beep456/HungerCat_MineCraft_Launcher');
define('HC_GITHUB_TOKEN', '');             // 可选；公开仓库只读，填了可提高 API 限额
define('HC_GITHUB_WEBHOOK_SECRET', '');    // 必填才启用 Webhook
define('HC_GITHUB_DOWNLOAD_PREFIX', '');   // 可选镜像前缀，如 https://ghfast.top/
define('HC_GITHUB_API_BASE', 'https://api.github.com'); // 仅常量，后台不可改
define('HC_GITHUB_AUTO_PUBLISH', true);    // 正式版自动设为最新
```

- 所有常量都有缺省值，**不配置也能用后台保存的配置**；两者都为空时 Webhook 关闭。
- 后台保存语义：**密码框留空 = 保持不变**；要清空 Token / Secret 需勾选对应的「清除」。
- `HC_GITHUB_DOWNLOAD_PREFIX` 必须是无凭据的 https 地址；写入的是
  `前缀 + GitHub 资产地址`（例如 `https://ghfast.top/https://github.com/...`）。
  改前缀后旧记录不会自动改写，重新同步一次即可覆盖。
- **同步时可勾选「同时上传到 S3」**（CLI 用 `--upload-s3`）：服务端会把产物下载到临时文件、
  按 GitHub digest 校验后转存 S3，下载链接改为本站 S3 代理地址（公开/私有桶都可用）；
  单个资产失败只告警并保留镜像 GitHub 链接，不中断整次同步。
  服务端下载会先直连 GitHub，失败后自动改用上面配置的镜像前缀重试。
- 同步依赖服务器的 PHP 启用 `curl` 扩展，并配置了可用的 CA（`curl.cainfo` 或系统证书）；
  与 GitHub 的 TLS 校验始终开启。

## 2. Webhook（即时触发）

GitHub 仓库 → Settings → Webhooks → Add webhook：

- **Payload URL**：`https://<你的域名>/api.php?action=github_webhook`
- **Content type**：`application/json`
- **Secret**：与后台保存的「Webhook Secret」（或 `HC_GITHUB_WEBHOOK_SECRET`）完全一致
- **Which events**：只勾 `Releases`

服务端行为：

- 先校验 `X-Hub-Signature-256`（HMAC-SHA256），失败返回 401；Secret 未配置返回 503。
- `ping` 事件返回 `{"ok":true,"pong":true}`，用于在 GitHub 上点「Redeliver」自检。
- `release` 事件只处理 `published` / `released` / `prereleased`；其它动作返回
  `{"ok":true,"ignored":true}`。
- 收到事件后会**重新拉取** `/repos/{repo}/releases/tags/{tag}`，确保拿到完整 assets 与 digest。

## 3. 后台按钮 / cron 兜底

后台「更新发布」页新增「GitHub 自动同步」卡片：

- 上方表单可直接保存仓库、下载镜像前缀、自动发布开关、Token、Webhook Secret；
- 「立即同步最新 Release」→ `admin_github_sync`；
- 「同时把产物上传到 S3」→ 转存成功后该版本优先使用桶内下载地址（需先在 S3 卡片启用）；
- 勾选「同步全部历史 Release」→ 补最近 20 个版本（按发布时间正序 upsert）。

Webhook 漏推时可用 CLI（必须在命令行运行）：

```bash
php github-sync.php                 # 同步最新一个 Release
php github-sync.php --all           # 补最近 20 个
php github-sync.php --upload-s3     # 同步并转存 S3（可叠加 --all）
php github-sync.php --dry-run       # 只打印将写入的摘要，不写 data.json
```

crontab 示例：

```cron
*/15 * * * * php /www/server/github-sync.php >> /www/server/github-sync.log 2>&1
```

重复同步按版本号 upsert，幂等；与后台手工发布共用 `data.json.release.lock`，
锁被占用时后台返回 502 / CLI 退出码 1。

## 4. 产物映射

| GitHub 资产 | target | Tauri kind | 官网/旧客户端 |
| --- | --- | --- | --- |
| `..._x64-setup.exe` / `x86` / `arm64` | `win32-x64` / `win32-ia32` / `win32-arm64` | `nsis` | 安装版 |
| `..._x64_en-US.msi` 等 | 同架构 | `msi` | —（仅 Tauri） |
| `HungerCatMineCraftLauncher_<ver>_<arch>_portable.zip` | 同架构 | `portable` | 便携版 |
| `..._amd64.deb` / `arm64` / `armhf` | `linux-x64` / `linux-arm64` / `linux-armv7l` | `deb` | 安装版 |
| `..._amd64.AppImage` / `aarch64` | 同架构 | `appimage` | 便携版 |
| `..._x64.dmg` / `aarch64` | `darwin-x64` / `darwin-arm64` | `dmg` | 安装版 |
| `.apk` | `android-*` | `apk` | 仅 Tauri |

- SHA-256 与大小直接取 GitHub 资产的 `digest` / `size`；**缺 digest 的资产会被跳过**并在
  后台/CLI 输出告警，服务端不会下载补算。
- `.msix` / `.msixbundle` / `.cer` / `.sha256` 等非客户端产物自动忽略。
- 自动同步要求文件名带明确架构（例如 `weird-name.exe` 会被忽略），避免误覆盖正式包。
- 同一 target 同时存在 NSIS 与 MSI 时，官网/旧客户端优先用 NSIS，Tauri 清单两者都保留。

## 5. 发布策略

- 只同步非 draft 的 Release；tag 必须能解析为版本号（`v0.8.3` / `0.8.3-dev6`）。
- 正式版（非 pre-release）自动 upsert，并在版本号**严格大于**当前 `latestVersion` 时设为最新。
- pre-release 只登记产物与更新日志，不设最新；`important` 保留后台手工设置，不会被自动置位。
- 旧版本重新同步不会把 `latestVersion` 回退。
- 更新日志直接使用 Release body（Markdown），启动器与官网都按 Markdown 渲染。
- **本地覆盖**：同步写入的版本带 `github` 元数据
  `{ tag, syncedAt, overrides: { notes, prerelease, important } }`。后台
  「发布 / 更新版本」修改更新日志、预发布、重要版本时，只有值确实发生变化的字段会被记为本地覆盖
  （`overrides.* = true`）；之后再次同步保留这些本地值，不再用 GitHub Release 的 body / prerelease 覆盖。
  未修改的字段仍跟随 GitHub（重复同步会刷新 Release body 与预发布标记）。
- **旧记录兼容**：升级前已同步过、还没有 `github` 元数据的版本，首次再次同步时会把与本次 GitHub
  数据不同的现有字段视为本地修改保留并记入覆盖；`important` 无论何时都不会被同步清除。

## 6. 验证

1. 后台卡片点「立即同步最新 Release」，应显示同步版本与「上次同步」时间。
2. 公开接口：

```bash
curl 'https://<域名>/api.php?action=update&runtime=tauri-v2&target=win32-x64'
curl 'https://<域名>/api.php?action=versions'
```

应返回该版本的 `tauriArtifacts`（含 `filename/url/sha256/size`）且 `latestVersion` 已更新。

3. Webhook 自检：GitHub Webhook 页面点 `Redeliver` 的 `ping`，应返回 200 `{"ok":true,"pong":true}`。

## 7. 常见错误

| 现象 | 原因 / 处理 |
| --- | --- |
| 401 `Webhook 签名校验失败` | Secret 不一致，或反向代理改写了请求体（必须原样转发 `php://input`） |
| 503 `GitHub 同步未启用` | `HC_GITHUB_WEBHOOK_SECRET` 为空；先配置 Secret 或改用后台按钮/CLI |
| 502 `GitHub API 返回 HTTP 403` | 触发 API 限额，配置 `HC_GITHUB_TOKEN` |
| 502 `无法连接 GitHub API` | 服务器缺 cURL 扩展，或 CA 未配置（不要关闭 TLS 校验） |
| 同步成功但某架构收不到更新 | 检查资产名是否含架构、是否为 `.msix` 等被忽略类型；后台会列出忽略原因 |
| `草稿 Release 不同步` | GitHub 上的 Release 仍是 Draft，先在 GitHub 点「发布」 |
