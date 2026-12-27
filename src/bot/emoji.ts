/**
 * Telegram Premium custom emoji constants.
 *
 * Sources (all verified live IDs):
 *   • "Taj_Mehyar" pack — brand/hero/crown/gem/money/status
 *   • "AnimatedAsianEmoji" — faces (unused below, kept for reference)
 *   • telegram-premium-emojis (PyPI) — curated core UI set
 *   • neurotes586/telegram-premium-emoji — curated UI icons
 *
 * RULES
 *   • Use only inside HTML-mode messages: { parse_mode: "HTML" }
 *   • The bot owner must have Premium to SEND these (Bot API 9.4+).
 *   • All recipients SEE them; the fallback Unicode glyph is only shown
 *     on forward-by-non-Premium and in push-notification previews.
 *   • Inline buttons CANNOT render <tg-emoji> in their labels — use
 *     InlineKeyboard.text(...).icon("ID") instead.
 */

export const EMOJI = {
  // ── Brand ──
  logo: `<tg-emoji emoji-id="5976622102495631937">🤩</tg-emoji>`,
  guard: `<tg-emoji emoji-id="5456258317477230911">😎</tg-emoji>`,

  // ── Navigation / core UI (PyPI verified catalog) ──
  home: `<tg-emoji emoji-id="5873147866364514353">🏠</tg-emoji>`,
  back: `<tg-emoji emoji-id="5877536313623711363">⬅️</tg-emoji>`,
  check: `<tg-emoji emoji-id="5920052658743283381">✅</tg-emoji>`,
  cross: `<tg-emoji emoji-id="5258226313285607065">❌</tg-emoji>`,
  warning: `<tg-emoji emoji-id="5258474669769497337">⚠️</tg-emoji>`,
  info: `<tg-emoji emoji-id="5258503720928288433">ℹ️</tg-emoji>`,
  settings: `<tg-emoji emoji-id="5258420634785947640">⚙️</tg-emoji>`,
  star: `<tg-emoji emoji-id="6028477497518068483">⭐️</tg-emoji>`,
  bolt: `<tg-emoji emoji-id="5843553939672274145">⚡️</tg-emoji>`,
  diamond: `<tg-emoji emoji-id="5807465992363710697">💎</tg-emoji>`,
  mene: `<tg-emoji emoji-id="5354889508674360491">😀</tg-emoji>`,
  ohh: `<tg-emoji emoji-id="5391090636961099009">😀</tg-emoji>`,
  here: `<tg-emoji emoji-id="5435893060028345073">😀</tg-emoji>`,
  lets: `<tg-emoji emoji-id="5217449524410199951">😀</tg-emoji>`,

  // ── Taj_Mehyar (brand accents) ──
  crown: `<tg-emoji emoji-id="5816539591812845173">👑</tg-emoji>`,
  gem: `<tg-emoji emoji-id="5767137507879685567">💎</tg-emoji>`,
  money: `<tg-emoji emoji-id="5990147899403539264">💰</tg-emoji>`,
  shield: `<tg-emoji emoji-id="6028551194861899805">🛡</tg-emoji>`,
  hero: `<tg-emoji emoji-id="5917896855743631129">🦸</tg-emoji>`,
  party: `<tg-emoji emoji-id="5989848973974704652">🎉</tg-emoji>`,
  sparkles: `<tg-emoji emoji-id="5987715818337603766">✨</tg-emoji>`,
  rainbow: `<tg-emoji emoji-id="5897824076977671910">🌈</tg-emoji>`,
  disco: `<tg-emoji emoji-id="6028306016653807599">🪩</tg-emoji>`,
  bell: `<tg-emoji emoji-id="5915814406490427591">🔔</tg-emoji>`,
  pin: `<tg-emoji emoji-id="5967276872134824140">📍</tg-emoji>`,
  eyes: `<tg-emoji emoji-id="5897520981135593826">👁</tg-emoji>`,
  calendar: `<tg-emoji emoji-id="5990174326337310665">🗓</tg-emoji>`,
  heart: `<tg-emoji emoji-id="5967787685480239155">❤️</tg-emoji>`,
  fireHeart: `<tg-emoji emoji-id="5922274655778903357">❤️‍🔥</tg-emoji>`,
  moon: `<tg-emoji emoji-id="5897659291967426441">🌕</tg-emoji>`,
  storm: `<tg-emoji emoji-id="5917828256525979606">⛈</tg-emoji>`,
  flower: `<tg-emoji emoji-id="6028195661764103744">💐</tg-emoji>`,
  shoppingBag: `<tg-emoji emoji-id="6028497653799588476">🛍</tg-emoji>`,

  // ── Domain icons (neurotes586 verified) ──
  profile: `<tg-emoji emoji-id="5870994129244131212">👤</tg-emoji>`,
  people: `<tg-emoji emoji-id="5870772616305839506">👥</tg-emoji>`,
  file: `<tg-emoji emoji-id="5870528606328852614">📄</tg-emoji>`,
  chartUp: `<tg-emoji emoji-id="5870930636742595124">📈</tg-emoji>`,
  stats: `<tg-emoji emoji-id="5870921681735781843">📊</tg-emoji>`,
  lockClosed: `<tg-emoji emoji-id="6037249452824072506">🔒</tg-emoji>`,
  megaphone: `<tg-emoji emoji-id="6039422865189638057">📢</tg-emoji>`,
  pencil: `<tg-emoji emoji-id="5870676941614354370">✏️</tg-emoji>`,
  trash: `<tg-emoji emoji-id="5870875489362513438">🗑</tg-emoji>`,
  paperclip: `<tg-emoji emoji-id="6039451237743595514">📎</tg-emoji>`,
  link: `<tg-emoji emoji-id="5769289093221454192">🔗</tg-emoji>`,
  bot: `<tg-emoji emoji-id="6030400221232501136">🤖</tg-emoji>`,
  hiddenEye: `<tg-emoji emoji-id="6037243349675544634">🙈</tg-emoji>`,
  download: `<tg-emoji emoji-id="6039802767931871481">⬇️</tg-emoji>`,
  notification: `<tg-emoji emoji-id="6039486778597970865">🔔</tg-emoji>`,
  gift: `<tg-emoji emoji-id="6032644646587338669">🎁</tg-emoji>`,
  clock: `<tg-emoji emoji-id="5983150113483134607">⏰</tg-emoji>`,
  hooray: `<tg-emoji emoji-id="6041731551845159060">🎉</tg-emoji>`,
  write: `<tg-emoji emoji-id="5870753782874246579">✍️</tg-emoji>`,
  media: `<tg-emoji emoji-id="6035128606563241721">🖼</tg-emoji>`,
  geoPin: `<tg-emoji emoji-id="6042011682497106307">📍</tg-emoji>`,
  wallet: `<tg-emoji emoji-id="5769126056262898415">👛</tg-emoji>`,
  box: `<tg-emoji emoji-id="5884479287171485878">📦</tg-emoji>`,
  calendarAlt: `<tg-emoji emoji-id="5890937706803894250">📅</tg-emoji>`,
  tag: `<tg-emoji emoji-id="5886285355279193209">🏷</tg-emoji>`,
  smile: `<tg-emoji emoji-id="5870764288364252592">😊</tg-emoji>`,
  folder: `<tg-emoji emoji-id="5931718859366075705">📂</tg-emoji>`,
} as const;

