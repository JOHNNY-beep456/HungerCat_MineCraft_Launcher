# HCMCL 桌面插件开发（CE API v1）

从 `0.9.0-dev1` 起，桌面主版可以安装 CE 格式的 `.hcmplug`。插件用 HTML、CSS 和 JavaScript 实现页面，由启动器注入 `window.hcm`。移动端暂不加载外部插件。

## 创建并安装示例

在已安装项目依赖的主仓库根目录执行：

```sh
npm run build:plugins
node packages/plugin-cli/dist/cli.js init demo
node packages/plugin-cli/dist/cli.js validate demo
node packages/plugin-cli/dist/cli.js pack demo
```

在启动器「插件 → 安装本地插件」中选择 `demo/org.example.demo-1.0.0.hcmplug`。核对名称、ID、版本与权限，逐项勾选后点「启用」。也可以选择「保持禁用」，稍后再启用。打开新增的 `demo` 页面，示例会显示启动器版本。

修改 `demo/dist/index.html` 后，递增 `demo/plugin.json` 的 `version` 再打包安装。同一个 ID 只保留一个已安装版本；每次安装都需要重新授权、重新选择插件首页。切换本地和市场来源前，先卸载原插件。卸载默认保留 `plugins/data/<id>.json`，同 ID 插件获得存储授权后可以继续读取，请勿在其中存放凭据。

## 清单与包结构

`.hcmplug` 是 ZIP，根目录必须有 UTF-8 的 `plugin.json`。CLI 会打包 `dist/`、`plugin.json` 及存在的 `README.md`、`LICENSE`。将所有页面入口和静态资源放在 `dist/` 内，使用相对路径，如 `./app.js`，不要在资源路径后附加查询串或片段。

```json
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "org.example.demo",
  "name": "示例插件",
  "version": "1.1.0",
  "description": "显示启动器版本和打开次数",
  "author": { "name": "示例作者" },
  "license": "MIT",
  "entry": { "type": "web", "page": "dist/index.html" },
  "contributes": {
    "pages": [{ "id": "main", "titleKey": "page.title", "entry": "dist/index.html" }],
    "home": [{ "id": "welcome", "entry": "dist/index.html" }]
  },
  "permissions": ["storage:own"],
  "network": { "origins": [] }
}
```

- `id` 采用小写字母、数字、点和连字符，长度为 3–128，首尾为字母或数字。建议使用反向域名。`hcmcl.` 前缀、`data`、`registry.json` 和系统设备名保留。`version` 为最多 64 字节的 SemVer。
- `entry.page` 必填。没有 `pages` 和 `home` 时自动生成 `main` 入口。各贡献项 ID 在插件内唯一，页面与首页合计上限 64 个，其中首页最多 8 个。`settings`、`commands`、`themes` 目前只校验清单，主版尚未提供对应扩展入口。
- 页面地址为 `plugin:<插件 ID>:<页面 ID>`。`home` 提供可选首页，需由用户在「插件」中选定；已启用的自定义主页优先显示。「禁用全部外部插件」会清除插件首页选择。
- 压缩包和单个文件各限 20 MiB，解压合计 64 MiB，最多 2000 个条目，清单限 256 KiB。禁止符号链接、绝对路径、反斜杠和 `..` 路径段。

## 在页面中使用 SDK

将以下内容放在上例的 `dist/index.html`。`init` 在宿主状态就绪时触发；注册较晚时也能收到当前状态。`update` 同步主题、语言和获准读取的选择信息，页面关闭时可用 `dispose` 清理资源。

```html
<p id="status"></p>
<script>
  const statusLine = document.getElementById('status')
  window.hcm.on('init', async (state) => {
    try {
      const count = (await window.hcm.storage.get('visits') ?? 0) + 1
      await window.hcm.storage.set('visits', count)
      statusLine.textContent = `HCMCL ${state.launcherVersion} · 第 ${count} 次打开`
    } catch {
      statusLine.textContent = '无法读写插件数据'
    }
  })
  window.hcm.on('update', ({ theme }) => {
    document.body.style.color = theme === 'dark' ? '#fff' : '#222'
  })
</script>
```

`window.hcm.getState()` 在初始化前返回 `null`。`navigate('main')` 优先打开本插件同名页面，也可以传入当前可见的完整页面 ID。`call(能力名, 参数)` 返回 Promise；拒绝、不可用或超时都需要处理。单帧每秒最多处理 32 条消息，单条消息最多 1 MiB，调用超时为 15 秒。类型见 [plugin-sdk](../packages/plugin-sdk/src/index.ts)。

| 清单权限 | 能力名及参数 |
| --- | --- |
| `accounts:read` | `accounts.list`，返回可展示的账号信息，含名称、标识和皮肤信息 |
| `accounts:write` | `accounts.select`，`{ id }` |
| `versions:read` | `versions.list`，获取已安装的实例 |
| `versions:install` | `versions.install`，`{ id, dirId? }` |
| `versions:launch` | `runtime.launch` 启动当前选择，`runtime.stop` 请求停止 |
| `system:read` | `system.info`，平台、启动器版本与内存 |
| `ui:toast` | `ui.toast`，`{ message }`，简写 `hcm.toast(message)` |
| `ui:openExternal` | `ui.openExternal`，`{ url }`，仅 HTTPS |
| `storage:own` | `storage.get`、`storage.set`、`storage.remove`，简写如上例；键长 1–128 字节，整个 JSON 最多 512 KiB |

未授予读取权限时，状态中的账号和当前版本为 `null`，实例列表为空。清单里标为「预留」的权限尚无可调用能力。插件只能使用宿主提供的 SDK，页面在 `sandbox="allow-scripts"` 的 iframe 中运行。

## 联网和市场

在 `network.origins` 声明精确 HTTPS 来源，例如 `https://api.example.org`，不要带路径、末尾斜杠或通配符。兼容 `permissions` 里的 `net:origins:https://api.example.org`，两种写法合并后逐项授权，最多 32 个来源。来源用于网络请求、图片和媒体；脚本与样式应打进插件包。跨域读取仍受目标服务的 CORS 策略限制。**本地模式**关闭市场、插件外部网络来源、版本安装与打开外部链接，仍可安装本地包。

主版使用 [CE 插件市场](https://hcmcl.johnnyblog.top/plugins) 和 `/api/v1/market/` 接口。市场包安装时核对大小、SHA-256、插件 ID 和版本。只有从市场安装的插件参与「检查更新」；本地包由用户手动更换。主程序自动更新沿用原有设置，与插件更新分开。
