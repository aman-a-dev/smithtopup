# Database Schema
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

  role UserRole @default(USER)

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
// PlayerValidation  = cache of POST /player/validate results
// The endpoint runs on a DAILY QUOTA (no X-RateLimit headers), so cache
// player_name / region per (item, player) instead of re-validating the
// same player on every order attempt.
// ─────────────────────────────────────────────
// model PlayerValidation {
//   id String @id @default(cuid())

//   providerItemId Int // the sub_category_id that was validated
//   playerId       String

//   success    Boolean
//   playerName String?
//   zoneId     String? // returned by some games
//   region     String? // watch for REGION_MISMATCH before ordering
//   errorCode  String? // PLAYER_NOT_FOUND | PLAYER_CHECK_UNAVAILABLE | ...

//   createdAt DateTime @default(now())

//   @@index([providerItemId, playerId, createdAt])
//   @@map("player_validations")
// }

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

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status, createdAt])
  @@map("payments")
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

# Teck Stack 
```json
{
  "name": "nextjs",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev --webpack -H localhost",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "postinstall": "prisma generate"
  },
  "dependencies": {
    "@base-ui/react": "^1.8.0",
    "@prisma/adapter-pg": "^7.10.0",
    "@prisma/client": "^7.10.0",
    "@tabler/icons-react": "^3.46.0",
    "@vercel/blob": "^2.9.0",
    "better-auth": "^1.7.4",
    "class-variance-authority": "^0.7.1",
    "cn": "^0.2.6",
    "dotenv": "^17.4.2",
    "embla-carousel-react": "^8.6.0",
    "grammy": "^1.46.0",
    "motion": "^13.2.0",
    "next": "16.3.5",
    "pg": "^8.23.0",
    "react": "19.2.8",
    "react-dom": "19.2.8",
    "shadcn": "^4.21.0",
    "tw-animate-css": "^1.4.0",
    "zod": "^4.6.5"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/node": "^20",
    "@types/pg": "^8.23.1",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "babel-plugin-react-compiler": "1.0.0",
    "eslint": "^9",
    "eslint-config-next": "16.3.5",
    "prisma": "^7.10.0",
    "tailwindcss": "^4",
    "tsx": "^4.23.13",
    "typescript": "^5"
  }
}
```
# Styling and design 
- use those css and tailwindcss variables while creating and Styling Reactjs components and layout
```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";

@custom-variant dark (&:is(.dark *));

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-sans);
  --font-mono: var(--font-geist-mono);
  --font-heading: var(--font-sans);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar: var(--sidebar);
  --color-chart-5: var(--chart-5);
  --color-chart-4: var(--chart-4);
  --color-chart-3: var(--chart-3);
  --color-chart-2: var(--chart-2);
  --color-chart-1: var(--chart-1);
  --color-ring: var(--ring);
  --color-input: var(--input);
  --color-border: var(--border);
  --color-destructive: var(--destructive);
  --color-accent-foreground: var(--accent-foreground);
  --color-accent: var(--accent);
  --color-muted-foreground: var(--muted-foreground);
  --color-muted: var(--muted);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-secondary: var(--secondary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary: var(--primary);
  --color-popover-foreground: var(--popover-foreground);
  --color-popover: var(--popover);
  --color-card-foreground: var(--card-foreground);
  --color-card: var(--card);
  --radius-sm: calc(var(--radius) * 0.6);
  --radius-md: calc(var(--radius) * 0.8);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);
  --radius-2xl: calc(var(--radius) * 1.8);
  --radius-3xl: calc(var(--radius) * 2.2);
  --radius-4xl: calc(var(--radius) * 2.6);
}

:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
  --chart-1: oklch(0.87 0 0);
  --chart-2: oklch(0.556 0 0);
  --chart-3: oklch(0.439 0 0);
  --chart-4: oklch(0.371 0 0);
  --chart-5: oklch(0.269 0 0);
  --radius: 0.625rem;
  --sidebar: oklch(0.985 0 0);
  --sidebar-foreground: oklch(0.145 0 0);
  --sidebar-primary: oklch(0.205 0 0);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.97 0 0);
  --sidebar-accent-foreground: oklch(0.205 0 0);
  --sidebar-border: oklch(0.922 0 0);
  --sidebar-ring: oklch(0.708 0 0);
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
  --chart-1: oklch(0.87 0 0);
  --chart-2: oklch(0.556 0 0);
  --chart-3: oklch(0.439 0 0);
  --chart-4: oklch(0.371 0 0);
  --chart-5: oklch(0.269 0 0);
  --sidebar: oklch(0.205 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-primary: oklch(0.488 0.243 264.376);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.556 0 0);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground;
  }
  html {
    @apply font-sans;
  }
}
```
# File/Folder structure 
```txt
smithtopup-main/
├── .gitignore
├── AGENTS.md
├── README.md
├── components.json
├── eslint.config.mjs
├── next.config.ts
├── package-lock.json
├── package.json
├── postcss.config.mjs
├── prisma/
│   ├── migrations/
│   │   ├── 20261127024038_init/
│   │   │   └── migration.sql
│   │   ├── 20261129091230_remove_player_verify_table/
│   │   │   └── migration.sql
│   │   ├── 20261130155738_add_bot_session/
│   │   │   └── migration.sql
│   │   └── migration_lock.toml
│   ├── schema.prisma
│   ├── seed.js
│   └── seed.ts
├── prisma7.config.ts
├── public/
│   ├── big-categories.txt
│   ├── hero.png
│   ├── id.png
│   └── pay.gif
├── src/
│   ├── actions/
│   │   ├── admin.ts
│   │   ├── auth.ts
│   │   ├── bot.ts
│   │   └── user.ts
│   ├── app/
│   │   ├── (admin)/
│   │   │   └── admin/
│   │   │       ├── catalog/page.tsx
│   │   │       ├── layout.tsx
│   │   │       ├── orders/page.tsx
│   │   │       ├── page.tsx
│   │   │       ├── payments/page.tsx
│   │   │       ├── products/page.tsx
│   │   │       └── users/page.tsx
│   │   ├── (app)/
│   │   │   ├── [categoryId]/page.tsx
│   │   │   ├── favourites/page.tsx
│   │   │   ├── layout.tsx
│   │   │   ├── orders/page.tsx
│   │   │   ├── page.tsx
│   │   │   ├── payments/page.tsx
│   │   │   └── profile/page.tsx
│   │   ├── (bot)/
│   │   │   └── bot/route.ts
│   │   ├── favicon.ico
│   │   ├── globals.css
│   │   └── layout.tsx
│   ├── bot/
│   │   ├── assets.ts
│   │   ├── bot.ts
│   │   ├── context.ts
│   │   ├── handlers/
│   │   │   ├── _middleware.ts
│   │   │   ├── buy.ts
│   │   │   ├── commands.ts
│   │   │   ├── fallback.ts
│   │   │   ├── favourites.ts
│   │   │   ├── nav.ts
│   │   │   ├── orders.ts
│   │   │   ├── payments.ts
│   │   │   └── products.ts
│   │   ├── helpers/render.ts
│   │   ├── keyboards.ts
│   │   └── session.ts
│   ├── components/
│   │   ├── admin/
│   │   │   ├── admin-dashboard.tsx
│   │   │   ├── admin-error-state.tsx
│   │   │   ├── admin-nav.tsx
│   │   │   ├── catalog-tree.tsx
│   │   │   ├── order-details-dialog.tsx
│   │   │   ├── payment-details-dialog.tsx
│   │   │   ├── product-details-dialog.tsx
│   │   │   ├── product-edit-dialog.tsx
│   │   │   └── user-details-dialog.tsx
│   │   ├── blocks/
│   │   │   ├── big-category-card.tsx
│   │   │   ├── category-tap.tsx
│   │   │   ├── checkout.tsx
│   │   │   ├── confirm-dialog.tsx
│   │   │   ├── order-card.tsx
│   │   │   ├── payment-card.tsx
│   │   │   ├── product-row.tsx
│   │   │   ├── profile-block.tsx
│   │   │   └── verification-form.tsx
│   │   ├── common/
│   │   │   ├── bottom-nav.tsx
│   │   │   └── telegram-init.tsx
│   │   └── ui/
│   │       ├── avatar.tsx
│   │       ├── button.tsx
│   │       ├── card.tsx
│   │       ├── chart.tsx
│   │       ├── dialog.tsx
│   │       ├── drawer.tsx
│   │       ├── empty.tsx
│   │       ├── input.tsx
│   │       ├── item.tsx
│   │       ├── separator.tsx
│   │       ├── skeleton.tsx
│   │       ├── spinner.tsx
│   │       ├── table.tsx
│   │       ├── tabs.tsx
│   │       ├── toast.tsx
│   │       └── toggle.tsx
│   ├── generated/prisma/
│   │   ├── browser.ts
│   │   ├── client.ts
│   │   ├── commonInputTypes.ts
│   │   ├── enums.ts
│   │   ├── internal/
│   │   │   ├── class.ts
│   │   │   ├── prismaNamespace.ts
│   │   │   └── prismaNamespaceBrowser.ts
│   │   ├── models.ts
│   │   └── models/
│   │       ├── BigCategory.ts
│   │       ├── BotSession.ts
│   │       ├── Category.ts
│   │       ├── Favourite.ts
│   │       ├── Order.ts
│   │       ├── OrderItem.ts
│   │       ├── Payment.ts
│   │       ├── Product.ts
│   │       ├── ProductPriceHistory.ts
│   │       ├── ProviderSubTransaction.ts
│   │       ├── RequirementField.ts
│   │       ├── User.ts
│   │       ├── VoucherCode.ts
│   │       └── WebhookEvent.ts
│   ├── hooks/use-mobile.ts
│   └── lib/
│       ├── auth/
│       │   ├── get-user.ts
│       │   ├── session.ts
│       │   └── telegram.ts
│       ├── constants.ts
│       ├── order-status.ts
│       ├── payment.ts
│       ├── prisma.ts
│       ├── shop2topup.ts
│       ├── utils.ts
│       └── volsever.ts
└── tsconfig.json

```

