# first scan understand and study the entire project logic and structure including all 3rd party api and teck stack for this project and there implementation and most importantly read and understood the db schema prisma/schema.prisma
## read .agents/* and AGENTS.md to understand the project teck stack api and get its official docs links
## Important note ⚠️ the current application logic is working well do not crash it !!!

### Implement this / do this

# task 1
Review those 2 db schemas the 1st is old and the 2nd is my current schema 

# My old schema (no manual product)

```prisma
// ---------------------------------------------------------
// GENERATOR + DATASOURCE
// ---------------------------------------------------------

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}


// ─────────────────────────────────────────────
// User
// ─────────────────────────────────────────────
model User {
  id         String @id @default(cuid())

  avatar     String? 
  telegramId String @unique
  username   String?
  name       String?
  phone      String?

  role       UserRole @default(USER)

  // ── Referral program (uses telegramId as the invite code) ──
  referredById String?
  referredBy   User?   @relation("Referrals", fields: [referredById], references: [id], onDelete: SetNull)
  referrals    User[]  @relation("Referrals")

  balance      Decimal @db.Decimal(12, 2) @default(0) // referral reward 3 etb per referral  used only when referral user buy a product 

  orders     Order[]
  favourites Favourite[]

  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@map("users")
}

/// Role of a User (defaults to USER).
enum UserRole {
  USER
  ADMIN
}

// ─────────────────────────────────────────────
// BigCategory  = LEVEL 1 of the shop2topup catalog tree
// e.g. "Mobile Games", "PC Games", "Gift Cards"
// source: GET /catalog/big-categories?for_ui=true
// ─────────────────────────────────────────────
model BigCategory {
  id          String @id @default(cuid())

  /// Numeric id from shop2topup (big_categories[].id, e.g. 1, 2)
  /// null = locally managed category, never synced from the provider
  providerId  Int?   @unique

  name        String
  description String?
  imageUrl    String? // image URL returned when for_ui=true
  icon        String? // emoji/icon shown in the bot menu
  emojiId     String? // bot only thus is the Telegram Premium emoji id to displayit on the bot

  isActive    Boolean @default(true)
  sortOrder   Int     @default(0)

  categories  Category[]

  lastSyncedAt DateTime?

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([isActive, sortOrder])
  @@map("big_categories")
}

// ─────────────────────────────────────────────
// Category  = LEVEL 2 of the catalog tree = one game or service
// e.g. "Free Fire", "Mobile Legends", "PUBG", "Blood Strike"
// source: GET /catalog/categories?bigCategoryId=1&for_ui=true
// ─────────────────────────────────────────────
model Category {
  id            String @id @default(cuid())

  /// Numeric id from shop2topup (categories[].id, e.g. 12).
  /// Used for GET /catalog/subcategories?categoryId=... and
  /// GET /catalog/category/:categoryId/requirements
  providerId    Int?  @unique

  /// Level 1 parent
  bigCategoryId String
  bigCategory   BigCategory @relation(fields: [bigCategoryId], references: [id], onDelete: Restrict)

  name          String
  description   String?
  imageUrl      String?
  icon          String? // emoji/icon shown in the bot menu
  emojiId       String? // bot only thus is the Telegram Premium emoji id to displayit on the bot
  
  isActive      Boolean @default(true)
  sortOrder     Int     @default(0)

  /// Dynamic player fields for this game (player_id, server, zone_id...)
  /// Cached from GET /catalog/category/:categoryId/requirements so the bot
  /// can render its form without burning an API call per user.
  requirementFields RequirementField[]

  products      Product[]

  lastSyncedAt  DateTime?

  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([bigCategoryId, isActive, sortOrder])
  @@map("categories")
}

// ─────────────────────────────────────────────
// Product  = LEVEL 3 of the catalog tree = a shop2topup SUBCATEGORY (item)
// This is the purchasable thing: "FF 100 Diamonds", item_id 999.
// Everywhere the API says sub_category_id, it means product.providerItemId.
// source: GET /catalog/subcategories?categoryId=12
// ─────────────────────────────────────────────
model Product {
  id         String @id @default(cuid())

  categoryId String
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Restrict)

  /// Numeric id from shop2topup (subcategories[].item_id, e.g. 999).
  /// Send it as `sub_category_id` in POST /player/validate and POST /orders/create.
  /// null = locally managed product (e.g. a voucher you stock yourself)
  providerItemId Int? @unique

  name         String // "FF 100 Diamonds"
  description  String?

  /// topup = direct top-up to a player account, voucher = delivers a code
  productType  ProductType @default(TOPUP)

  // ── Provider pricing (what YOU are charged, always USD decimal strings) ──
  /// unit_price from GET /catalog/subcategory/:itemId/price ("0.950000")
  providerPriceUsd       Decimal?  @db.Decimal(10, 6)
  /// original_price (pre-discount), for showing strike-through / margin audit
  /// null while the reseller account is not reloaded (prices_locked / RELOAD_REQUIRED)
  priceUpdatedAt         DateTime?

  // ── Your retail pricing (what the CUSTOMER pays, ETB) ──
  sellPriceEtb           Decimal   @db.Decimal(12, 2)

  isActive    Boolean @default(true)
  inStock     Boolean @default(true) // flip false on OUT_OF_STOCK / PRODUCT_UNAVAILABLE
  sortOrder   Int     @default(0)

  providerResponse Json? // raw subcategory JSON from the last sync

  orderItems     OrderItem[]
  favourites     Favourite[]
  priceHistory   ProductPriceHistory[]

  lastSyncedAt   DateTime?

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([categoryId, isActive, sortOrder])
  @@map("products")
}

/// What the buyer receives.
/// Mirrors `product_type` from GET /catalog/subcategories ('topup' | 'voucher').
/// topup   -> delivered directly to a player account (needs requirements)
/// voucher -> delivers a code (vouchers[] with code, serial_number, expiry_date)
enum ProductType {
  TOPUP
  VOUCHER
}

// ─────────────────────────────────────────────
// RequirementField  = one dynamic player field per CATEGORY (not per product)
// Cached from GET /catalog/category/:categoryId/requirements
// The bot renders one input per field; values are sent back inside
// `requirements` on POST /player/validate and POST /orders/create
// ─────────────────────────────────────────────
model RequirementField {
  id         String @id @default(cuid())

  categoryId String
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)

  /// e.g. "player_id", "server", "zone_id" — key used in the requirements object
  fieldName  String
  dataType   RequirementDataType @default(TEXT)

  /// API `placeholder` — use as the bot's input label/hint
  placeholder String?
  /// API `select_options` for single_select / multi_select, e.g. ["Asia","Europe","America"]
  selectOptions Json?
  
  sortOrder  Int @default(0)

  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@unique([categoryId, fieldName])
  @@map("requirement_fields")
}

/// `data_type` of a dynamic player field returned by
/// GET /catalog/category/:categoryId/requirements
enum RequirementDataType {
  TEXT
  NUMBER
  SINGLE_SELECT
  MULTI_SELECT
}

// ─────────────────────────────────────────────
// Order
// ─────────────────────────────────────────────
model Order {
  id        String @id @default(cuid())
  reference String @unique @default(cuid()) // shown to the customer

  userId    String
  user      User   @relation(fields: [userId], references: [id])

  status    OrderStatus @default(AWAITING_PAYMENT)

  totalAmountEtb Decimal @db.Decimal(12, 2)

  items   OrderItem[]
  payment Payment?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([userId, createdAt])
  @@index([status, createdAt])
  @@map("orders")
}

/// Your shop's LOCAL order lifecycle (payment + fulfilment combined).
enum OrderStatus {
  AWAITING_PAYMENT
  PAID
  PROCESSING // provider order created at shop2topup, waiting for delivery
  MANUAL_REVIEW
  COMPLETED
  FAILED
  CANCELLED
  REFUNDED // provider refunded every unit -> wallet credited
  PARTIALLY_REFUNDED // provider status 'partial' (some units delivered, rest refunded)
}

// ─────────────────────────────────────────────
// OrderItem  = ONE shop2topup provider order
// (POST /orders/create takes a single sub_category_id, so each item
// that gets fulfilled becomes its own provider order)
// ─────────────────────────────────────────────
model OrderItem {
  id      String @id @default(cuid())

  orderId String
  order   Order  @relation(fields: [orderId], references: [id], onDelete: Cascade)

  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Restrict)

  // ── Immutable snapshot (survives product renames / catalog refreshes) ──
  productName     String // subcategory_name
  categoryName    String // e.g. "Free Fire"
  bigCategoryName String // e.g. "Mobile Games"

  // ── Player info ──
  /// Quick-access copies of the most common requirement values
  playerId  String?
  serverId  String?
  /// Exactly what was sent as `requirements` to /orders/create
  /// (covers any dynamic fields: zone_id, extra selects, ...)
  requirements Json?
  /// Resolved by POST /player/validate / the provider order response
  playerName   String?
  playerRegion String?

  // ── Your money (ETB) ──
  quantity     Int     @default(1)
  unitPriceEtb Decimal @db.Decimal(12, 2) // retail unit price sold

  // ── Provider money & identity (USD) ──
  /// UUID YOU generate and persist BEFORE calling POST /orders/create.
  /// It is the idempotency key — on DUPLICATE_ORDER, GET /orders/:orderId instead of retrying blind.
  providerOrderId       String?  @unique
  providerStatus        ProviderOrderStatus? // pending | completed | refunded | partial
  /// expected_unit_price you sent (price protection against PRICE_INCREASED)
  expectedUnitPriceUsd  Decimal? @db.Decimal(10, 6)
  /// unit_price actually charged per unit
  providerUnitPriceUsd  Decimal? @db.Decimal(10, 6)
  /// charged_amount for the whole item (unit_price * quantity)
  providerChargedUsd    Decimal? @db.Decimal(12, 6)

  lastPolledAt    DateTime?

  providerResponse Json? // raw provider order JSON (create response + latest status read)

  subTransactions ProviderSubTransaction[] // sub_transactions[] (per unit)
  vouchers        VoucherCode[]            // delivered codes for productType = VOUCHER

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([orderId])
  @@index([providerStatus]) // the reconciler picks up PENDING items
  @@map("order_items")
}

/// Status of one provider order, as returned by
/// GET /orders/:orderId (values: pending | completed | refunded | partial)
enum ProviderOrderStatus {
  PENDING
  COMPLETED
  REFUNDED
  PARTIAL
}

// ─────────────────────────────────────────────
// ProviderSubTransaction  = one unit of a provider order
// Mirrors sub_transactions[] on GET /orders/:orderId and
// sub_transaction_summary on webhooks. Unit index is 1..quantity.
// Needed to handle 'partial' orders correctly (deliver what arrived,
// refund the rest) and per-unit refunds.
// ─────────────────────────────────────────────
model ProviderSubTransaction {
  id          String @id @default(cuid())

  orderItemId String
  orderItem   OrderItem @relation(fields: [orderItemId], references: [id], onDelete: Cascade)

  /// sub_transactions[].id — unit index within the order (1..n), NOT a db id
  unitIndex   Int
  status      SubTransactionStatus @default(PENDING)

  amountUsd   Decimal  @db.Decimal(10, 6)
  playerId    String?
  playerName  String?
  completedAt DateTime?

  providerRaw Json?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([orderItemId, unitIndex])
  @@map("provider_sub_transactions")
}

/// Per-unit status, from sub_transactions[].status and
/// webhook sub_transaction_summary (pending/processing/retrying/completed/failed/refunded)
enum SubTransactionStatus {
  PENDING
  PROCESSING
  RETRYING
  COMPLETED
  FAILED
  REFUNDED
}

// ─────────────────────────────────────────────
// VoucherCode  = a delivered code for productType = VOUCHER
// From order.vouchers[]: { code, serial_number, expiry_date }
// The bot sends these to the buyer's Telegram chat.
// ─────────────────────────────────────────────
model VoucherCode {
  id          String @id @default(cuid())

  orderItemId String
  orderItem   OrderItem @relation(fields: [orderItemId], references: [id], onDelete: Cascade)

  code         String
  serialNumber String?
  expiryDate   DateTime?

  deliveredAt  DateTime? // when the bot actually sent it to the user

  createdAt DateTime @default(now())

  @@unique([orderItemId, code])
  @@map("voucher_codes")
}

// ─────────────────────────────────────────────
// WebhookEvent  = every shop2topup callback, stored raw
// Delivery is attempted ONCE with a 10s timeout and NO retry, so persist
// the payload first, answer 200 fast, settle on your own queue.
// Events: order.completed | order.refunded | webhook.test
// Headers: X-Shop2Topup-Signature (sha256=<hex> HMAC over RAW body),
//          X-Shop2Topup-Event
// ─────────────────────────────────────────────
model WebhookEvent {
  id        String @id @default(cuid())

  /// X-Shop2Topup-Event header, e.g. "order.completed"
  eventType       String
  /// data.order_id — link to OrderItem.providerOrderId
  providerOrderId String?

  /// Did HMAC-SHA256(raw body) match X-Shop2Topup-Signature?
  signatureValid  Boolean
  /// sha256 of raw body — unique key so a duplicated delivery is a no-op
  dedupeKey       String? @unique

  payload    Json
  processed  Boolean   @default(false)
  processedAt DateTime?
  receivedAt  DateTime  @default(now())

  @@index([eventType])
  @@index([processed, receivedAt])
  @@map("webhook_events")
}

// ─────────────────────────────────────────────
// ProductPriceHistory  = provider price snapshots taken during sync
// Provider prices change (discount_applied); keeping history lets you
// sell at a stable ETB price and still report true margin afterwards.
// ─────────────────────────────────────────────
model ProductPriceHistory {
  id        String @id @default(cuid())

  productId String
  product   Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  unitPriceUsd      Decimal @db.Decimal(10, 6)
  originalPriceUsd  Decimal? @db.Decimal(10, 6)
  discountApplied   Boolean @default(false)
  sellPriceEtb      Decimal? @db.Decimal(12, 2) // your retail price at that moment

  capturedAt DateTime @default(now())

  @@index([productId, capturedAt])
  @@map("product_price_histories")
}

// ─────────────────────────────────────────────
// Payment  (your local ETB payment flow — unchanged)
// ─────────────────────────────────────────────
model Payment {
  id      String @id @default(cuid())

  orderId String @unique
  order   Order  @relation(fields: [orderId], references: [id], onDelete: Cascade)

  amountEtb Decimal @db.Decimal(12, 2)

  // Extracted receipt reference
  receiptReference     String  @unique
  verificationAttempts Int     @default(0)

  // Verification result
  status        PaymentStatus @default(PENDING)
  verifiedAt    DateTime?
  providerRaw   Json?
  failureReason String?

  paymentProvider PaymentProvider @default(TELEBIRR)
  
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status, createdAt])
  @@map("payments")
}


enum PaymentProvider {
  TELEBIRR 
  EBIRR
  KAAFIBIRR
}
/// Local status of a customer's ETB payment verification.
enum PaymentStatus {
  PENDING
  VERIFYING
  VERIFIED
  MANUAL_REVIEW
  FAILED
}

// ─────────────────────────────────────────────
// Favourites
// ─────────────────────────────────────────────
model Favourite {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([userId, productId])
  @@index([userId])
  @@map("favourites")
}


// ─────────────────────────────────────────────
// BotSession  = FSM state for the Telegram bot (persistent)
// Kept separate from Order/Payment — clearing this MUST NOT delete orders.
// ─────────────────────────────────────────────
model BotSession {
  id        String   @id @default(cuid())
  chatId    String   @unique   // ctx.chat.id as string
  userId    String?             // resolved User.id, for convenience
  data      Json     @default("{}")
  updatedAt DateTime @updatedAt
  createdAt DateTime @default(now())

  @@index([userId])
  @@map("bot_sessions")
}
```


