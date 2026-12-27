#!/usr/bin/env node
// HCMCL 插件 CLI：init / validate / pack。只操作指定目录，不访问网络。
import AdmZip from 'adm-zip'
import { existsSync, mkdirSync, readFileSync, readdirSync, lstatSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { MAX_ARCHIVE_ENTRIES, MAX_ENTRY_BYTES, MAX_PACKAGE_BYTES, MAX_UNCOMPRESSED_BYTES, validateManifest, validRelativePath } from '@hcmcl/plugin-manifest'

const usage = `hcmcl-plugin <command> [dir]

  init <dir>       创建最小插件骨架
  validate [dir]   校验 plugin.json 与入口文件
  pack [dir]       生成 <id>-<version>.hcmplug
`

function fail(message: string): never {
  console.error(`[hcmcl-plugin] ${message}`)
  process.exit(1)
}

function readManifest(dir: string): { raw: unknown; path: string } {
  const path = join(dir, 'plugin.json')
  if (!existsSync(path)) fail(`缺少 ${path}`)
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.size > 256 * 1024) fail('plugin.json 必须是 256 KiB 以内的普通文件')
  try { return { raw: JSON.parse(readFileSync(path, 'utf8')), path } } catch { fail('plugin.json 不是有效 JSON') }
}

function validate(dir: string): { id: string; version: string; entries: string[] } {
  const { raw } = readManifest(dir)
  const result = validateManifest(raw)
  if (!result.ok || !result.manifest) fail(`manifest 无效:\n- ${result.errors.join('\n- ')}`)
  const manifest = result.manifest
  const entries = [manifest.entry.page, ...(manifest.contributes?.pages ?? []).map((p) => p.entry),
    ...(manifest.contributes?.home ?? []).map((p) => p.entry)]
  for (const entry of entries) {
    if (!existsSync(join(dir, entry)) || !lstatSync(join(dir, entry)).isFile()) fail(`入口文件不存在: ${entry}`)
  }
  console.log(`OK ${manifest.id}@${manifest.version} (apiVersion ${manifest.apiVersion})`)
  return { id: manifest.id, version: manifest.version, entries }
}

function init(dir: string): void {
  const target = resolve(dir)
  if (existsSync(target) && readdirSync(target).length > 0) fail(`目录非空: ${target}`)
  mkdirSync(join(target, 'dist'), { recursive: true })
  const id = `org.example.${basename(target).toLowerCase().replace(/[^a-z0-9-]/g, '') || 'plugin'}`
  writeFileSync(join(target, 'plugin.json'), JSON.stringify({
    schemaVersion: 1,
    id,
    name: basename(target),
    version: '1.0.0',
    apiVersion: 1,
    description: 'HCMCL 插件示例',
    author: { name: 'Your Name' },
    license: 'GPL-3.0-or-later',
    repository: 'https://github.com/you/your-plugin',
    entry: { type: 'web', page: 'dist/index.html' },
    contributes: { pages: [{ id: 'main', titleKey: 'page.title', icon: 'cube', order: 50, entry: 'dist/index.html' }] },
    permissions: ['storage:own'],
    network: { origins: [] }
  }, null, 2))
  writeFileSync(join(target, 'dist', 'index.html'), `<!doctype html>
<html lang="zh-CN">
  <head><meta charset="utf-8"><title>Plugin</title></head>
  <body>
    <h1 id="title">你好，HCMCL</h1>
    <script>
      const title = document.getElementById('title')
      window.hcm.on('init', (state) => {
        document.body.style.color = state.theme === 'dark' ? '#fff' : '#222'
        title.textContent = '你好，HCMCL ' + state.launcherVersion
      })
    </script>
  </body>
</html>
`)
  writeFileSync(join(target, 'README.md'), `# ${basename(target)}\n\nHCMCL 插件。\n`)
  writeFileSync(join(target, '.gitignore'), 'node_modules\n*.hcmplug\n')
  console.log(`created ${target}`)
}

function walk(root: string, current: string, out: string[]): void {
  for (const name of readdirSync(current)) {
    if (name === 'node_modules' || name === '.git') continue
    const path = join(current, name)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) fail(`不能打包符号链接: ${name}`)
    if (stat.isDirectory()) walk(root, path, out)
    else out.push(relative(root, path).replace(/\\/g, '/'))
  }
}

function pack(dir: string): void {
  const { id, version, entries } = validate(dir)
  const files = ['plugin.json']
  for (const name of ['dist', 'README.md', 'LICENSE']) {
    const path = join(dir, name)
    if (!existsSync(path)) continue
    if (lstatSync(path).isSymbolicLink()) fail(`不能打包符号链接: ${name}`)
    if (statSync(path).isDirectory()) walk(dir, path, files)
    else files.push(name)
  }
  if (entries.some((entry) => !files.includes(entry))) fail('请将所有入口文件放在 dist/ 内')
  if (files.length > MAX_ARCHIVE_ENTRIES) fail('插件包条目超过上限')
  const zip = new AdmZip()
  let total = 0
  for (const file of files) {
    const stat = lstatSync(join(dir, file))
    if (!validRelativePath(file) || !stat.isFile() || stat.size > MAX_ENTRY_BYTES) fail(`无效文件或文件过大: ${file}`)
    total += stat.size
    if (total > MAX_UNCOMPRESSED_BYTES) fail('插件包解压后超过 64 MiB')
    zip.addFile(file, readFileSync(join(dir, file)))
  }
  const output = join(dir, `${id}-${version}.hcmplug`)
  const bytes = zip.toBuffer()
  const size = bytes.length
  if (size > MAX_PACKAGE_BYTES) fail(`插件包超过 20 MiB: ${size}`)
  if (existsSync(output) && !lstatSync(output).isFile()) fail('输出路径必须为普通文件')
  writeFileSync(output, bytes)
  console.log(`packed ${output} (${size} bytes)`)
}

const [command, target = '.'] = process.argv.slice(2)
try {
  if (command === 'init') init(target)
  else if (command === 'validate') validate(target)
  else if (command === 'pack') pack(target)
  else { console.log(usage); process.exit(command ? 1 : 0) }
} catch (cause) {
  fail(cause instanceof Error ? cause.message : String(cause))
}
