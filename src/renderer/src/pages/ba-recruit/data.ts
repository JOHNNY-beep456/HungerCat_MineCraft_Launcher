/**
 * BA 招募彩蛋的本地学生名册与抽取逻辑。
 *
 * 学生与立绘来自《蔚蓝档案》国服官网公开角色资料（来源与校验见
 * `assets/ba/SOURCES.md`）；学生抽取完全在本地完成。每次招募附带的
 * 资源包 / 模组 / 整合包不再写死在本地，而是由 `resources.ts` 通过
 * 主进程的 `mods:search` 从 Modrinth / CurseForge 实时随机抽取。
 *
 * 概率沿用蔚蓝档案的公开档位（彩 3% / 金 18.5% / 蓝 78.5%），十连第 10 抽
 * 若前 9 抽全为蓝色则保底为金色或彩色。
 */
import { PORTRAITS } from './portraits'

export type Rarity = 'blue' | 'gold' | 'rainbow'
export type RewardKind = 'resourcepack' | 'mod' | 'modpack'
export type ResourceSource = 'modrinth' | 'curseforge'
export type SupportedLocale = 'zh-CN' | 'zh-TW' | 'en'
export type Localized = Record<SupportedLocale, string>

/** 从 Modrinth / CurseForge 实时抽到的真实资源快照（写入本地收藏）。 */
export interface RecruitResource {
  /** `source:slug`，用于去重。 */
  key: string
  kind: RewardKind
  source: ResourceSource
  slug: string
  name: string
  description: string
  iconUrl?: string
  pageUrl?: string
}

export interface Student {
  id: string
  rarity: Rarity
  /** 立绘资源 URL（Vite 静态导入后的 hashed 地址）。 */
  portrait: string
  name: Localized
  meta: Localized
  desc: Localized
}

/** 蓝 / 金 / 彩三种等级的基础概率（与 BA 公开概率一致）。 */
export const RARITY_RATES: Record<Rarity, number> = {
  rainbow: 0.03,
  gold: 0.185,
  blue: 0.785
}

/** 三种等级分别附带的真实资源类型。 */
export const REWARD_KIND_BY_RARITY: Record<Rarity, RewardKind> = {
  blue: 'resourcepack',
  gold: 'mod',
  rainbow: 'modpack'
}

export const RARITY_ORDER: Rarity[] = ['rainbow', 'gold', 'blue']

