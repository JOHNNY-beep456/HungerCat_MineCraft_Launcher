# 我的世界（Java 版）主题素材来源

本目录只服务主产品的 `minecraft` 皮肤，不进入其它主题；两个纹理与字体均于 2026-12-20 从公开网络下载并本地打包（运行时不联网）。

## 背景纹理

| 文件 | 尺寸 / 大小 | SHA-256 | 来源 |
| --- | --- | --- | --- |
| `white_wool.png`（白色羊毛，浅色档背景） | 16×16 PNG / 392 B | `66688395b5ddc7f413c2e91ffabd33abfc78e0a870ce0111c45d7d09d9b4e100` | `https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.20.4/assets/minecraft/textures/block/white_wool.png` |
| `deepslate.png`（深板岩，深色档背景） | 16×16 PNG / 185 B | `b4c5e7f5538608a371fd4c1f6b398e4b76f723702d10144432636a85a1a61832` | `https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.20.4/assets/minecraft/textures/block/deepslate.png` |

两张纹理均来自 `InventivetalentDev/minecraft-assets` 仓库镜像的 Minecraft Java 1.20.4 客户端资源。
纹理版权归 Mojang AB / Microsoft 及其关联方所有，**不属于**本项目的 GPL-3.0-or-later 授权范围，仅在
`minecraft` 皮肤中作为背景图案使用；若权利方要求会替换或移除。

## 像素字体

| 文件 | 大小 | SHA-256 | 来源 |
| --- | --- | --- | --- |
| `ark-pixel-12px-proportional-zh_hans.woff2` | 566,760 B | `64f79a2838c276d9eccce7b9d6fe5270ef3c90f5552c3132be7602eb4b8bd910` | Ark Pixel Font `2026.11.10` 发布的 `ark-pixel-font-12px-proportional-otf.woff2-v2026.11.10.zip` 内 `ark-pixel-12px-proportional-zh_hans.otf.woff2`（仅重命名） |
| `OFL.txt` | 4,412 B | `3ab41567e68e3988ba1ef16dd2644eca95ca5648ea12e7d46e6287fc0bbe5aee` | 同上压缩包内 `OFL.txt` |

- 项目主页：`https://github.com/TakWolf/ark-pixel-font`，发布页：`https://github.com/TakWolf/ark-pixel-font/releases/tag/2026.11.10`。
- 字体采用 **SIL Open Font License 1.1**（见同目录 `OFL.txt`），版权归 TakWolf 所有；不属于本项目 GPL 授权范围，
  随安装包分发时保留许可证文件。
- 选用 `zh_hans` 12px 比例字体是因为它同时覆盖拉丁字母与中文点阵字形，避免中英混排时裂成两款字体；
  未覆盖的生僻字仍回退系统 UI 字体栈。