# My new schema (Manual product and order logic)

```prisma
// ---------------------------------------------------------
// GENERATOR + DATASOURCE
// ---------------------------------------------------------

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}


// ─────────────────────────────────────────────
// User
// ─────────────────────────────────────────────
model User {
  id         String @id @default(cuid())

  avatar     String? 
  telegramId String @unique
  username   String?
  name       String?
  phone      String?

  role       UserRole @default(USER)

  // ── Referral program (uses telegramId as the invite code) ──
  referredById String?
  referredBy   User?   @relation("Referrals", fields: [referredById], references: [id], onDelete: SetNull)
  referrals    User[]  @relation("Referrals")

  balance      Decimal @db.Decimal(12, 2) @default(0) // referral reward 3 etb per referral  used only when referral user buy a product 

  orders     Order[]
  favourites Favourite[]
  manualOrders ManualOrder[]

  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@map("users")
}

/// Role of a User (defaults to USER).
enum UserRole {
  USER
  ADMIN
}

// ─────────────────────────────────────────────
// BigCategory  = LEVEL 1 of the shop2topup catalog tree
// e.g. "Mobile Games", "PC Games", "Gift Cards"
// source: GET /catalog/big-categories?for_ui=true
// ─────────────────────────────────────────────
model BigCategory {
  id          String @id @default(cuid())

  /// Numeric id from shop2topup (big_categories[].id, e.g. 1, 2)
  /// null = locally managed category, never synced from the provider
  providerId  Int?   @unique

  name        String
  description String?
  imageUrl    String? // image URL returned when for_ui=true
  icon        String? // emoji/icon shown in the bot menu
  emojiId     String? // bot only thus is the Telegram Premium emoji id to displayit on the bot

  isActive    Boolean @default(true)
  sortOrder   Int     @default(0)

  categories  Category[]

  lastSyncedAt DateTime?

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([isActive, sortOrder])
  @@map("big_categories")
}

// ─────────────────────────────────────────────
// Category  = LEVEL 2 of the catalog tree = one game or service
// e.g. "Free Fire", "Mobile Legends", "PUBG", "Blood Strike"
// source: GET /catalog/categories?bigCategoryId=1&for_ui=true
// ─────────────────────────────────────────────
model Category {
  id            String @id @default(cuid())

  /// Numeric id from shop2topup (categories[].id, e.g. 12).
  /// Used for GET /catalog/subcategories?categoryId=... and
  /// GET /catalog/category/:categoryId/requirements
  providerId    Int?  @unique

  /// Level 1 parent
  bigCategoryId String
  bigCategory   BigCategory @relation(fields: [bigCategoryId], references: [id], onDelete: Restrict)

  name          String
  description   String?
  imageUrl      String?
  icon          String? // emoji/icon shown in the bot menu
  emojiId       String? // bot only thus is the Telegram Premium emoji id to displayit on the bot
  
  isActive      Boolean @default(true)
  sortOrder     Int     @default(0)

  /// Dynamic player fields for this game (player_id, server, zone_id...)
  /// Cached from GET /catalog/category/:categoryId/requirements so the bot
  /// can render its form without burning an API call per user.
  requirementFields RequirementField[]

  products      Product[]

  lastSyncedAt  DateTime?

  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([bigCategoryId, isActive, sortOrder])
  @@map("categories")
}

// ─────────────────────────────────────────────
// Product  = LEVEL 3 of the catalog tree = a shop2topup SUBCATEGORY (item)
// This is the purchasable thing: "FF 100 Diamonds", item_id 999.
// Everywhere the API says sub_category_id, it means product.providerItemId.
// source: GET /catalog/subcategories?categoryId=12
// ─────────────────────────────────────────────
model Product {
  id         String @id @default(cuid())

  categoryId String
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Restrict)

  /// Numeric id from shop2topup (subcategories[].item_id, e.g. 999).
  /// Send it as `sub_category_id` in POST /player/validate and POST /orders/create.
  /// null = locally managed product (e.g. a voucher you stock yourself)
  providerItemId Int? @unique

  name         String // "FF 100 Diamonds"
  description  String?

  /// topup = direct top-up to a player account, voucher = delivers a code
  productType  ProductType @default(TOPUP)

  // ── Provider pricing (what YOU are charged, always USD decimal strings) ──
  /// unit_price from GET /catalog/subcategory/:itemId/price ("0.950000")
  providerPriceUsd       Decimal?  @db.Decimal(10, 6)
  /// original_price (pre-discount), for showing strike-through / margin audit
  /// null while the reseller account is not reloaded (prices_locked / RELOAD_REQUIRED)
  priceUpdatedAt         DateTime?

  // ── Your retail pricing (what the CUSTOMER pays, ETB) ──
  sellPriceEtb           Decimal   @db.Decimal(12, 2)

  isActive    Boolean @default(true)
  inStock     Boolean @default(true) // flip false on OUT_OF_STOCK / PRODUCT_UNAVAILABLE
  sortOrder   Int     @default(0)

  providerResponse Json? // raw subcategory JSON from the last sync

  orderItems     OrderItem[]
  favourites     Favourite[]
  priceHistory   ProductPriceHistory[]

  lastSyncedAt   DateTime?

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([categoryId, isActive, sortOrder])
  @@map("products")
}

/// What the buyer receives.
/// Mirrors `product_type` from GET /catalog/subcategories ('topup' | 'voucher').
/// topup   -> delivered directly to a player account (needs requirements)
/// voucher -> delivers a code (vouchers[] with code, serial_number, expiry_date)
enum ProductType {
  TOPUP
  VOUCHER
}

// ─────────────────────────────────────────────
// RequirementField  = one dynamic player field per CATEGORY (not per product)
// Cached from GET /catalog/category/:categoryId/requirements
// The bot renders one input per field; values are sent back inside
// `requirements` on POST /player/validate and POST /orders/create
// ─────────────────────────────────────────────
model RequirementField {
  id         String @id @default(cuid())

  categoryId String
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)

  /// e.g. "player_id", "server", "zone_id" — key used in the requirements object
  fieldName  String
  dataType   RequirementDataType @default(TEXT)

  /// API `placeholder` — use as the bot's input label/hint
  placeholder String?
  /// API `select_options` for single_select / multi_select, e.g. ["Asia","Europe","America"]
  selectOptions Json?
  
  sortOrder  Int @default(0)

  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@unique([categoryId, fieldName])
  @@map("requirement_fields")
}

/// `data_type` of a dynamic player field returned by
/// GET /catalog/category/:categoryId/requirements
enum RequirementDataType {
  TEXT
  NUMBER
  SINGLE_SELECT
  MULTI_SELECT
}

// ─────────────────────────────────────────────
// Order
// ─────────────────────────────────────────────
model Order {
  id        String @id @default(cuid())
  reference String @unique @default(cuid()) // shown to the customer

  userId    String
  user      User   @relation(fields: [userId], references: [id])

  status    OrderStatus @default(AWAITING_PAYMENT)

  totalAmountEtb Decimal @db.Decimal(12, 2)

  items   OrderItem[]
  payment Payment?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([userId, createdAt])
  @@index([status, createdAt])
  @@map("orders")
}

/// Your shop's LOCAL order lifecycle (payment + fulfilment combined).
enum OrderStatus {
  AWAITING_PAYMENT
  PAID
  PROCESSING // provider order created at shop2topup, waiting for delivery
  MANUAL_REVIEW
  COMPLETED
  FAILED
  CANCELLED
  REFUNDED // provider refunded every unit -> wallet credited
  PARTIALLY_REFUNDED // provider status 'partial' (some units delivered, rest refunded)
}

// ─────────────────────────────────────────────
// OrderItem  = ONE shop2topup provider order
// (POST /orders/create takes a single sub_category_id, so each item
// that gets fulfilled becomes its own provider order)
// ─────────────────────────────────────────────
model OrderItem {
  id      String @id @default(cuid())

  orderId String
  order   Order  @relation(fields: [orderId], references: [id], onDelete: Cascade)

  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Restrict)

  // ── Immutable snapshot (survives product renames / catalog refreshes) ──
  productName     String // subcategory_name
  categoryName    String // e.g. "Free Fire"
  bigCategoryName String // e.g. "Mobile Games"

  // ── Player info ──
  /// Quick-access copies of the most common requirement values
  playerId  String?
  serverId  String?
  /// Exactly what was sent as `requirements` to /orders/create
  /// (covers any dynamic fields: zone_id, extra selects, ...)
  requirements Json?
  /// Resolved by POST /player/validate / the provider order response
  playerName   String?
  playerRegion String?

  // ── Your money (ETB) ──
  quantity     Int     @default(1)
  unitPriceEtb Decimal @db.Decimal(12, 2) // retail unit price sold

  // ── Provider money & identity (USD) ──
  /// UUID YOU generate and persist BEFORE calling POST /orders/create.
  /// It is the idempotency key — on DUPLICATE_ORDER, GET /orders/:orderId instead of retrying blind.
  providerOrderId       String?  @unique
  providerStatus        ProviderOrderStatus? // pending | completed | refunded | partial
  /// expected_unit_price you sent (price protection against PRICE_INCREASED)
  expectedUnitPriceUsd  Decimal? @db.Decimal(10, 6)
  /// unit_price actually charged per unit
  providerUnitPriceUsd  Decimal? @db.Decimal(10, 6)
  /// charged_amount for the whole item (unit_price * quantity)
  providerChargedUsd    Decimal? @db.Decimal(12, 6)

  lastPolledAt    DateTime?

  providerResponse Json? // raw provider order JSON (create response + latest status read)

  subTransactions ProviderSubTransaction[] // sub_transactions[] (per unit)
  vouchers        VoucherCode[]            // delivered codes for productType = VOUCHER

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([orderId])
  @@index([providerStatus]) // the reconciler picks up PENDING items
  @@map("order_items")
}

/// Status of one provider order, as returned by
/// GET /orders/:orderId (values: pending | completed | refunded | partial)
enum ProviderOrderStatus {
  PENDING
  COMPLETED
  REFUNDED
  PARTIAL
}

// ─────────────────────────────────────────────
// ProviderSubTransaction  = one unit of a provider order
// Mirrors sub_transactions[] on GET /orders/:orderId and
// sub_transaction_summary on webhooks. Unit index is 1..quantity.
// Needed to handle 'partial' orders correctly (deliver what arrived,
// refund the rest) and per-unit refunds.
// ─────────────────────────────────────────────
model ProviderSubTransaction {
  id          String @id @default(cuid())

  orderItemId String
  orderItem   OrderItem @relation(fields: [orderItemId], references: [id], onDelete: Cascade)

  /// sub_transactions[].id — unit index within the order (1..n), NOT a db id
  unitIndex   Int
  status      SubTransactionStatus @default(PENDING)

  amountUsd   Decimal  @db.Decimal(10, 6)
  playerId    String?
  playerName  String?
  completedAt DateTime?

  providerRaw Json?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([orderItemId, unitIndex])
  @@map("provider_sub_transactions")
}

/// Per-unit status, from sub_transactions[].status and
/// webhook sub_transaction_summary (pending/processing/retrying/completed/failed/refunded)
enum SubTransactionStatus {
  PENDING
  PROCESSING
  RETRYING
  COMPLETED
  FAILED
  REFUNDED
}

// ─────────────────────────────────────────────
// VoucherCode  = a delivered code for productType = VOUCHER
// From order.vouchers[]: { code, serial_number, expiry_date }
// The bot sends these to the buyer's Telegram chat.
// ─────────────────────────────────────────────
model VoucherCode {
  id          String @id @default(cuid())

  orderItemId String
  orderItem   OrderItem @relation(fields: [orderItemId], references: [id], onDelete: Cascade)

  code         String
  serialNumber String?
  expiryDate   DateTime?

  deliveredAt  DateTime? // when the bot actually sent it to the user

  createdAt DateTime @default(now())

  @@unique([orderItemId, code])
  @@map("voucher_codes")
}

// ─────────────────────────────────────────────
// WebhookEvent  = every shop2topup callback, stored raw
// Delivery is attempted ONCE with a 10s timeout and NO retry, so persist
// the payload first, answer 200 fast, settle on your own queue.
// Events: order.completed | order.refunded | webhook.test
// Headers: X-Shop2Topup-Signature (sha256=<hex> HMAC over RAW body),
//          X-Shop2Topup-Event
// ─────────────────────────────────────────────
model WebhookEvent {
  id        String @id @default(cuid())

  /// X-Shop2Topup-Event header, e.g. "order.completed"
  eventType       String
  /// data.order_id — link to OrderItem.providerOrderId
  providerOrderId String?

  /// Did HMAC-SHA256(raw body) match X-Shop2Topup-Signature?
  signatureValid  Boolean
  /// sha256 of raw body — unique key so a duplicated delivery is a no-op
  dedupeKey       String? @unique

  payload    Json
  processed  Boolean   @default(false)
  processedAt DateTime?
  receivedAt  DateTime  @default(now())

  @@index([eventType])
  @@index([processed, receivedAt])
  @@map("webhook_events")
}

// ─────────────────────────────────────────────
// ProductPriceHistory  = provider price snapshots taken during sync
// Provider prices change (discount_applied); keeping history lets you
// sell at a stable ETB price and still report true margin afterwards.
// ─────────────────────────────────────────────
model ProductPriceHistory {
  id        String @id @default(cuid())

  productId String
  product   Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  unitPriceUsd      Decimal @db.Decimal(10, 6)
  originalPriceUsd  Decimal? @db.Decimal(10, 6)
  discountApplied   Boolean @default(false)
  sellPriceEtb      Decimal? @db.Decimal(12, 2) // your retail price at that moment

  capturedAt DateTime @default(now())

  @@index([productId, capturedAt])
  @@map("product_price_histories")
}


// ─────────────────────────────────────────────
// Favourites
// ─────────────────────────────────────────────
model Favourite {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([userId, productId])
  @@index([userId])
  @@map("favourites")
}


// ─────────────────────────────────────────────
// BotSession  = FSM state for the Telegram bot (persistent)
// Kept separate from Order/Payment — clearing this MUST NOT delete orders.
// ─────────────────────────────────────────────
model BotSession {
  id        String   @id @default(cuid())
  chatId    String   @unique   // ctx.chat.id as string
  userId    String?             // resolved User.id, for convenience
  data      Json     @default("{}")
  updatedAt DateTime @updatedAt
  createdAt DateTime @default(now())

  @@index([userId])
  @@map("bot_sessions")
}


// ─────────────────────────────────────────────
// Payment  (your local ETB payment flow — unchanged)
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// Payment  (your local ETB payment flow)
// Can belong to either a regular Order or a ManualOrder — exactly one.
// ─────────────────────────────────────────────
model Payment {
  id      String @id @default(cuid())

  orderId       String? @unique
  order         Order?  @relation(fields: [orderId], references: [id], onDelete: Cascade)

  manualOrderId String? @unique
  manualOrder   ManualOrder? @relation(fields: [manualOrderId], references: [id], onDelete: Cascade)

  amountEtb Decimal @db.Decimal(12, 2)

  // Extracted receipt reference
  receiptReference     String  @unique
  verificationAttempts Int     @default(0)

  // Verification result
  status        PaymentStatus @default(PENDING)
  verifiedAt    DateTime?
  providerRaw   Json?
  failureReason String?

  paymentProvider PaymentProvider @default(TELEBIRR)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status, createdAt])
  @@map("payments")
}


enum PaymentProvider {
  TELEBIRR 
  EBIRR
  KAAFIBIRR
}
/// Local status of a customer's ETB payment verification.
enum PaymentStatus {
  PENDING
  VERIFYING
  VERIFIED
  MANUAL_REVIEW
  FAILED
}


// ─────────────────────────────────────────────
// ManualProduct  = a product fulfilled by hand (not via shop2topup)
// Self-relation lets a ManualProduct act as a category/parent for others
// e.g. "Netflix" (parent, isCategory=true) -> "Netflix 1 Month", "Netflix 3 Months" (children)
// ─────────────────────────────────────────────
model ManualProduct {
  id          String @id @default(cuid())

  name        String
  description String?
  imageUrl    String?
  priceEtb    Decimal @db.Decimal(12, 2)

  isActive    Boolean @default(true)
  sortOrder   Int     @default(0)

  icon          String? // emoji/icon shown in the bot menu
  emojiId       String? // bot only thus is the Telegram Premium emoji id to displayit on the bot
  

  /// Which credential fields the buyer must submit for this product
  requiresEmail    Boolean @default(false)
  requiresUsername Boolean @default(true)
  requiresPassword Boolean @default(true)

  // ── Self-relation: category/parent tree ──
  /// true = this row is a category node (grouping), not a sellable product
  isCategory  Boolean @default(false)

  parentId    String?
  parent      ManualProduct?  @relation("ManualProductCategory", fields: [parentId], references: [id], onDelete: SetNull)
  children    ManualProduct[] @relation("ManualProductCategory")

  orders      ManualOrder[]

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([isActive, sortOrder])
  @@index([parentId, isActive, sortOrder])
  @@map("manual_products")
}

// ─────────────────────────────────────────────
// ManualOrder  = an order for a ManualProduct, fulfilled by an admin
// Stores the buyer's submitted login details for the manual top-up.
// ─────────────────────────────────────────────
model ManualOrder {
  id        String @id @default(cuid())
  reference String @unique @default(cuid()) // shown to the customer

  userId    String
  user      User   @relation(fields: [userId], references: [id])

  manualProductId String
  manualProduct   ManualProduct @relation(fields: [manualProductId], references: [id], onDelete: Restrict)

  // ── Immutable snapshot (survives price/name changes) ──
  productName  String
  unitPriceEtb Decimal @db.Decimal(12, 2)
  quantity     Int     @default(1)
  totalAmountEtb Decimal @db.Decimal(12, 2)

  // ── Buyer-submitted account credentials ──
  email    String?
  username String?
  password String? // do not encrypt 

  status    ManualOrderStatus @default(AWAITING_PAYMENT)
  adminNote String? // internal note for whoever fulfils it
  payment Payment?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([userId, createdAt])
  @@index([status, createdAt])
  @@map("manual_orders")
}

/// Local lifecycle for a manually-fulfilled order.
enum ManualOrderStatus {
  AWAITING_PAYMENT
  PAID
  PROCESSING // admin is working on the manual top-up
  COMPLETED
  FAILED
  REFUNDED
}
```