export const STUDENTS: Student[] = [
  /* ---------------- 蓝：随机蓝色学生 + Modrinth / CurseForge 资源包 ---------------- */
  {
    id: 'ayane',
    rarity: 'blue',
    portrait: PORTRAITS['ayane'],
    name: { 'zh-CN': '奥空绫音', 'zh-TW': '奧空綾音', en: 'Ayane Okusora' },
    meta: { 'zh-CN': '阿拜多斯高中 · 对策委员会', 'zh-TW': '阿拜多斯高中 · 對策委員會', en: 'Abydos High · Foreclosure Task Force' },
    desc: {
      'zh-CN': '认真又细心的书记，总能把乱糟糟的委托整理得井井有条。',
      'zh-TW': '認真又細心的書記，總能把亂糟糟的委託整理得井井有條。',
      en: 'A careful and diligent secretary who can tidy up even the messiest requests.'
    }
  },
  {
    id: 'momoi',
    rarity: 'blue',
    portrait: PORTRAITS['momoi'],
    name: { 'zh-CN': '才羽桃', 'zh-TW': '才羽桃', en: 'Momoi Saiba' },
    meta: { 'zh-CN': '千年科学学园 · 游戏开发部', 'zh-TW': '千年科學學園 · 遊戲開發部', en: 'Millennium · Game Development Department' },
    desc: {
      'zh-CN': '游戏开发部的元气担当，和双胞胎姐妹绿一起用代码和画笔制作游戏。',
      'zh-TW': '遊戲開發部的元氣擔當，和雙胞胎姊妹綠一起用程式碼和畫筆製作遊戲。',
      en: 'The energetic heart of the Game Development Department, building games with her twin sister Midori through code and art.'
    }
  },
  {
    id: 'midori',
    rarity: 'blue',
    portrait: PORTRAITS['midori'],
    name: { 'zh-CN': '才羽绿', 'zh-TW': '才羽綠', en: 'Midori Saiba' },
    meta: { 'zh-CN': '千年科学学园 · 游戏开发部', 'zh-TW': '千年科學學園 · 遊戲開發部', en: 'Millennium · Game Development Department' },
    desc: {
      'zh-CN': '游戏开发部里安静可靠的美术担当，喜欢在聊天室里分享画作与游戏心得。',
      'zh-TW': '遊戲開發部裡安靜可靠的美術擔當，喜歡在聊天室裡分享畫作與遊戲心得。',
      en: 'The quiet, dependable artist of the Game Development Department who loves sharing drawings and game tips in chat.'
    }
  },
  {
    id: 'hasumi',
    rarity: 'blue',
    portrait: PORTRAITS['hasumi'],
    name: { 'zh-CN': '羽川莲见', 'zh-TW': '羽川蓮見', en: 'Hasumi Hanekawa' },
    meta: { 'zh-CN': '崔尼蒂综合学园 · 正义实现部', 'zh-TW': '崔尼蒂綜合學園 · 正義實現部', en: 'Trinity General · Justice Task Force' },
    desc: {
      'zh-CN': '正义实现部的精英，外表冷酷却对甜食和可爱的小东西没什么抵抗力。',
      'zh-TW': '正義實現部的菁英，外表冷酷卻對甜食和可愛的小東西沒什麼抵抗力。',
      en: 'An elite of the Justice Task Force whose cool exterior hides a soft spot for sweets and cute things.'
    }
  },
  {
    id: 'karin',
    rarity: 'blue',
    portrait: PORTRAITS['karin'],
    name: { 'zh-CN': '角楯花凛', 'zh-TW': '角楯花凜', en: 'Karin Kakudate' },
    meta: { 'zh-CN': '千年科学学园 · C&C', 'zh-TW': '千年科學學園 · C&C', en: 'Millennium · C&C' },
    desc: {
      'zh-CN': '沉默寡言却十分可靠的女仆，狙击与家务都难不倒她。',
      'zh-TW': '沉默寡言卻十分可靠的女僕，狙擊與家務都難不倒她。',
      en: 'A quiet but dependable maid who is equally skilled with a rifle and a dustpan.'
    }
  },
  {
    id: 'saya',
    rarity: 'blue',
    portrait: PORTRAITS['saya'],
    name: { 'zh-CN': '药子纱绫', 'zh-TW': '藥子紗綾', en: 'Saya Yakushi' },
    meta: { 'zh-CN': '山海经高级中学 · 炼丹研究会', 'zh-TW': '山海經高級中學 · 煉丹研究會', en: 'Shanhaijing Senior High · Elixir Research Society' },
    desc: {
      'zh-CN': '炼丹研究会的成员，总在尝试把奇奇怪怪的药材配成有用的丹药。',
      'zh-TW': '煉丹研究會的成員，總在嘗試把奇奇怪怪的藥材配成有用的丹藥。',
      en: 'A member of the Elixir Research Society who loves brewing strange herbs into surprisingly useful pills.'
    }
  },

  /* ---------------- 金：随机金色学生 + Modrinth / CurseForge 模组 ---------------- */
  {
    id: 'yuuka',
    rarity: 'gold',
    portrait: PORTRAITS['yuuka'],
    name: { 'zh-CN': '早濑优香', 'zh-TW': '早瀨優香', en: 'Yuuka Hayase' },
    meta: { 'zh-CN': '千年科学学园 · 研讨会', 'zh-TW': '千年科學學園 · 研討會', en: 'Millennium · Seminar' },
    desc: {
      'zh-CN': '精打细算的研讨会会计，对预算与效率有着近乎执着的坚持。',
      'zh-TW': '精打細算的研討會會計，對預算與效率有著近乎執著的堅持。',
      en: 'The budget-minded treasurer of Seminar, almost stubbornly devoted to efficiency.'
    }
  },
  {
    id: 'mutsuki',
    rarity: 'gold',
    portrait: PORTRAITS['mutsuki'],
    name: { 'zh-CN': '浅黄睦月', 'zh-TW': '淺黃睦月', en: 'Mutsuki Asagi' },
    meta: { 'zh-CN': '格黑娜学园 · 便利屋68', 'zh-TW': '格黑娜學園 · 便利屋68', en: 'Gehenna Academy · Problem Solver 68' },
    desc: {
      'zh-CN': '笑容灿烂的便利屋成员，越混乱的委托越能激起她的兴趣。',
      'zh-TW': '笑容燦爛的便利屋成員，越混亂的委託越能激起她的興趣。',
      en: 'A brightly smiling fixer whose interest grows with every chaotic request.'
    }
  },
  {
    id: 'chise',
    rarity: 'gold',
    portrait: PORTRAITS['chise'],
    name: { 'zh-CN': '和乐千世', 'zh-TW': '和樂千世', en: 'Chise Waraku' },
    meta: { 'zh-CN': '百鬼夜行联合学园 · 阴阳部', 'zh-TW': '百鬼夜行聯合學園 · 陰陽部', en: 'Hyakkiyako Alliance · Yin-Yang Club' },
    desc: {
      'zh-CN': '阴阳部的少女，说话慢悠悠的，却总能一针见血地看透事情的本质。',
      'zh-TW': '陰陽部的少女，說話慢悠悠的，卻總能一針見血地看透事情的本質。',
      en: 'A laid-back girl from the Yin-Yang Club who speaks slowly but always sees right to the heart of things.'
    }
  },
  {
    id: 'serika',
    rarity: 'gold',
    portrait: PORTRAITS['serika'],
    name: { 'zh-CN': '黑见芹香', 'zh-TW': '黑見芹香', en: 'Serika Kuromi' },
    meta: { 'zh-CN': '阿拜多斯高中 · 对策委员会', 'zh-TW': '阿拜多斯高中 · 對策委員會', en: 'Abydos High · Foreclosure Task Force' },
    desc: {
      'zh-CN': '嘴上总在抱怨、其实比谁都在意同伴的对策委员会成员。',
      'zh-TW': '嘴上總在抱怨、其實比誰都在意同伴的對策委員會成員。',
      en: 'A Task Force member who complains constantly yet cares about her friends more than anyone.'
    }
  },
  {
    id: 'nonomi',
    rarity: 'gold',
    portrait: PORTRAITS['nonomi'],
    name: { 'zh-CN': '十六夜野宫', 'zh-TW': '十六夜野宮', en: 'Nonomi Izayoi' },
    meta: { 'zh-CN': '阿拜多斯高中 · 对策委员会', 'zh-TW': '阿拜多斯高中 · 對策委員會', en: 'Abydos High · Foreclosure Task Force' },
    desc: {
      'zh-CN': '温柔又可靠的前辈，总是笑眯眯地用机枪守护着大家。',
      'zh-TW': '溫柔又可靠的前輩，總是笑瞇瞇地用機槍守護著大家。',
      en: 'A gentle and dependable senior who protects everyone with a bright smile and a minigun.'
    }
  },
  {
    id: 'shun',
    rarity: 'gold',
    portrait: PORTRAITS['shun'],
    name: { 'zh-CN': '春原瞬', 'zh-TW': '春原瞬', en: 'Shun Sunohara' },
    meta: { 'zh-CN': '山海经高级中学 · 梅花园', 'zh-TW': '山海經高級中學 · 梅花園', en: 'Shanhaijing Senior High · Plum Blossom Garden' },
    desc: {
      'zh-CN': '梅花园里照顾孩子们的教官，外表年幼却有着成熟稳重的一面。',
      'zh-TW': '梅花園裡照顧孩子們的教官，外表年幼卻有著成熟穩重的一面。',
      en: 'The instructor in charge of Plum Blossom Garden, who looks young but has a mature, steady side.'
    }
  },

  /* ---------------- 彩：随机彩色学生 + Modrinth / CurseForge 整合包 ---------------- */
  {
    id: 'shiroko',
    rarity: 'rainbow',
    portrait: PORTRAITS['shiroko'],
    name: { 'zh-CN': '砂狼白子', 'zh-TW': '砂狼白子', en: 'Shiroko Sunaookami' },
    meta: { 'zh-CN': '阿拜多斯高中 · 对策委员会', 'zh-TW': '阿拜多斯高中 · 對策委員會', en: 'Abydos High · Foreclosure Task Force' },
    desc: {
      'zh-CN': '冷静果断的对策委员会成员，骑着自行车穿梭在阿拜多斯的沙海中。',
      'zh-TW': '冷靜果斷的對策委員會成員，騎著自行車穿梭在阿拜多斯的沙海中。',
      en: 'A calm, decisive member of the Task Force who rides through the Abydos sands on her bike.'
    }
  },
  {
    id: 'hoshino',
    rarity: 'rainbow',
    portrait: PORTRAITS['hoshino'],
    name: { 'zh-CN': '小鸟游星野', 'zh-TW': '小鳥遊星野', en: 'Hoshino Takanashi' },
    meta: { 'zh-CN': '阿拜多斯高中 · 对策委员会', 'zh-TW': '阿拜多斯高中 · 對策委員會', en: 'Abydos High · Foreclosure Task Force' },
    desc: {
      'zh-CN': '看似懒散的前辈，其实是身经百战的阿拜多斯最强战力。',
      'zh-TW': '看似懶散的前輩，其實是身經百戰的阿拜多斯最強戰力。',
      en: 'A seemingly lazy senior who is actually Abydos’s battle-hardened ace.'
    }
  },
  {
    id: 'hina',
    rarity: 'rainbow',
    portrait: PORTRAITS['hina'],
    name: { 'zh-CN': '空崎日奈', 'zh-TW': '空崎日奈', en: 'Hina Sorasaki' },
    meta: { 'zh-CN': '格黑娜学园 · 风纪委员会', 'zh-TW': '格黑娜學園 · 風紀委員會', en: 'Gehenna Academy · Prefect Team' },
    desc: {
      'zh-CN': '格黑娜风纪委员会的委员长，娇小身躯里藏着令人敬畏的压迫感。',
      'zh-TW': '格黑娜風紀委員會的委員長，嬌小身軀裡藏著令人敬畏的壓迫感。',
      en: 'Head of Gehenna’s Prefect Team, with an imposing presence far larger than her stature.'
    }
  },
  {
    id: 'aris',
    rarity: 'rainbow',
    portrait: PORTRAITS['aris'],
    name: { 'zh-CN': '天童爱丽丝', 'zh-TW': '天童愛麗絲', en: 'Aris Tendou' },
    meta: { 'zh-CN': '千年科学学园 · 游戏开发部', 'zh-TW': '千年科學學園 · 遊戲開發部', en: 'Millennium · Game Development Department' },
    desc: {
      'zh-CN': '把现实当成游戏的少女，正在和伙伴们一起开发属于大家的冒险。',
      'zh-TW': '把現實當成遊戲的少女，正在和夥伴們一起開發屬於大家的冒險。',
      en: 'A girl who treats reality like a game, developing a grand adventure with her friends.'
    }
  },
  {
    id: 'hifumi',
    rarity: 'rainbow',
    portrait: PORTRAITS['hifumi'],
    name: { 'zh-CN': '阿慈谷日富美', 'zh-TW': '阿慈谷日富美', en: 'Hifumi Ajitani' },
    meta: { 'zh-CN': '崔尼蒂综合学园 · 补习部', 'zh-TW': '崔尼蒂綜合學園 · 補習部', en: 'Trinity General · Make-Up Work Club' },
    desc: {
      'zh-CN': '平凡又努力的学生，最珍视的宝物是可爱的佩洛洛玩偶。',
      'zh-TW': '平凡又努力的學生，最珍視的寶物是可愛的佩洛洛玩偶。',
      en: 'An ordinary but hardworking student whose greatest treasure is her beloved Peroro plush.'
    }
  },
  {
    id: 'aru',
    rarity: 'rainbow',
    portrait: PORTRAITS['aru'],
    name: { 'zh-CN': '陆八魔爱露', 'zh-TW': '陸八魔愛露', en: 'Aru Rikuhachima' },
    meta: { 'zh-CN': '格黑娜学园 · 便利屋68', 'zh-TW': '格黑娜學園 · 便利屋68', en: 'Gehenna Academy · Problem Solver 68' },
    desc: {
      'zh-CN': '便利屋68的社长，努力摆出冷酷精英的架势，实际上心地善良又容易害羞。',
      'zh-TW': '便利屋68的社長，努力擺出冷酷菁英的架勢，實際上心地善良又容易害羞。',
      en: 'The president of Problem Solver 68, who tries to act like a cool outlaw but is actually kind and easily flustered.'
    }
  }
]

