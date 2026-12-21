/**
 * BA 招募彩蛋学生立绘映射（Vite 静态导入，随懒加载 chunk 输出为独立资源）。
 *
 * 全部立绘来自《蔚蓝档案》国服官网公开角色资料，原始 PNG 经裁剪透明边、
 * 等比缩到高 900px（白子沿用首页已有的 `shiroko.webp`）并转为 WebP；
 * 来源、版权与 SHA-256 校验见 `assets/ba/SOURCES.md`。
 */
import ayane from '../../assets/ba/portraits/ayane.webp'
import momoi from '../../assets/ba/portraits/momoi.webp'
import midori from '../../assets/ba/portraits/midori.webp'
import hasumi from '../../assets/ba/portraits/hasumi.webp'
import karin from '../../assets/ba/portraits/karin.webp'
import saya from '../../assets/ba/portraits/saya.webp'
import yuuka from '../../assets/ba/portraits/yuuka.webp'
import mutsuki from '../../assets/ba/portraits/mutsuki.webp'
import chise from '../../assets/ba/portraits/chise.webp'
import serika from '../../assets/ba/portraits/serika.webp'
import nonomi from '../../assets/ba/portraits/nonomi.webp'
import shun from '../../assets/ba/portraits/shun.webp'
import shiroko from '../../assets/ba/shiroko.webp'
import hoshino from '../../assets/ba/portraits/hoshino.webp'
import hina from '../../assets/ba/portraits/hina.webp'
import aris from '../../assets/ba/portraits/aris.webp'
import hifumi from '../../assets/ba/portraits/hifumi.webp'
import aru from '../../assets/ba/portraits/aru.webp'

export const PORTRAITS: Record<string, string> = {
  ayane,
  momoi,
  midori,
  hasumi,
  karin,
  saya,
  yuuka,
  mutsuki,
  chise,
  serika,
  nonomi,
  shun,
  shiroko,
  hoshino,
  hina,
  aris,
  hifumi,
  aru
}
