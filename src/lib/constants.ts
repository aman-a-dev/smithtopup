

export const PAYMENTNUMBER = "0968783613"
export const PAYMENTNAME = ["MEKI MOHAMMED NURU", "Meki Mohammed Nure", "SMITH ESMAEL YARED"] as const

// export const PAYMENTNUMBER = "0902991919"
// export const PAYMENTNAME = ["AMANUEL ANTENEH GASHU"] as const

export const PAYMENT_GUIDE_HTML = `
<ol>
  <li>Pay the amount shown for your order. The amount received must match or be greater than the order total. You may add a tip.</li>
  <li>Send the payment to <strong>${PAYMENTNUMBER}</strong> and confirm the receiver name is <strong>${PAYMENTNAME.join(" or ")}</strong>.</li>
  <li>Supported methods: Telebirr, COOPay Ebirr, and Kaafi Ebirr.</li>
  <li>After paying, paste the payment message or the receipt URL in the receipt field.</li>
</ol>
<p><strong>Receipt link formats</strong></p>
<ul>
  <li>Telebirr: <i>https://transactioninfo.ethiotelecom.et/receipt/&lt;receipt-text&gt;</i></li>
  <li>COOPay Ebirr: <i>https://receipt.ebirr.com/coopay/&lt;receipt-text&gt;</i></li>
  <li>Kaafi Ebirr: <i>https://receipt.ebirr.com/kaafimf/&lt;receipt-text&gt;</i></li>
</ul>

`;

export const PAYMENT_GUIDE_TEXT = [
  `Pay the amount shown for your order or more. Any extra is treated as a tip.`,
  `Receiver phone: ${PAYMENTNUMBER}`,
  `Receiver name: ${PAYMENTNAME.join(" or ")}`,
  `Methods: Telebirr, COOPay Ebirr, and Kaafi Ebirr.`,
  `After payment, paste the payment message or receipt URL.`,
  `Telebirr: https://transactioninfo.ethiotelecom.et/receipt/<receipt-text>`,
  `COOPay Ebirr: https://receipt.ebirr.com/coopay/<receipt-text>`,
  `Kaafi Ebirr: https://receipt.ebirr.com/kaafimf/<receipt-text>`,
].join("\n");

export const CHECKOUT_TERMS = [
  "Legal Warning / የህግ ማሳሰቢያ",
  "By paying, you confirm you are 18+ and agree to our Terms.",
  "ክፍያ ሲፈጽሙ ዕድሜዎ 18+ መሆኑን እና በደንቡ መስማማትዎን ያረጋግጣሉ።",
  "After payment, send the complete SMS message you receive from Telebirr (127) here to receive your order promptly.",
  "This order will expire in 15 minutes.",
  "We do not issue refunds for money sent by mistake or knowingly. Please check carefully before paying.",
  "After paying, send the receipt promptly. Receipts submitted more than 30 minutes after payment are not accepted.",
  "Pay the exact amount to the account shown above.",
  "Fake receipts are not accepted.",
  "I confirm I am 18+ and agree to these Terms / ዕድሜዬ 18+ ነው እና በደንቡ እስማማለሁ",
] as const;

export const CHECKOUT_TERMS_BOT = [
  `<tg-emoji emoji-id='5424609712790315536'>🚨</tg-emoji> <b>Legal Warning / የህግ ማሳሰቢያ</b><tg-emoji emoji-id='6255910249362885846'>⚠️</tg-emoji><tg-emoji emoji-id='5859735413643547876'>❗</tg-emoji>:\nBy paying, you confirm you are 18+ and agree to our Terms.`,
  `<tg-emoji emoji-id='6203869195789145102'>📊</tg-emoji>ክፍያ ሲፈጽሙ ዕድሜዎ 18+ <tg-emoji emoji-id='5231329046234676176'>🔞</tg-emoji>  መሆኑን እና በደንቡ መስማማትዎን ያረጋግጣሉ።`,
  `<tg-emoji emoji-id='6255910249362885846'>⚠️</tg-emoji>ክፍያውን እንደፈጸሙ ከ Telebirr (127) የሚደርስዎትን የ SMS መልእክት ኮፒ(copy) ያደረጉትን ሙሉ መልእክት እዚህ በመላክ ትዕዛዝዎን ወዲያውኑ ይቀበሉ<tg-emoji emoji-id='5456432998092133477'>✅</tg-emoji>\n(This order will expire in 15 minutes) <tg-emoji emoji-id='5884047767512290267'>❗</tg-emoji>`,
  `<tg-emoji emoji-id='6255910249362885846'>⚠️</tg-emoji>በስጠትም ሆነ ባላማወቅ ብር ልካቹ refund( ተመላሽ ) አናደርግም<tg-emoji emoji-id='5883964934773019933'>❌</tg-emoji> አሰተውላቹ ላኩ<tg-emoji emoji-id='5456432998092133477'>✅</tg-emoji>`,
  `<tg-emoji emoji-id='6255910249362885846'>⚠️</tg-emoji>ብር ከላካቹ በዋላ ቶሎ ደረሰኙን መላክ አለባችሁ 30 ደቂቃ ካለፈው ምትልኩት (ደረሰኝ) ተቀባይነት የለውም<tg-emoji emoji-id='6204061855137142042'>🛑</tg-emoji>`,
  `<tg-emoji emoji-id='6255910249362885846'>⚠️</tg-emoji>ከላይ ወደ ተቀመጠው አካውንት ትክክለኛውን ሂሳብ ያስገቡ።<tg-emoji emoji-id='5456432998092133477'>✅</tg-emoji>`,
  `<tg-emoji emoji-id='6255910249362885846'>⚠️</tg-emoji>Fake ደረሰኝ የምትልኩ ምንም ተቀባይነት አይኖረውም።<tg-emoji emoji-id='5456271146544548564'>❌</tg-emoji>`,
  `<b><tg-emoji emoji-id='5228866754368784302'>🔥</tg-emoji>I confirm I am 18+ and agree to these Terms / ዕድሜዬ 18+ ነው እና በደንቡ እስማማለሁ</b>`,
] as const;

export const SUPPORTLINK = "https://t.me/Smithdshop1"
export const CHANNELLINK = "https://t.me/ethiosmith"
export const GROUPLINK = "https://t.me/ETHIOSMITH1"

export const MIN_RECEIPT_DATE_ISO = "2026-12-07T19:29:48+03:00";

export const TELEGRAM_BOT_USERNAME = "@smithtopupgame"
export const REFERRAL_REWARD_ETB = 3;


export const ACTUAL_USD_RATE_ETB = 196
export const SHOP2TOPUP_USD_RATE_ETB = 200