export const STUDENT_BY_ID: Record<string, Student> = Object.fromEntries(
  STUDENTS.map((student) => [student.id, student])
)

export interface DrawResult {
  studentId: string
  rarity: Rarity
}

/** 按当前界面语言挑选本地化文本；未知语言回退英文（zh 系列回退简体中文）。 */
export function pickLocalized(locale: string, value: Localized): string {
  if (locale === 'zh-CN' || locale === 'zh-TW' || locale === 'en') return value[locale]
  if (locale.startsWith('zh')) return value['zh-CN']
  if (locale.startsWith('en')) return value.en
  return value.en || value['zh-CN']
}

/** 单抽等级：彩 3% → 金 18.5% → 蓝 78.5%。 */
export function rollRarity(rng: () => number = Math.random): Rarity {
  const roll = Math.min(0.999999, Math.max(0, rng()))
  if (roll < RARITY_RATES.rainbow) return 'rainbow'
  if (roll < RARITY_RATES.rainbow + RARITY_RATES.gold) return 'gold'
  return 'blue'
}

function pickStudent(rarity: Rarity, rng: () => number): Student {
  const pool = STUDENTS.filter((student) => student.rarity === rarity)
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)))
  return pool[index] ?? STUDENTS[0]
}

/**
 * 抽取 1 名或 10 名学生。
 * 十连时第 10 抽若前 9 抽全是蓝色，则保底为金色或彩色（彩 3% / 金 97%）。
 */
export function drawRecruits(count: 1 | 10, rng: () => number = Math.random): DrawResult[] {
  const results: DrawResult[] = []
  for (let i = 0; i < count; i += 1) {
    let rarity: Rarity
    if (count === 10 && i === 9 && results.every((item) => item.rarity === 'blue')) {
      rarity = rng() < RARITY_RATES.rainbow ? 'rainbow' : 'gold'
    } else {
      rarity = rollRarity(rng)
    }
    const student = pickStudent(rarity, rng)
    results.push({ studentId: student.id, rarity })
  }
  return results
}
