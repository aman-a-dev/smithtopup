

export const PAYMENTNUMBER = "0968783613"
export const PAYMENTNAME = ["MEKI MOHAMMED NURU", "SMITH ESMAEL YARED"] as const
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
  <li>Telebirr: <a href="https://transactioninfo.ethiotelecom.et/receipt/" target="_blank" rel="noopener noreferrer">transactioninfo.ethiotelecom.et/receipt/&lt;receipt text&gt;</a></li>
  <li>COOPay Ebirr: <a href="https://receipt.ebirr.com/coopay/" target="_blank" rel="noopener noreferrer">receipt.ebirr.com/coopay/&lt;receipt text&gt;</a></li>
  <li>Kaafi Ebirr: <a href="https://receipt.ebirr.com/kaafimf/" target="_blank" rel="noopener noreferrer">receipt.ebirr.com/kaafimf/&lt;receipt url&gt;</a></li>
</ul>
<p>More information: <a href="https://links.et/agents.md" target="_blank" rel="noopener noreferrer">links.et agent guide</a>, <a href="https://links.et/docs/verify" target="_blank" rel="noopener noreferrer">verification docs</a>, and <a href="https://links.et/docs/providers" target="_blank" rel="noopener noreferrer">provider docs</a>.</p>
`;

export const PAYMENT_GUIDE_TEXT = [
  `Pay the amount shown for your order or more. Any extra is treated as a tip.`,
  `Receiver phone: ${PAYMENTNUMBER}`,
  `Receiver name: ${PAYMENTNAME.join(" or ")}`,
  `Methods: Telebirr, COOPay Ebirr, and Kaafi Ebirr.`,
  `After payment, paste the payment message or receipt URL.`,
  `Telebirr: https://transactioninfo.ethiotelecom.et/receipt/<receipt text>`,
  `COOPay Ebirr: https://receipt.ebirr.com/coopay/<receipt text>`,
  `Kaafi Ebirr: https://receipt.ebirr.com/kaafimf/<receipt url>`,
  `Docs: https://links.et/agents.md · https://links.et/docs/verify · https://links.et/docs/providers`,
].join("\n");

export const SUPPORTLINK = "https://t.me/Smithdshop1"
export const CHANNELLINK = "https://t.me/ethiosmith"
export const GROUPLINK = "https://t.me/ETHIOSMITH1"

export const MIN_RECEIPT_DATE_ISO = "2026-12-07T19:29:48+03:00";

export const TELEGRAM_BOT_USERNAME = "@smithgametopup_bot"
export const REFERRAL_REWARD_ETB = 3;