what you do implementation the 2nd schema logic in src/app/ Web ui and src/bot/ telegram bot 


in the home page put a tap to change (tap) between ordinary (the current bigCategory) in src/app/(app)/page.tsx and the manual product (display those with they category)


in bot in product display put a button to separate then under it display all manual product categories 

#### manual product flow


- user choose a category 
- choose a product then quantity
- enter the appropriate information (email, username, password )
- then continue to checkout
- then pay
- place manual order
- in admin panel implement this in dashboard and create also separate page
- then admin can top up then mark it as completed (the user get message  from the bot each time the status update )


#### important notes
- Do not break the current working application
- the payment flow is as the current app
- improve user experience
- understand the db schema
- implement logic accordingly
- if there us any thing you suggest do it !!!!!!



# task 2

### ui/ux improvement 

web ui only 

- in src/app/(app)/page.tsx src/app/(app)/category/ src/app/(app)/favourites/ src/app/(app)/orders /src/app/(app)/payments/ make heading in the left top extra bold with font Sora
- also in src/app/(admin)/admin/* male heading of page use Sora bold font
- use
```ts
import {
  Sora,
} from "next/font/google";

export const sora = Sora({
  subsets: ["latin"],
  variable: "--font-heading",
});
```

- in src/app/(app)/page.tsx put Sora extra bold heading say 'SmithTopup'
- in src/app/(admin)/admin/users/ page put pagination for user 
⚠️⚠️⚠️ do not break the ui/ux make it responsive if the text is too big adjustment the size 

# task 3

### create pages 

in src/app/(admin)/admin/* create pages for models ProviderSubTransaction VoucherCode WebhookEvent ProductPriceHistory instead of putting then in admin nav bar use src/components/ui/collapsible.tsx to showthen when admin Needed

# task 4

### profit monitor improvement 

- the current src/lib/profit-monitoring.ts not good it is complex make this

how to calculate profit 

total spending is the sum of all completed order provider price in usd plus current wallet balance from shop2topup (convert this usd to etb with rate od 1usd = 196 etb definition rate in src/lib/constants.ts)

here TC is provider price converted in to etb
then here also I'm buying a product 196 birr and sell it with 200 birr each 


calculate the profit based on this the confusion 😕 part is usd and etb conversion handle this and give me clear section in admin dashboard with src/components/ui/chart.tsx and Cards


# task 5

- create a function something similar that notification all admin user when they shop2topup balance is low (less then 5 usd then 3 then 1.5 ) send message with the bot (style  the message  with premium  emojis)

# task 6
### chose a payment method 

- the current payment flow is good enough but il1 additional feature only make user choose a payment method  (⚠️ keep the auto detected )

- #### flow

- user choose a bank (in bot click a button (use premium emoji and name in btns) in web ui chose src/components/ui/radio-group.tsx from radio button here if they chose telebirr but insert kaffi Ebirr receipt use auto detection to identify it and continue)


⚠️⚠️⚠️⚠️ import note the payment flow is working well just do this feature 


