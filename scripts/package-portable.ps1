<#
.SYNOPSIS
    把 Tauri Windows 构建打成「真正绿色」的便携 ZIP。

.DESCRIPTION
    ZIP 内布局（顶层目录 HungerCatMineCraftLauncher-portable-<version>-<arch>/）：
        hcmcl-tauri.exe          主程序
        easytier/*.exe           联机内核（若该架构已构建）
        portable.flag            便携标记：设置/账号与游戏目录都落在解压目录

    便携标记存在时，启动器把数据根放在 exe 旁的 HCMCL/，游戏目录放在 ./.minecraft；
    解压到不可写位置会回退到 %APPDATA% 并按非便携运行，不会启动即崩。

.PARAMETER Arch
    x64 | x86 | arm64，用于校验主程序与联机内核的 PE machine。

.PARAMETER Version
    与 tauri.conf.json 相同的版本号（0.8.3）。

.PARAMETER ExeDir
    包含 hcmcl-tauri.exe 的目录（target/<triple>/release）。

.PARAMETER OutDir
    便携 ZIP 与 .sha256 的输出目录。

.PARAMETER EasytierDir
    联机内核目录，默认仓库内 resources/easytier。
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidateSet('x64', 'x86', 'arm64')][string]$Arch,
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][string]$ExeDir,
    [Parameter(Mandatory = $true)][string]$OutDir,
    [string]$EasytierDir = ''
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$RepoRoot = Split-Path -Parent $PSScriptRoot
if (-not $EasytierDir) { $EasytierDir = Join-Path $RepoRoot 'resources/easytier' }
if (-not (Test-Path $ExeDir)) { throw "找不到构建目录：$ExeDir" }
if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }

$ExpectedMachine = @{ x64 = 0x8664; x86 = 0x14c; arm64 = 0xaa64 }
$Exe = Join-Path $ExeDir 'hcmcl-tauri.exe'
if (-not (Test-Path $Exe)) { throw "找不到主程序：$Exe" }

function Get-PeMachine([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    try {
        if ($stream.Length -lt 0x40) { return $null }
        $reader = New-Object IO.BinaryReader($stream)
        $stream.Position = 0x3C
        $offset = $reader.ReadUInt32()
        if ($offset -lt 0 -or $offset + 6 -gt $stream.Length) { return $null }
        $stream.Position = $offset
        if ($reader.ReadUInt32() -ne 0x00004550) { return $null }
        return $reader.ReadUInt16()
    } finally {
        $stream.Dispose()
    }
}

function Assert-Pe([string]$Path, [string]$Label) {
    $machine = Get-PeMachine $Path
    if ($null -eq $machine) { throw "$Label 不是有效 PE：$Path" }
    if ($machine -ne $ExpectedMachine[$Arch]) {
        throw ("$Label 架构不符：期望 0x{0:x}，实际 0x{1:x}（{2}）" -f $ExpectedMachine[$Arch], $machine, $Path)
    }
}

Assert-Pe $Exe '主程序'

$StageParent = Join-Path $OutDir ('.portable-stage-' + [guid]::NewGuid().ToString('N'))
$StageRoot = Join-Path $StageParent ("HungerCatMineCraftLauncher-portable-$Version-$Arch")
New-Item -ItemType Directory -Path $StageRoot -Force | Out-Null
try {
    Copy-Item -LiteralPath $Exe -Destination (Join-Path $StageRoot 'hcmcl-tauri.exe')
    New-Item -ItemType File -Path (Join-Path $StageRoot 'portable.flag') | Out-Null

    $kernels = @()
    foreach ($name in @('easytier-core.exe', 'easytier-cli.exe')) {
        $source = Join-Path $EasytierDir $name
        if (Test-Path $source) { $kernels += $name }
    }
    if ($kernels.Count -gt 0) {
        $target = Join-Path $StageRoot 'easytier'
        New-Item -ItemType Directory -Path $target -Force | Out-Null
        foreach ($name in $kernels) {
            $source = Join-Path $EasytierDir $name
            Assert-Pe $source ("联机内核 $name")
            Copy-Item -LiteralPath $source -Destination (Join-Path $target $name)
        }
    } elseif ($Arch -eq 'x64') {
        throw "x64 便携包缺少联机内核：$EasytierDir"
    } else {
        Write-Warning "$Arch 便携包不含联机内核（该架构内核未构建），联机板块在便携版上不可用"
    }

    $zip = Join-Path $OutDir ("HungerCatMineCraftLauncher_{0}_{1}_portable.zip" -f $Version, $Arch)
    if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
    Compress-Archive -Path $StageRoot -DestinationPath $zip -CompressionLevel Optimal
    $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    $name = Split-Path -Leaf $zip
    [IO.File]::WriteAllText("$zip.sha256", "$hash  $name`n", (New-Object Text.UTF8Encoding($false)))
    Write-Host "==> 便携包：$zip"
    Write-Host "==> SHA-256：$hash"
} finally {
    if (Test-Path $StageParent) { Remove-Item -LiteralPath $StageParent -Recurse -Force -ErrorAction SilentlyContinue }
}
