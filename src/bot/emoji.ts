/**
 * Telegram Premium custom emoji constants (from the "Taj_Mehyar" pack).
 *
 * Use these inside HTML-mode messages only:
 *   ctx.reply(`${EMOJI.gem} <b>Products</b>`, { parse_mode: "HTML" })
 *
 * IMPORTANT — who sees what:
 *   • The bot must be owned by a Telegram Premium account to SEND these.
 *   • ALL recipients see the animated emoji, Premium or not.
 *   • The fallback Unicode emoji inside each <tg-emoji> tag is shown only
 *     when a non-Premium user forwards the message, and in system-level
 *     previews like push notifications — not for direct delivery.
 *
 * Custom emojis are NOT rendered inside inline keyboard button labels;
 * use plain emojis there instead.
 */

export const EMOJI = {
  // brand
  logo: `<tg-emoji emoji-id="5976622102495631937">🤩</tg-emoji>`,
  // ── Crowns / status ──
  crown: `<tg-emoji emoji-id="5769547529993588669">👑</tg-emoji>`,
  crownAlt: `<tg-emoji emoji-id="5816539591812845173">👑</tg-emoji>`,

  // ── Gems / top-up value ──
  gem: `<tg-emoji emoji-id="5767137507879685567">💎</tg-emoji>`,
  gemAlt: `<tg-emoji emoji-id="5769454896138949400">💎</tg-emoji>`,
  gemAlt2: `<tg-emoji emoji-id="5767209624675553166">💎</tg-emoji>`,
  gemAlt3: `<tg-emoji emoji-id="5881741026476953961">💎</tg-emoji>`,
  gemAlt4: `<tg-emoji emoji-id="5891216553260617496">💎</tg-emoji>`,
  gemAlt5: `<tg-emoji emoji-id="5890886540858494906">💎</tg-emoji>`,

  gemDiamond: `<tg-emoji emoji-id="5987899526973756690">💍</tg-emoji>`,

  // ── Money / wallet ──
  money: `<tg-emoji emoji-id="5990147899403539264">💰</tg-emoji>`,

  // ── Speed / instant ──
  bolt: `<tg-emoji emoji-id="5890847821728322055">⚡️</tg-emoji>`,
  boltAlt: `<tg-emoji emoji-id="5900140601948507995">⚡️</tg-emoji>`,
  boltAlt2: `<tg-emoji emoji-id="5989800724312101453">⚡️</tg-emoji>`,
  boltAlt3: `<tg-emoji emoji-id="5987803826512466184">⚡</tg-emoji>`,

  // ── Trust / security / support ──
  shield: `<tg-emoji emoji-id="6028551194861899805">🛡</tg-emoji>`,
  shieldAlt: `<tg-emoji emoji-id="6028117381690167734">🛡</tg-emoji>`,
  hero: `<tg-emoji emoji-id="5917896855743631129">🦸</tg-emoji>`,

  // ── Confirmations / celebration ──
  check: `<tg-emoji emoji-id="6030437742066798869">✅</tg-emoji>`,
  checkAlt: `<tg-emoji emoji-id="6028565819225542441">✅</tg-emoji>`,
  checkAlt2: `<tg-emoji emoji-id="6030430277413638534">✅</tg-emoji>`,
  party: `<tg-emoji emoji-id="5989848973974704652">🎉</tg-emoji>`,
  fireworks: `<tg-emoji emoji-id="6028575719125159808">🎆</tg-emoji>`,
  champagne: `<tg-emoji emoji-id="6028192874330328851">🍾</tg-emoji>`,

  // ── Highlights / sparkle ──
  sparkles: `<tg-emoji emoji-id="5987715818337603766">✨</tg-emoji>`,
  sparklesAlt: `<tg-emoji emoji-id="5990073381720953601">✨</tg-emoji>`,
  star: `<tg-emoji emoji-id="6028477497518068483">🌟</tg-emoji>`,
  rainbow: `<tg-emoji emoji-id="5897824076977671910">🌈</tg-emoji>`,
  rainbowAlt: `<tg-emoji emoji-id="5989971676895383397">🌈</tg-emoji>`,
  disco: `<tg-emoji emoji-id="6028306016653807599">🪩</tg-emoji>`,

  // ── Notifications ──
  bell: `<tg-emoji emoji-id="5915814406490427591">🔔</tg-emoji>`,
  bellAlt: `<tg-emoji emoji-id="5915548015438860430">🔔</tg-emoji>`,

  // ── Points of interest ──
  pin: `<tg-emoji emoji-id="5967276872134824140">📍</tg-emoji>`,
  eyes: `<tg-emoji emoji-id="5897520981135593826">👁</tg-emoji>`,
  eyesAlt: `<tg-emoji emoji-id="5965209798864539413">👁</tg-emoji>`,
  calendar: `<tg-emoji emoji-id="5990174326337310665">🗓</tg-emoji>`,

  // ── Hearts ──
  heart: `<tg-emoji emoji-id="5967787685480239155">❤️</tg-emoji>`,
  heartAlt: `<tg-emoji emoji-id="5990023912287638128">❤</tg-emoji>`,
  heartAlt2: `<tg-emoji emoji-id="6028205540188885803">❤</tg-emoji>`,
  blueHeart: `<tg-emoji emoji-id="6024013544733806978">💙</tg-emoji>`,
  yellowHeart: `<tg-emoji emoji-id="6028517788606272241">💛</tg-emoji>`,
  pinkHeart: `<tg-emoji emoji-id="6028404508843842802">💝</tg-emoji>`,
  fireHeart: `<tg-emoji emoji-id="5922274655778903357">❤️‍🔥</tg-emoji>`,
  fireHeartAlt: `<tg-emoji emoji-id="6024026743168307715">❤️‍🔥</tg-emoji>`,
  healingHeart: `<tg-emoji emoji-id="5917968238100091256">❤️‍🩹</tg-emoji>`,

  // ── Mood / decorative ──
  moon: `<tg-emoji emoji-id="5897659291967426441">🌕</tg-emoji>`,
  storm: `<tg-emoji emoji-id="5917828256525979606">⛈</tg-emoji>`,
  zzz: `<tg-emoji emoji-id="5990192906365833967">💤</tg-emoji>`,
  bomb: `<tg-emoji emoji-id="5987813726412083870">💣</tg-emoji>`,
  candle: `<tg-emoji emoji-id="6028229488926527911">🕯</tg-emoji>`,
  cupcake: `<tg-emoji emoji-id="5989809726563553689">🧁</tg-emoji>`,
  cake: `<tg-emoji emoji-id="6028102254815351491">🎂</tg-emoji>`,
  flower: `<tg-emoji emoji-id="6028195661764103744">💐</tg-emoji>`,
  shoppingBag: `<tg-emoji emoji-id="6028497653799588476">🛍</tg-emoji>`,
} as const;

export type EmojiKey = keyof typeof EMOJI;