export type EmojiKey = keyof typeof EMOJI;

/** Custom-emoji IDs for InlineKeyboard / Keyboard `.icon()` calls. */
export const EMOJI_ID = {
  // Reply + inline main menu
  products: "6028497653799588476", // 🛍 shoppingBag (Taj)
  orders: "5884479287171485878", // 📦 box
  favourites: "5874948844935974490", // ⭐️ star
  payments: "5990147899403539264", // 💰 money (Taj)
  profile: "5870994129244131212", // 👤 profile
  support: "6039422865189638057", // 📢 megaphone
  howToUse: "5258503720928288433", // ℹ️ info
  referrals: "5870772616305839506", // 👥 people
  // Navigation
  back: "5877536313623711363", // ⬅️
  cancel: "5258226313285607065", // ❌
  home: "5873147866364514353", // 🏠
  // Confirm / success
  confirm: "5920052658743283381", // ✅
  // Domain icons (reusable)
  box: "5884479287171485878",
  check: "5920052658743283381",
  star: "5874948844935974490",
} as const;

export const PREMIUM_EMOJI_OPTIONS = [
  { key: "check", label: "Check", value: EMOJI.check },
  { key: "warning", label: "Warning", value: EMOJI.warning },
  { key: "money", label: "Money", value: EMOJI.money },
  { key: "gift", label: "Gift", value: EMOJI.gift },
  { key: "party", label: "Party", value: EMOJI.party },
  { key: "sparkles", label: "Sparkles", value: EMOJI.sparkles },
  { key: "bell", label: "Bell", value: EMOJI.bell },
  { key: "box", label: "Box", value: EMOJI.box },
  { key: "link", label: "Link", value: EMOJI.link },
  { key: "clock", label: "Clock", value: EMOJI.clock },
] as const;