Before writing any code, read and verify the latest official documentation for the technologies being used.

Use the official documentation as your primary reference. Follow the recommended patterns, APIs, best practices, and avoid deprecated methods. Do not guess implementations.

Documentation:

- Next.js: https://nextjs.org/docs
- React: https://react.dev/learn
- Prisma ORM: https://www.prisma.io/docs
- PostgreSQL: https://www.postgresql.org/docs/
- grammY: https://grammy.dev/
- Zod: https://zod.dev/
- Motion ("motion.div"): https://motion.dev/docs/react
- shadcn/ui (Base UI): https://ui.shadcn.com/docs
  
### Main reseller Api
- https://shop2topup.com/en
- https://shop2topup.com/en/reseller-api
- https://shop2topup.com/en/resellers

### Payment verification 
- https://links.et/
- https://links.et/docs
- https://links.et/verify/telebirr

Read the relevant documentation sections before implementing. Ensure all code is compatible with the current versions and the existing project structure. Prioritize type safety, security, clean architecture, performance, and maintainability.

## API UI/UX Rules

### 1. GET / READ Requests

- Loading: Use "src/components/ui/skeleton.tsx".
- Empty: Use "src/components/ui/empty.tsx" when no data is found.
- Error: Use "src/components/ui/empty.tsx" with a clear error message and Retry action.
- Success: Display the fetched data.

### 2. POST / CREATE / UPDATE / DELETE Requests

- Loading: Use "src/components/ui/spinner.tsx" during submission. Disable duplicate submissions.
- Error: Use "src/components/ui/empty.tsx" or a toast for appropriate error feedback.
- Success: Use "src/components/ui/toast.tsx" to notify users.

### 3. General Rules

- Always provide feedback for asynchronous operations.
- Use consistent, reusable UI components.
- Never expose raw API errors to users.
- Preserve form data when submissions fail.
- Follow these rules throughout the application.

## Typescript rule 

- For type definition use type definition from prisma generated types in side
    - for models src/generated/prisma/models.ts this export all models from src/generated/prisma/models/*
    - For enums src/generated/prisma/enums.ts
    - also use src/generated/prisma/commonInputTypes.ts src/generated/prisma/client.ts src/generated/prisma/browser.ts