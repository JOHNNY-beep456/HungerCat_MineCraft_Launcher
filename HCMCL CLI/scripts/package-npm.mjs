#!/usr/bin/env node
// 生成 npm 发布目录：主包 + 各平台二进制包（dist-npm/）。
// 用法：
//   node scripts/package-npm.mjs --stage <target> <binary-path>
//   node scripts/package-npm.mjs --main-only
// target 示例：win32-x64 / win32-arm64 / linux-x64 / linux-arm64 / darwin-x64 / darwin-arm64
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = pkg.version
const dist = join(root, 'dist-npm')
const TARGETS = ['win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64', 'darwin-x64', 'darwin-arm64']

function stageMain() {
  const out = join(dist, 'hcmcl-cli')
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  cpSync(join(root, 'bin'), join(out, 'bin'), { recursive: true })
  for (const file of ['README.md', 'CHANGELOG.md', 'LICENSE']) {
    if (existsSync(join(root, file))) cpSync(join(root, file), join(out, file))
  }
  cpSync(join(root, 'package.json'), join(out, 'package.json'))
  console.log('staged main package:', out)
}

function stageTarget(target, binaryPath) {
  if (!TARGETS.includes(target)) {
    console.error('未知 target:', target, '可用:', TARGETS.join(', '))
    process.exit(1)
  }
  const binSrc = resolve(binaryPath)
  if (!existsSync(binSrc)) {
    console.error('找不到二进制文件:', binSrc)
    process.exit(1)
  }
  const [os, cpu] = target.split('-')
  const name = `hcmcl-cli-${os === 'win32' ? 'windows' : os}-${cpu}`
  const out = join(dist, name)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(join(out, 'bin'), { recursive: true })
  const exeName = os === 'win32' ? 'hcmcl-cli.exe' : 'hcmcl-cli'
  const dest = join(out, 'bin', exeName)
  cpSync(binSrc, dest)
  if (os !== 'win32') chmodSync(dest, 0o755)
  const manifest = {
    name,
    version,
    description: `${pkg.description}（${target} 平台二进制）`,
    license: pkg.license,
    homepage: pkg.homepage,
    repository: pkg.repository,
    os: [os],
    cpu: [cpu],
    files: ['bin/'],
    preferUnpacked: true
  }
  writeFileSync(join(out, 'package.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  if (existsSync(join(root, 'LICENSE'))) cpSync(join(root, 'LICENSE'), join(out, 'LICENSE'))
  console.log('staged platform package:', out, 'from', binSrc)
}

const args = process.argv.slice(2)
if (args[0] === '--main-only') {
  stageMain()
} else if (args[0] === '--stage') {
  const target = args[1]
  const binary = args[2]
  if (!target || !binary) {
    console.error('用法: node scripts/package-npm.mjs --stage <target> <binary-path>')
    process.exit(1)
  }
  stageTarget(target, binary)
  stageMain()
} else {
  console.log('用法:')
  console.log('  node scripts/package-npm.mjs --stage <target> <binary-path>   # 生成平台包 + 主包')
  console.log('  node scripts/package-npm.mjs --main-only                     # 只生成主包')
  console.log('targets:', TARGETS.join(', '))
}
