#!/usr/bin/env node
'use strict'

/**
 * hcmcl-cli npm 启动壳：按当前平台加载对应的原生二进制包并透传参数 / 信号 / 退出码。
 * 原生二进制由 GitHub Actions 分平台构建并发布为 hcmcl-cli-<os>-<arch>，主包不包含二进制。
 */
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const platform = process.platform
const arch = process.arch
const supported = {
  win32: ['x64', 'arm64'],
  linux: ['x64', 'arm64'],
  darwin: ['x64', 'arm64']
}

function fail(message) {
  console.error(`[hcmcl-cli] ${message}`)
  process.exit(1)
}

if (!supported[platform] || !supported[platform].includes(arch)) {
  fail(`暂不支持当前平台：${platform}-${arch}（支持：Windows / Linux / macOS 的 x64 / arm64）`)
}

const pkgOs = platform === 'win32' ? 'windows' : platform
const pkgName = `hcmcl-cli-${pkgOs}-${arch}`
let pkgDir
try {
  pkgDir = path.dirname(require.resolve(`${pkgName}/package.json`, { paths: [path.join(__dirname, '..')] }))
} catch (_) {
  fail(
    `未找到平台二进制包 ${pkgName}。请确认安装时没有被 --omit=optional 跳过；` +
      `可尝试重新安装：npm install -g hcmcl-cli@latest`
  )
}

const exe = path.join(pkgDir, 'bin', platform === 'win32' ? 'hcmcl-cli.exe' : 'hcmcl-cli')
if (!fs.existsSync(exe)) {
  fail(`平台包 ${pkgName} 中缺少可执行文件：${exe}`)
}

const child = spawn(exe, process.argv.slice(2), { stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    try {
      child.kill(signal)
    } catch (_) {}
  })
}
child.on('error', (error) => fail(`启动二进制失败：${error.message}`))
child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code === null ? 1 : code)
})
