
[Better  Auth's Official documentation](https://better-auth.com/docs)

# Better Auth Telegram

[![npm version](https://img.shields.io/npm/v/better-auth-telegram)](https://www.npmjs.com/package/better-auth-telegram)
[![npm downloads](https://img.shields.io/npm/dm/better-auth-telegram)](https://www.npmjs.com/package/better-auth-telegram)
[![CI](https://github.com/vcode-sh/better-auth-telegram/actions/workflows/ci.yml/badge.svg)](https://github.com/vcode-sh/better-auth-telegram/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/vcode-sh/better-auth-telegram/branch/main/graph/badge.svg)](https://codecov.io/gh/vcode-sh/better-auth-telegram)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Let people sign in to your app with their Telegram account.**

`better-auth-telegram` is a plugin for [Better Auth](https://www.better-auth.com), the TypeScript authentication library. You add it to your Better Auth setup, and your users can sign in with Telegram in any of three ways. The plugin checks that every sign-in really comes from Telegram, creates the user in your database, and starts a normal Better Auth session.

- Uses the standard Web Crypto API; release tests run on Node.js and Bun.
- Tested with SQLite, PostgreSQL, MySQL, Drizzle, Prisma and MongoDB. Other Better Auth adapters need their own deployment checks.
- Fully typed: `session.user.telegramId` is known to TypeScript on the server and in the browser.
- Users can move between enabled Telegram sign-in methods and keep one user account, subject to your account-linking policy. [How matching works](docs/oidc.md#use-one-user-across-sign-in-methods).

> **Upgrading from v2?** Read the [v2 to v3 migration guide](docs/migration-v2-to-v3.md). v3 requires Better Auth 1.7, which fixes a critical security issue.

## Contents

- [Which sign-in method should I use?](#which-sign-in-method-should-i-use)
- [Requirements](#requirements)
- [Quick start (about 10 minutes)](#quick-start-about-10-minutes)
- [The other sign-in methods](#the-other-sign-in-methods)
- [What the plugin stores](#what-the-plugin-stores)
- [Documentation](#documentation)
- [Upgrading from v2](#upgrading-from-v2)

## Which sign-in method should I use?

Telegram offers three ways to sign in. The plugin supports all of them, and you can turn on more than one.

| | Login Widget | Mini App | OIDC ("Log In With Telegram") |
|---|---|---|---|
| **Where your app runs** | Your website | Inside the Telegram app | Your website |
| **What the user does** | Clicks a Telegram button on your page and confirms | Nothing. Opening the app signs them in | Clicks your button, confirms on Telegram's login page, comes back |
| **Phone number** | No | No | Yes, if the user agrees |
| **Telegram's status** | Called "legacy" by Telegram, still works | Current | Current, the standard OAuth 2.0 / OpenID Connect flow |
| **Setup in BotFather** | `/setdomain` | Turn on a Mini App | Switch the bot to OpenID Connect, copy two keys |

Pick by where your users are:

- **Your app runs inside Telegram** → **Mini App**. Sign-in is automatic.
- **Your app is a website and you want the quickest setup** → **Login Widget**. One bot, one command in BotFather.
- **Your app is a website and you want phone numbers, or a standard OAuth flow like "Sign in with Google"** → **OIDC**.

> **The two-bot rule.** A Telegram bot can serve the Login Widget *or* OIDC, never both. When you switch a bot to OpenID Connect in BotFather, Telegram permanently turns off that bot's Login Widget. So if you want both on your website, create two bots. A Mini App isn't affected by the switch (it shares the bot whose token you give the plugin as `botToken`). The plugin warns at startup if it sees the Login Widget and OIDC on one bot.

New words? The [glossary](docs/README.md#glossary) explains bots, BotFather, OIDC, Mini Apps and the rest in one line each.

## Requirements

- **Node.js 24 or newer** (Bun works too).
- **Better Auth 1.7.17 or newer, below 1.8**: `better-auth` and `@better-auth/core` `>=1.7.17 <1.8.0`. Better Auth 1.6 is not supported, because it has a critical security issue with no 1.6 fix ([details](docs/migration-v2-to-v3.md#why-upgrade)).
- **A Telegram account**, to create a bot.
- **A public HTTPS address** for your app. Telegram does not work with `localhost`. During development, a tunnel such as [ngrok](https://ngrok.com) gives your local server a public HTTPS address.

## Quick start (about 10 minutes)

This sets up the **Login Widget** on a Next.js app with a SQLite database. Other frameworks and databases work the same way; only steps 4 and 5 change (links are in each step). For OIDC or Mini Apps, follow this quick start up to step 7 (skip `/setdomain` in step 2), then see [The other sign-in methods](#the-other-sign-in-methods).

### 1. Start a tunnel

Telegram needs a public HTTPS address, so start one for your local server (port 3000 here):

```bash
ngrok http 3000
```

ngrok prints a URL like `https://abc123.ngrok-free.app`. Keep it open; you need it in the next steps.

### 2. Create a Telegram bot

1. In Telegram, open a chat with [@BotFather](https://t.me/botfather) and send `/newbot`.
2. BotFather asks for a **name** (shown to users, for example `My App Login`) and a **username** (must end in `bot`, for example `my_app_login_bot`).
3. BotFather replies with your **bot token**. It looks like `110201543:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw`. Treat it like a password.
4. Send `/setdomain`, pick your bot, and send your tunnel's domain without `https://`, for example `abc123.ngrok-free.app`.

More detail, with what you should see at each step: [Telegram bot setup](docs/telegram-bot-setup.md).

### 3. Install the packages

```bash
npm install better-auth-telegram better-auth
```

This installs v3 of the plugin. `@better-auth/core` comes with `better-auth`, so you don't install it separately.

Then add these to your `.env` file:

```bash
TELEGRAM_BOT_TOKEN="110201543:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"   # from BotFather
TELEGRAM_BOT_USERNAME="my_app_login_bot"                            # without the @
BETTER_AUTH_SECRET="paste the output of: openssl rand -base64 32"
BETTER_AUTH_URL="https://abc123.ngrok-free.app"                     # your tunnel URL
```

`BETTER_AUTH_URL` must be the address you open in the browser. Better Auth only accepts sign-ins from that origin (and any you list in `trustedOrigins`).

### 4. Set up the server

Create `auth.ts`. This uses the SQLite database built into Node.js (`node:sqlite`), so there is nothing else to install. For PostgreSQL, MySQL, Prisma, Drizzle or MongoDB, change the `database` line as shown in [Better Auth's database docs](https://www.better-auth.com/docs/concepts/database).

```ts
// auth.ts
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { telegram } from "better-auth-telegram";

export const auth = betterAuth({
  database: new DatabaseSync("./sqlite.db"),
  plugins: [
    telegram({
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      botUsername: process.env.TELEGRAM_BOT_USERNAME,
    }),
  ],
});
```

### 5. Connect Better Auth to your framework

Better Auth answers requests under `/api/auth`. In Next.js (App Router), create this file:

```ts
// app/api/auth/[...all]/route.ts
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/auth";

export const { GET, POST } = toNextJsHandler(auth);
```

Using something else? Better Auth has a page for [each framework](https://www.better-auth.com/docs/integrations/next) (Express, Hono, SvelteKit, Nuxt and more).

### 6. Create the database tables

```bash
npx auth@1.7.17 migrate
npx auth@1.7.17 check schema
```

The first command creates Better Auth's tables plus the plugin's Telegram columns. The second should print `Schema check passed against the live database.` Using Prisma or Drizzle? Run `npx auth@1.7.17 generate` instead of `migrate`, then your ORM's own migration ([details](docs/installation.md#3-update-your-database)).

> **Don't skip this step.** Better Auth refuses to answer any auth request (HTTP 500, "schema mismatch") until the database has every column it expects.

### 7. Set up the client

```ts
// auth-client.ts
import { createAuthClient } from "better-auth/client";
import { telegramClient } from "better-auth-telegram/client";

export const authClient = createAuthClient({
  plugins: [telegramClient()],
});
```

Using React? Import `createAuthClient` from `better-auth/react` instead, and you get the `useSession()` hook.

### 8. Show the Telegram button

Put an empty element on your login page, for example `<div id="telegram-login"></div>`, then run this in the browser once the page has loaded:

```ts
// login.ts
import { authClient } from "./auth-client";

export async function showTelegramLogin() {
  const widget = await authClient.initTelegramWidget(
    "telegram-login",
    { size: "large" },
    async (telegramData) => {
      const { error } = await authClient.signInWithTelegram(telegramData);
      if (error) {
        console.error("Telegram sign-in failed:", error.message);
        return;
      }
      window.location.href = "/dashboard";
    }
  );
  return widget; // call widget.destroy() to remove the button
}
```

A React version, with cleanup on unmount, is in the [usage guide](docs/usage.md#react-component).

### 9. Try it

Open your tunnel URL (not `localhost`) and click the Telegram button. Telegram asks you to confirm, then your callback runs and you are signed in.

Look at the new user in your database. Their email is something like `8306595751@telegram.placeholder.invalid`. That is expected: Telegram never shares email addresses, but Better Auth requires one, so the plugin stores an address that can never receive mail. [Why placeholder emails exist](docs/installation.md#placeholder-emails).

Something not working? [Troubleshooting](docs/troubleshooting.md) is organized by what you see.

## The other sign-in methods

### Mini App

In `auth.ts` from the quick start, change the `telegram(...)` call to:

```ts
telegram({
  botToken: process.env.TELEGRAM_BOT_TOKEN,
  botUsername: process.env.TELEGRAM_BOT_USERNAME,
  miniApp: { enabled: true },
});
```

Inside your Mini App, one call signs the user in:

```ts
import { authClient } from "./auth-client";

const { data, error } = await authClient.autoSignInFromMiniApp();
```

Full guide, including BotFather setup and cookies inside Telegram Web: [Mini Apps](docs/miniapps.md).

### OIDC

You need a bot switched to OpenID Connect, its **Client ID** and **Client Secret** from BotFather, and your callback URL registered there ([step by step](docs/telegram-bot-setup.md#oidc)). Then change the `telegram(...)` call in `auth.ts` to:

```ts
telegram({
  loginWidget: false, // or keep the widget on a second bot, see the two-bot rule
  oidc: {
    enabled: true,
    clientId: process.env.TELEGRAM_OIDC_CLIENT_ID,
    clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
  },
});
```

and start sign-in from a button's click handler:

```ts
import { authClient } from "./auth-client";

await authClient.signInWithTelegramOIDC({ callbackURL: "/dashboard" });
```

Full guide, including phone numbers and limits: [OIDC](docs/oidc.md).

## What the plugin stores

When the Login Widget or Mini App is on (the Login Widget is on by default), the plugin adds five optional columns:

- `user.telegramId`, `user.telegramUsername`, `user.telegramPhoneNumber`
- `account.telegramId`, `account.telegramUsername`

An OIDC-only setup (`loginWidget: false`, no Mini App) adds no columns.

New users get a **placeholder email** unless you give them a real one: `<telegram id>@telegram.placeholder.invalid` (Login Widget and Mini App) or `<sub>@telegram-oidc.placeholder.invalid` (OIDC). These addresses are reserved for Telegram sign-in, and `emailVerified` stays `false`. More in [Installation](docs/installation.md#placeholder-emails).

## Documentation

| I want to... | Read |
|---|---|
| Find the right page, or look up a word | [Docs index and glossary](docs/README.md) |
| Set everything up step by step | [Installation](docs/installation.md) and [Telegram bot setup](docs/telegram-bot-setup.md) |
| Add the Login Widget, link and unlink accounts | [Usage](docs/usage.md) |
| Sign in with OIDC | [OIDC](docs/oidc.md) |
| Sign in inside a Mini App | [Mini Apps](docs/miniapps.md) |
| See every option | [Configuration](docs/configuration.md) |
| Understand what is checked, and the known limits | [Security](docs/security.md) |
| Fix an error | [Troubleshooting](docs/troubleshooting.md) |
| Look up an endpoint, type or error code | [API reference](docs/api-reference.md) |
| Upgrade from v2 | [Migration guide](docs/migration-v2-to-v3.md) |

Example code: [`examples/nextjs-app/`](examples/nextjs-app) has components for all three methods plus linking. [`test/`](test) is a complete Next.js playground app.

## Upgrading from v2

v3 supports Better Auth 1.7 and drops Better Auth 1.6. Upgrade because Better Auth below 1.7.7 has a critical account-takeover issue ([GHSA-965c-763c-88jm](https://github.com/better-auth/better-auth/security/advisories/GHSA-965c-763c-88jm)) that is not fixed in 1.6.

In short: upgrade Better Auth to 1.7.17 or newer, update your database schema, set `oidc.clientSecret` if you use OIDC, and check your unlink UI and database hooks. The [migration guide](docs/migration-v2-to-v3.md) walks through every step and every breaking change. Older upgrade notes (v0.x to v2) are in the [changelog](CHANGELOG.md).

## Links

- [Better Auth](https://www.better-auth.com)
- [Log In With Telegram (OIDC)](https://core.telegram.org/bots/telegram-login)
- [Telegram Login Widget (legacy)](https://core.telegram.org/widgets/login-legacy)
- [Telegram Mini Apps](https://core.telegram.org/bots/webapps)
- [Changelog](CHANGELOG.md)
- [Report a bug](https://github.com/vcode-sh/better-auth-telegram/issues) · [Security issues](SECURITY.md)

## License

MIT. Created by [Vibe Code](https://x.com/vcode_sh).

# OIDC: Log In With Telegram

OIDC (OpenID Connect) is the standard "Sign in with..." flow that Google, Apple and others use. Telegram calls its version **Log In With Telegram**. Your user clicks a button, goes to Telegram's login page at `oauth.telegram.org`, confirms in the Telegram app, and comes back to your site signed in.

Choose OIDC when your app is a website and you want a standard OAuth 2.0 flow, or the user's phone number. For a quick button on a website, the [Login Widget](./usage.md) needs less setup; inside Telegram, use a [Mini App](./miniapps.md).

## Contents

- [How it works](#how-it-works)
- [Setup](#setup)
- [Add the sign-in button](#add-the-sign-in-button)
- [What gets stored](#what-gets-stored)
- [Use one user across sign-in methods](#use-one-user-across-sign-in-methods)
- [Phone numbers](#phone-numbers)
- [Link Telegram OIDC to a signed-in user](#link-telegram-oidc-to-a-signed-in-user)
- [Only allow existing users](#only-allow-existing-users)
- [Sign in with an ID token you already have](#sign-in-with-an-id-token-you-already-have)
- [Things to know about Telegram's OIDC](#things-to-know-about-telegrams-oidc)
- [Known limitations](#known-limitations)

## How it works

1. The user clicks your button. Your client calls Better Auth's `/sign-in/social` with the provider `telegram-oidc`.
2. The browser goes to `oauth.telegram.org`. The user picks their Telegram account and confirms the sign-in in the Telegram app.
3. Telegram sends the browser back to `https://<your domain>/api/auth/callback/telegram-oidc` with a one-time code.
4. Your server exchanges the code for an **ID token**, a signed message describing the user. The plugin checks the signature, the issuer, the audience, the expiry and a one-time value called the nonce, and only then reads the user's details.
5. Better Auth finds or creates the user, starts a session and sends the browser to your `callbackURL`.

The plugin adds a provider called `telegram-oidc` to Better Auth's built-in social sign-in. It doesn't add OIDC endpoints of its own; PKCE, the `state` check and the callback are Better Auth's standard machinery.

## Setup

### 1. Configure the bot in BotFather

Follow [Telegram bot setup: OIDC](./telegram-bot-setup.md#oidc). In short: switch the bot to OpenID Connect, register `https://<your domain>/api/auth/callback/telegram-oidc` as a redirect URI, and copy the **Client ID** and **Client Secret**.

> **Remember the two-bot rule.** Switching a bot to OpenID Connect permanently turns off its legacy Login Widget. If you also use the Login Widget, OIDC needs its own bot.

### 2. Configure the server

**OIDC only:**

```ts
// auth.ts
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { telegram } from "better-auth-telegram";

export const auth = betterAuth({
  database: new DatabaseSync("./sqlite.db"),
  plugins: [
    telegram({
      loginWidget: false,
      oidc: {
        enabled: true,
        clientId: process.env.TELEGRAM_OIDC_CLIENT_ID,
        clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
      },
    }),
  ],
});
```

**OIDC together with the Login Widget** (two bots):

```ts
// auth.ts
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { telegram } from "better-auth-telegram";

export const auth = betterAuth({
  database: new DatabaseSync("./sqlite.db"),
  plugins: [
    telegram({
      // Bot A: Login Widget (and Mini App, if you enable it)
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      botUsername: process.env.TELEGRAM_BOT_USERNAME,
      // Bot B: switched to OpenID Connect in BotFather
      oidc: {
        enabled: true,
        clientId: process.env.TELEGRAM_OIDC_CLIENT_ID,
        clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
      },
    }),
  ],
});
```

`clientSecret` is **required**, and it is the Client Secret from BotFather, **not** the bot token. Without it, the plugin warns at startup and every OIDC sign-in fails with 500 `OIDC_CLIENT_SECRET_REQUIRED`. If you leave out `clientId`, the plugin uses the bot ID from `botToken`.

All OIDC options are in [Configuration: OIDC](./configuration.md#oidc-options).

### 3. Update the database

Run `npx auth@1.7.17 migrate` (or `generate` for Prisma and Drizzle), then `npx auth@1.7.17 check schema`, as in [Installation](./installation.md#3-update-your-database). An OIDC-only setup adds no columns of its own, but Better Auth's own tables must exist.

## Add the sign-in button

```ts
// telegram-oidc-button.ts
import { authClient } from "./auth-client";

export async function signInWithTelegram() {
  const { error } = await authClient.signInWithTelegramOIDC({
    callbackURL: "/dashboard", // where to go after signing in
    errorCallbackURL: "/login", // where to go if sign-in fails
  });
  if (error) {
    console.error("Could not start Telegram sign-in:", error.message);
  }
}
```

Call it from a click handler, for example `<button onClick={signInWithTelegram}>Sign in with Telegram</button>` in React. The browser leaves your page; there is no widget script and nothing to clean up.

If something fails after Telegram, Better Auth sends the browser to `errorCallbackURL` (or its own error page) with `?error=<code>` in the URL. The codes are explained in [Troubleshooting: OIDC](./troubleshooting.md#oidc).

`signInWithTelegramOIDC` is a shortcut for Better Auth's `signIn.social`. Use `signIn.social` directly when you need its other options, such as a separate page for new users:

```ts
import { authClient } from "./auth-client";

export async function signInWithTelegramWelcome() {
  await authClient.signIn.social({
    provider: "telegram-oidc",
    callbackURL: "/dashboard",
    newUserCallbackURL: "/welcome",
  });
}
```

## What gets stored

A new OIDC user gets:

- **name**: the `name` claim, or given name + family name, or the username.
- **image**: the `picture` claim (Telegram profile photo URL).
- **email**: an unverified placeholder, normally `<sub>@telegram-oidc.placeholder.invalid` for short email-safe subjects; opaque or long subjects use a bounded derived label ([why](./installation.md#placeholder-emails)).
- an **account** with provider ID `telegram-oidc` and account ID `sub`.

When the Login Widget or Mini App is also enabled, the Telegram columns exist and the plugin copies more details from the verified ID token after each OIDC sign-up, sign-in and link. When that changes the signed-in user, the plugin issues the new session cookie again with the stored user, so the session (including `session.cookieCache` and stateless mode) carries the new values right away. Framework cookie plugins such as `nextCookies()` must come last in `plugins`, as Better Auth requires, so they forward that cookie:

| ID token claim | Copied to |
|---|---|
| `id` (the Telegram user ID) | `user.telegramId` and `account.telegramId` |
| `preferred_username` | `user.telegramUsername` and `account.telegramUsername` (cleared when the user removes their Telegram username) |
| `phone_number` (with `requestPhone`) | `user.telegramPhoneNumber` |

This lets someone who signed up with OIDC later sign in with the Login Widget or a Mini App and keep the same user account. Since 3.2.0, OIDC also finds users who started with either of those methods. See [Use one user across sign-in methods](#use-one-user-across-sign-in-methods) for the conditions.

Safety rules: the details only go to the user who owns the `telegram-oidc` account for that token's `sub`. The plugin never overwrites a different `telegramId` already on the user, and never copies a Telegram ID that another user already has (it logs a warning instead).

A hook that refuses an identity update stops sign-in with `IDENTITY_UPDATE_REJECTED`, before a new session is created. Identity-field writes use one transaction when your adapter supports it. Better Auth may already have created the base user and OIDC account before this step; fix the rejecting hook and retry instead of deleting user data.

In OIDC-only mode there are no Telegram columns, so nothing is copied.

**Changing the stored values.** `mapOIDCProfileToUser` receives the verified claims and can change `name`, `image` and `email` for new users:

```ts
import { telegram } from "better-auth-telegram";

export const telegramPlugin = telegram({
  loginWidget: false,
  oidc: {
    enabled: true,
    clientId: process.env.TELEGRAM_OIDC_CLIENT_ID,
    clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
    mapOIDCProfileToUser: (claims) => ({
      name: claims.preferred_username ?? claims.name,
    }),
  },
});
```

The mapper runs on every sign-in attempt; its profile values are stored for new users. To keep returning users up to date as well, set `updateUserInfoOnSignIn: true`: once Better Auth has allowed a sign-in (your `validateUserInfo` included), the plugin writes `name`, `image` and the mapper's other fields onto the user. It never changes the email or `emailVerified`. Better Auth's own `overrideUserInfoOnSignIn` would write the placeholder email back over a real one, so the plugin doesn't support it and warns at startup if it is set. It also applies when the first OIDC sign-in links an existing user, whether by the verified Telegram identity or by Better Auth's email-linking rules. If the update fails (a hook refuses it, or a field's validator rejects a mapped value), the plugin logs a warning and the user signs in with the stored profile. The result is merged over the defaults above. Both `id` and `emailVerified` are ignored, and a mapper email stays unverified: Telegram verifies no email address. Returning `telegramId` or `telegramPhoneNumber` does nothing (Better Auth drops those fields because users may not set them); the plugin fills them itself.

The mapper may be async, as with Better Auth's `mapProfileToUser`, so it can look the user up in your own data. Throwing an `APIError` refuses the sign-in: no user, account or session is created. As with Better Auth's built-in providers, the callback then answers with that error's status (here 403) instead of redirecting to `errorCallbackURL`.

```ts
import { APIError } from "better-auth/api";
import { telegram } from "better-auth-telegram";

export const membersOnly = telegram({
  loginWidget: false,
  oidc: {
    enabled: true,
    clientId: process.env.TELEGRAM_OIDC_CLIENT_ID,
    clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
    mapOIDCProfileToUser: async (claims) => {
      const member = await findMemberByTelegramId(claims.id);
      if (!member) {
        throw new APIError("FORBIDDEN", { message: "NOT_A_MEMBER" });
      }
      return { name: member.name };
    },
  },
});
```

The example uses membership to decide whether sign-in is allowed. If you also store a membership or internal user ID for authorization, keep that field at `input: false` and write it through trusted server code; ordinary mapper fields can also be supplied to Better Auth's generic user-update endpoint. See [Custom user data](./configuration.md#custom-user-data).

If an OIDC account was unlinked, the old user keeps their email. If no remaining linked Telegram account proves the identity, a later sign-in uses a new reserved placeholder (normally `<sub>.<random>@telegram-oidc.placeholder.invalid`; longer subjects use a bounded derived label) for a new user. The old email neither blocks sign-in nor reconnects the detached account. A remaining linked Telegram identity can still allow matching across methods, subject to the rules below. A custom mapper email follows your Better Auth account-linking policy.

## Use one user across sign-in methods

Since 3.2.0, a user can start with OIDC, the Login Widget or a Mini App and later sign in through another enabled Telegram method without creating another user. You do not need to return a shared email or `telegramId` from a mapper.

The plugin uses the verified Telegram profile `id`, then checks that a linked Telegram account still proves that identity. A profile field by itself is not enough, and multiple users claiming the same Telegram ID are rejected instead of choosing an owner. The new OIDC account keeps Telegram's `sub` as its account ID; existing account keys and users are not migrated.

This matching requires the Telegram columns (the Login Widget or Mini App must be enabled), a database containing the existing user and linked account, and a verified OIDC token with the `profile` claim `id`. OIDC-only setups and tokens without that claim keep the normal OIDC behavior. Better Auth's `account.accountLinking.enabled: false` or `disableImplicitLinking: true` prevents automatic linking; signed-in users can use [explicit linking](#link-telegram-oidc-to-a-signed-in-user) when their policy permits it.

**Application validation.** Before a first cross-flow link, the plugin calls `user.validateUserInfo` for `link-account` and `sign-in`. Better Auth checks `sign-in` again during its normal continuation, so keep this callback repeatable. A refusal in the initial checks prevents the link; a later refusal or session failure can leave a successfully linked account in place, without issuing a session.

**Already have two users from older versions?** This update does not merge them or move an existing OIDC account. A stored OIDC account for the token's `sub` remains attached to its current user. Review both users and their application data before any manual reconciliation.

## Phone numbers

Set `requestPhone: true` to ask for the user's phone number:

```ts
import { telegram } from "better-auth-telegram";

export const telegramPlugin = telegram({
  // One bot for the Mini App and OIDC. The Mini App gives you the Telegram columns.
  botToken: process.env.TELEGRAM_BOT_TOKEN,
  loginWidget: false,
  miniApp: { enabled: true },
  oidc: {
    enabled: true,
    clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
    requestPhone: true,
  },
});
```

What to expect:

- Telegram shows the user a **separate consent dialog** for the phone number.
- The number arrives as **digits only, without `+`**, for example `971577777777`.
- It is stored in `user.telegramPhoneNumber`, which only exists when the Login Widget or Mini App is enabled. In OIDC-only mode the plugin warns at startup that the number won't be stored. If you need it there, read `claims.phone_number` in `mapOIDCProfileToUser` and return it in a field of your own (declared in Better Auth's `user.additionalFields`).
- If a later sign-in brings no phone number, the stored one is kept.
- We have not verified what Telegram sends when a user declines only the phone dialog.

Similarly, `requestBotAccess: true` asks the user to let your bot send them direct messages (Telegram's `telegram:bot_access` scope).

## Link Telegram OIDC to a signed-in user

A signed-in user can add Telegram OIDC as another sign-in method with Better Auth's `linkSocial`:

```ts
import { authClient } from "./auth-client";

export async function linkTelegramOIDC() {
  await authClient.linkSocial({
    provider: "telegram-oidc",
    callbackURL: "/settings",
  });
}
```

Better Auth only links an OAuth account when the provider confirms the email, or when you trust the provider, and only when the emails match unless you allow otherwise. Telegram has no email, so you must allow both:

```ts
// auth.ts
import { betterAuth } from "better-auth";
import { telegram } from "better-auth-telegram";

export const auth = betterAuth({
  account: {
    accountLinking: {
      trustedProviders: ["telegram-oidc"],
      allowDifferentEmails: true,
    },
  },
  plugins: [
    telegram({
      loginWidget: false,
      oidc: {
        enabled: true,
        clientId: process.env.TELEGRAM_OIDC_CLIENT_ID,
        clientSecret: process.env.TELEGRAM_OIDC_CLIENT_SECRET,
      },
    }),
  ],
});
```

Without these, the link fails and Better Auth redirects with `error=unable_to_link_account` or `error=email_does_not_match`. A trusted provider also lets Better Auth link a sign-in to an existing user with the same email. With the placeholder email that can't match anyone else; if your `mapOIDCProfileToUser` returns real emails, keep that in mind.

## Only allow existing users

`oidc.disableSignUp: true` lets existing users sign in with Telegram OIDC but never creates a new user. A Telegram user without an account is sent to your error page with `error=signup_disabled`.

## Sign in with an ID token you already have

If your app already has a Telegram ID token (for example from Telegram's own login library or a native app), you can send it to Better Auth's ID-token sign-in:

```ts
import { authClient } from "./auth-client";

export async function signInWithIdToken(token: string, nonce: string) {
  return await authClient.signIn.social({
    provider: "telegram-oidc",
    idToken: { token, nonce },
  });
}
```

The plugin checks the token exactly like in the redirect flow, and it **requires the `nonce`** the token carries (Better Auth itself treats the nonce as optional). Forged, expired, nonce-less or mismatched tokens get 401.

> **This is not replay protection.** The nonce comes from the request and is also inside the token, so anyone who captures a token can send it again until it expires: Telegram's 30-second lifetime plus 30 seconds of clock tolerance, so up to about a minute. Requiring the nonce only refuses tokens that were issued without one. In the redirect flow it's different: Better Auth creates the nonce on the server and ties it to that one sign-in.

This path is on by default, as for Better Auth's built-in providers. If you don't use it, turn it off with `oidc.disableIdTokenSignIn: true`. ID tokens sent to `/sign-in/social` or `/link-social` are then rejected with 404 `ID_TOKEN_NOT_SUPPORTED`, and only the redirect flow remains.

## Things to know about Telegram's OIDC

OIDC account keys always retain the original `sub`. If that subject cannot be used directly in the technical placeholder email, the plugin uses a bounded subject-derived label for the email only. An email label never proves account ownership.

Verified claims passed to your mapper have a nonempty string `sub`. The `aud` value is normalized to the configured client ID after checking that the token names no other audience, including when the JWT encodes that single audience as an array.

These come from Telegram's documentation and from testing against the live service on 2026-10-29. Where the two differ, the live behavior is noted.

- **`sub` is not the Telegram user ID, and it is different for each bot.** The same person gets another `sub` from another bot (Telegram's discovery document says `public`, which would mean the same `sub` everywhere; live, it differs). The plugin stores OIDC accounts by `sub`, so changing the OIDC bot changes the account key. In OIDC-only mode this creates another user. With the Telegram columns, matching can retain the user when a verified profile `id` and a remaining linked account prove the same identity. Keep one OIDC bot for the life of your app rather than relying on that fallback. The real Telegram user ID is the `id` claim.
- **The plugin exposes `id` as a string**, for example `"8306595751"`. Telegram's documentation shows a number, while the live tokens checked on 2026-10-29 used strings. The plugin accepts a positive safe-integer number or a canonical positive decimal string and normalizes it before calling your mapper. An absent `id` is allowed when the profile scope is unavailable; a present but malformed `id` rejects the token.
- **ID tokens live 30 seconds, and there is no refresh token.** There is also no UserInfo endpoint, so the access token is of no further use.
- **Token errors come back with HTTP 200** and an `error` field. The plugin treats them as failures; Better Auth then redirects with `error=invalid_code`.
- **Declining sends no callback.** If the user declines in the Telegram app, Telegram never redirects back to your site; the browser stays on `oauth.telegram.org`, which shows its account picker again. Don't build UI that waits for an "access denied" callback; keep a "Back" link on your own page instead.
- **The signing algorithm matters.** With EdDSA or ES256K (set in BotFather under Login Widget > Advanced), Telegram's docs say the `profile` and `phone` scopes are rejected. Live, the sign-in succeeds but the token contains no `id`, name, username or phone. The plugin logs a warning when `id` is missing. ES256K tokens can't be verified at all (Web Crypto doesn't support that curve). Use RS256 (the default) or ES256.
- **Signing key rotation.** When Telegram starts using a new signing key, sign-ins can fail for up to 30 seconds, until the plugin is allowed to download Telegram's key set again.

## Known limitations

- **Existing duplicate users are not automatically merged.** Matching across methods applies when there is no existing OIDC account for that `sub`. See [Use one user across sign-in methods](#use-one-user-across-sign-in-methods).
- **With Better Auth's `oauth-proxy` plugin**, the Telegram ID isn't copied onto the user: the token is checked on the server that exchanges the code, while the user is created on the other server.
- **Better Auth's `/account-info`** stops working for `telegram-oidc` about 30 seconds after sign-in, because the tokens expire and can't be refreshed. Read `telegramId`, `telegramUsername` and `telegramPhoneNumber` from the user instead.
- **With `session.cookieCache`**, Telegram fields changed by Better Auth's `/link-social` or `/unlink-account` show up in the session only when the cache expires. (The plugin's own `/telegram/link` and `/telegram/unlink` refresh the cookie immediately.)
- **Two-factor authentication is skipped**, as for Better Auth's other social sign-ins. See [Security: two-factor](./security.md#two-factor-authentication).

# Admin (/docs/plugins/admin)

Admin plugin for Better Auth



The Admin plugin provides a set of administrative functions for user management in your application. It allows administrators to perform various operations such as creating users, managing user roles, banning/unbanning users, impersonating users, and more.

## Installation [#installation]

<Steps>
  <Step>
    ### Add the plugin to your auth config [#add-the-plugin-to-your-auth-config]

    To use the Admin plugin, add it to your auth config.

    ```ts title="auth.ts"
    import { betterAuth } from "better-auth"
    import { admin } from "better-auth/plugins" // [!code highlight]

    export const auth = betterAuth({
        // ... other config options
        plugins: [
            admin() // [!code highlight]
        ]
    })
    ```
  </Step>

  <Step>
    ### Migrate the database [#migrate-the-database]

    Run the migration or generate the schema to add the necessary fields and tables to the database.

    <Tabs items="[&#x22;migrate&#x22;, &#x22;generate&#x22;]">
      <Tab value="migrate">
        <CodeBlockTabs defaultValue="npm" groupId="persist-install">
          <CodeBlockTabsList>
            <CodeBlockTabsTrigger value="npm">
              npm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="pnpm">
              pnpm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="yarn">
              yarn
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="bun">
              bun
            </CodeBlockTabsTrigger>
          </CodeBlockTabsList>

          <CodeBlockTab value="npm">
            ```bash
            npx auth migrate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="pnpm">
            ```bash
            pnpm dlx auth migrate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="yarn">
            ```bash
            yarn dlx auth migrate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="bun">
            ```bash
            bun x auth migrate
            ```
          </CodeBlockTab>
        </CodeBlockTabs>
      </Tab>

      <Tab value="generate">
        <CodeBlockTabs defaultValue="npm" groupId="persist-install">
          <CodeBlockTabsList>
            <CodeBlockTabsTrigger value="npm">
              npm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="pnpm">
              pnpm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="yarn">
              yarn
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="bun">
              bun
            </CodeBlockTabsTrigger>
          </CodeBlockTabsList>

          <CodeBlockTab value="npm">
            ```bash
            npx auth generate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="pnpm">
            ```bash
            pnpm dlx auth generate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="yarn">
            ```bash
            yarn dlx auth generate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="bun">
            ```bash
            bun x auth generate
            ```
          </CodeBlockTab>
        </CodeBlockTabs>
      </Tab>
    </Tabs>

    See the [Schema](#schema) section to add the fields manually.
  </Step>

  <Step>
    ### Add the client plugin [#add-the-client-plugin]

    Next, include the admin client plugin in your authentication client instance.

    ```ts title="auth-client.ts"
    import { createAuthClient } from "better-auth/client"
    import { adminClient } from "better-auth/client/plugins"  // [!code highlight]

    export const authClient = createAuthClient({
        plugins: [
            adminClient()  // [!code highlight]
        ]
    })
    ```
  </Step>
</Steps>

## Usage [#usage]

Before performing any admin operations, the user must be authenticated with an admin account. An admin is any user assigned the `admin` role or any user whose ID is included in the `adminUserIds` option.

To create the first admin user, run the CLI after adding the Admin plugin and applying the schema:

<CodeBlockTabs defaultValue="npm" groupId="persist-install">
  <CodeBlockTabsList>
    <CodeBlockTabsTrigger value="npm">
      npm
    </CodeBlockTabsTrigger>

    <CodeBlockTabsTrigger value="pnpm">
      pnpm
    </CodeBlockTabsTrigger>

    <CodeBlockTabsTrigger value="yarn">
      yarn
    </CodeBlockTabsTrigger>

    <CodeBlockTabsTrigger value="bun">
      bun
    </CodeBlockTabsTrigger>
  </CodeBlockTabsList>

  <CodeBlockTab value="npm">
    ```bash title="Terminal"
    npx auth@latest create-admin --email admin@example.com --name "Admin" --role admin
    ```
  </CodeBlockTab>

  <CodeBlockTab value="pnpm">
    ```bash title="Terminal"
    pnpm dlx auth@latest create-admin --email admin@example.com --name "Admin" --role admin
    ```
  </CodeBlockTab>

  <CodeBlockTab value="yarn">
    ```bash title="Terminal"
    yarn dlx auth@latest create-admin --email admin@example.com --name "Admin" --role admin
    ```
  </CodeBlockTab>

  <CodeBlockTab value="bun">
    ```bash title="Terminal"
    bun x auth@latest create-admin --email admin@example.com --name "Admin" --role admin
    ```
  </CodeBlockTab>
</CodeBlockTabs>

If users already exist, the CLI asks for confirmation before creating another admin. Use `--force` or `--yes` to skip that prompt. The CLI marks the admin email as verified by default; pass `--no-email-verified` to disable that.

### Create User [#create-user]

Allows an admin to create a new user.

**Endpoint:** `POST /admin/create-user`

### Client Side

```ts
const { data: newUser, error } = await authClient.admin.createUser({
    email: "user@example.com", // required, The email of the user.
    password: "some-secure-password", // required, The password of the user.
    name: "James Smith", // required, The name of the user.
    role: "user", // A string or array of strings representing the roles to apply to the new user.
    data: { customField: "customValue" }, // Extra fields for the user. Including custom additional fields.
});
```

### Server Side

```ts
const newUser = await auth.api.createUser({
    body: {
        email: "user@example.com", // required, The email of the user.
        password: "some-secure-password", // required, The password of the user.
        name: "James Smith", // required, The name of the user.
        role: "user", // A string or array of strings representing the roles to apply to the new user.
        data: { customField: "customValue" }, // Extra fields for the user. Including custom additional fields.
    },
});
```

### Type Definition

```ts
type createUser = {
    /**
     * The email of the user. 
     */
    email: string = "user@example.com"
    /**
     * The password of the user. 
     */
    password: string = "some-secure-password"
    /**
     * The name of the user. 
     */
    name: string = "James Smith"
    /**
     * A string or array of strings representing the roles to apply to the new user. 
     */
    role?: string | string[] = "user"
    /**
     * Extra fields for the user. Including custom additional fields. 
     */
    data?: Record<string, any> = { customField: "customValue" }
}
```

### List Users [#list-users]

Allows an admin to list all users in the database.

**Endpoint:** `GET /admin/list-users`

> **Note:** All properties are optional to configure. By default, 100 rows are returned, you can configure this by the `limit` property.

### Client Side

```ts
const { data: users, error } = await authClient.admin.listUsers({
    query: {
        searchValue: "some name", // The value to search for.
        searchField: "name", // The field to search in, defaults to email. Can be `email` or `name`.
        searchOperator: "contains", // The operator to use for the search. Can be `contains`, `starts_with` or `ends_with`. Matches the value as written.
        limit: 100, // The number of users to return. Defaults to 100.
        offset: 100, // The offset to start from.
        sortBy: "name", // The field to sort by.
        sortDirection: "desc", // The direction to sort by.
        filterField: "email", // The field to filter by.
        filterValue: "hello@example.com", // The value to filter by.
        filterOperator: "eq", // The operator to use for the filter.
    },
});
```

### Server Side

```ts
const users = await auth.api.listUsers({
    query: {
        searchValue: "some name", // The value to search for.
        searchField: "name", // The field to search in, defaults to email. Can be `email` or `name`.
        searchOperator: "contains", // The operator to use for the search. Can be `contains`, `starts_with` or `ends_with`. Matches the value as written.
        limit: 100, // The number of users to return. Defaults to 100.
        offset: 100, // The offset to start from.
        sortBy: "name", // The field to sort by.
        sortDirection: "desc", // The direction to sort by.
        filterField: "email", // The field to filter by.
        filterValue: "hello@example.com", // The value to filter by.
        filterOperator: "eq", // The operator to use for the filter.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type listUsers = {
  /**
   * The value to search for. 
   */
  searchValue?: string = "some name"
  /**
   * The field to search in, defaults to email. Can be `email` or `name`. 
   */
  searchField?: "email" | "name" = "name"
  /**
   * The operator to use for the search. Can be `contains`, `starts_with` or `ends_with`. Matches the value as written. 
   */
  searchOperator?: "contains" | "starts_with" | "ends_with" = "contains"
  /**
   * The number of users to return. Defaults to 100.
   */
  limit?: string | number = 100
  /**
   * The offset to start from. 
   */
  offset?: string | number = 100
  /**
   * The field to sort by. 
   */
  sortBy?: string = "name"
  /**
   * The direction to sort by. 
   */
  sortDirection?: "asc" | "desc" = "desc"
  /**
   * The field to filter by. 
   */
  filterField?: string = "email"
  /**
   * The value to filter by. 
   */
  filterValue?: string | number | boolean | string[] | number[] = "hello@example.com"
  /**
   * The operator to use for the filter.
   */
  filterOperator?: "eq" | "ne" | "lt" | "lte" | "gt" | "gte" | "in" | "not_in" | "contains" | "starts_with" | "ends_with" = "eq"
}
```

#### Query Filtering [#query-filtering]

The `listUsers` function supports filter operators including `eq`, `contains`, `starts_with`, and `ends_with`. `contains`, `starts_with`, and `ends_with` match the search or filter value as written.

#### Pagination [#pagination]

The `listUsers` function supports pagination by returning metadata alongside the user list. The response includes the following fields:

```ts
{
  users: User[],   // Array of returned users
  total: number,   // Total number of users after filters and search queries
  limit: number | undefined,   // The limit provided in the query
  offset: number | undefined   // The offset provided in the query
}
```

##### How to Implement Pagination [#how-to-implement-pagination]

To paginate results, use the `total`, `limit`, and `offset` values to calculate:

* **Total pages:** `Math.ceil(total / limit)`
* **Current page:** `(offset / limit) + 1`
* **Next page offset:** `Math.min(offset + limit, (total - 1))` – The value to use as `offset` for the next page, ensuring it does not exceed the total number of pages.
* **Previous page offset:** `Math.max(0, offset - limit)` – The value to use as `offset` for the previous page (ensuring it doesn’t go below zero).

##### Example Usage [#example-usage]

Fetching the second page with 10 users per page:

```ts
import { authClient } from "@/lib/auth-client";

const pageSize = 10;
const currentPage = 2;

const users = await authClient.admin.listUsers({
    query: {
        limit: pageSize,
        offset: (currentPage - 1) * pageSize
    }
});

const totalUsers = users.total;
const totalPages = Math.ceil(totalUsers / pageSize)
```

### Get User [#get-user]

Fetches a user's information using an id.

**Endpoint:** `GET /admin/get-user`

### Client Side

```ts
const { data, error } = await authClient.admin.getUser({
    query: {
        id: "user-id", // required, The id of the user you want to fetch.
    },
});
```

### Server Side

```ts
const data = await auth.api.getUser({
    query: {
        id: "user-id", // required, The id of the user you want to fetch.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type getUser = {
  /**
  * The id of the user you want to fetch.
  */
  id: string = "user-id"
}
```

#### Returns [#returns]

On success, `data` contains the user object. On failure, `error` is populated by `code`, `message`, `status`, and `statusText`.

```ts
type GetUserResponse = {
  data: User | null;
  error: null | {
    message: string;
    status: number; //HTTP status code
    statusText: string;
    code: string;
}
```

### Set User Role [#set-user-role]

Changes the role of a user.

**Endpoint:** `POST /admin/set-role`

### Client Side

```ts
const { data, error } = await authClient.admin.setRole({
    userId: "user-id", // The user id which you want to set the role for.
    role: "admin", // required, The role to set, this can be a string or an array of strings.
});
```

### Server Side

```ts
const data = await auth.api.setRole({
    body: {
        userId: "user-id", // The user id which you want to set the role for.
        role: "admin", // required, The role to set, this can be a string or an array of strings.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type setRole = {
    /**
     * The user id which you want to set the role for.
     */
    userId?: string = "user-id"
    /**
     * The role to set, this can be a string or an array of strings. 
     */
    role: string | string[] = "admin"
}
```

### Set User Password [#set-user-password]

Sets the password for a user. A credential account is created if the user doesn't already have one.

**Endpoint:** `POST /admin/set-user-password`

### Client Side

```ts
const { data, error } = await authClient.admin.setUserPassword({
    newPassword: 'new-password', // required, The new password.
    userId: 'user-id', // required, The user id which you want to set the password for.
});
```

### Server Side

```ts
const data = await auth.api.setUserPassword({
    body: {
        newPassword: 'new-password', // required, The new password.
        userId: 'user-id', // required, The user id which you want to set the password for.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type setUserPassword = {
    /**
     * The new password. 
     */
    newPassword: string = 'new-password'
    /**
     * The user id which you want to set the password for.
     */
    userId: string = 'user-id'
}
```

### Update user [#update-user]

Update a user's details.

**Endpoint:** `POST /admin/update-user`

### Client Side

```ts
const { data, error } = await authClient.admin.updateUser({
    userId: "user-id", // required, The user id which you want to update.
    data: { name: "John Doe" }, // required, The data to update.
});
```

### Server Side

```ts
const data = await auth.api.adminUpdateUser({
    body: {
        userId: "user-id", // required, The user id which you want to update.
        data: { name: "John Doe" }, // required, The data to update.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type adminUpdateUser = {
    /**
     * The user id which you want to update.
     */
    userId: string = "user-id"
    /**
     * The data to update.
     */
    data: Record<string, any> = { name: "John Doe" }
}
```

### Ban User [#ban-user]

Bans a user, preventing them from signing in and revokes all of their existing sessions.

**Endpoint:** `POST /admin/ban-user`

### Client Side

```ts
await authClient.admin.banUser({
    userId: "user-id", // required, The user id which you want to ban.
    banReason: "Spamming", // The reason for the ban.
    banExpiresIn: 60 * 60 * 24 * 7, // The number of seconds until the ban expires. If not provided, the ban will never expire.
});
```

### Server Side

```ts
await auth.api.banUser({
    body: {
        userId: "user-id", // required, The user id which you want to ban.
        banReason: "Spamming", // The reason for the ban.
        banExpiresIn: 60 * 60 * 24 * 7, // The number of seconds until the ban expires. If not provided, the ban will never expire.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type banUser = {
    /**
     * The user id which you want to ban.
     */
    userId: string = "user-id"
    /**
     * The reason for the ban. 
     */
    banReason?: string = "Spamming"
    /**
     * The number of seconds until the ban expires. If not provided, the ban will never expire. 
     */
    banExpiresIn?: number = 60 * 60 * 24 * 7
}
```

### Unban User [#unban-user]

Removes the ban from a user, allowing them to sign in again.

**Endpoint:** `POST /admin/unban-user`

### Client Side

```ts
await authClient.admin.unbanUser({
    userId: "user-id", // required, The user id which you want to unban.
});
```

### Server Side

```ts
await auth.api.unbanUser({
    body: {
        userId: "user-id", // required, The user id which you want to unban.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type unbanUser = {
    /**
     * The user id which you want to unban.
     */
    userId: string = "user-id"
}
```

### List User Sessions [#list-user-sessions]

Lists all sessions for a user.

**Endpoint:** `POST /admin/list-user-sessions`

### Client Side

```ts
const { data, error } = await authClient.admin.listUserSessions({
    userId: "user-id", // required, The user id.
});
```

### Server Side

```ts
const data = await auth.api.listUserSessions({
    body: {
        userId: "user-id", // required, The user id.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type listUserSessions = {
    /**
     * The user id. 
     */
    userId: string = "user-id"
}
```

### Revoke User Session [#revoke-user-session]

Revokes a specific session for a user.

**Endpoint:** `POST /admin/revoke-user-session`

### Client Side

```ts
const { data, error } = await authClient.admin.revokeUserSession({
    sessionToken: "session_token_here", // required, The session token which you want to revoke.
});
```

### Server Side

```ts
const data = await auth.api.revokeUserSession({
    body: {
        sessionToken: "session_token_here", // required, The session token which you want to revoke.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type revokeUserSession = {
    /**
     * The session token which you want to revoke. 
     */
    sessionToken: string = "session_token_here"
}
```

### Revoke All Sessions for a User [#revoke-all-sessions-for-a-user]

Revokes all sessions for a user.

**Endpoint:** `POST /admin/revoke-user-sessions`

### Client Side

```ts
const { data, error } = await authClient.admin.revokeUserSessions({
    userId: "user-id", // required, The user id which you want to revoke all sessions for.
});
```

### Server Side

```ts
const data = await auth.api.revokeUserSessions({
    body: {
        userId: "user-id", // required, The user id which you want to revoke all sessions for.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type revokeUserSessions = {
    /**
     * The user id which you want to revoke all sessions for. 
     */
    userId: string = "user-id"
}
```

### Impersonate User [#impersonate-user]

This feature allows an admin to create a session that mimics the specified user. The session will remain active until either the browser session ends or it reaches 1 hour. You can change this duration by setting the `impersonationSessionDuration` option.

**Endpoint:** `POST /admin/impersonate-user`

### Client Side

```ts
const { data, error } = await authClient.admin.impersonateUser({
    userId: "user-id", // required, The user id which you want to impersonate.
});
```

### Server Side

```ts
const data = await auth.api.impersonateUser({
    body: {
        userId: "user-id", // required, The user id which you want to impersonate.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type impersonateUser = {
    /**
     * The user id which you want to impersonate. 
     */
    userId: string = "user-id"
}
```

By default, admins cannot impersonate other admin users. To allow this, grant the `impersonate-admins` permission to a role:

```ts title="auth.ts"
const superAdmin = ac.newRole({
  ...adminAc.statements,
  user: ["impersonate-admins", ...adminAc.statements.user],
});
```

<Callout type="info">
  The legacy `allowImpersonatingAdmins` option is still supported, but is deprecated and will be removed in a future version.
</Callout>

### Stop Impersonating User [#stop-impersonating-user]

To stop impersonating a user and continue with the admin account, you can use `stopImpersonating`

**Endpoint:** `POST /admin/stop-impersonating`

### Client Side

```ts
await authClient.admin.stopImpersonating();
```

### Server Side

```ts
await auth.api.stopImpersonating({
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type stopImpersonating = {
}
```

### Remove User [#remove-user]

Hard deletes a user from the database.

**Endpoint:** `POST /admin/remove-user`

### Client Side

```ts
const { data: deletedUser, error } = await authClient.admin.removeUser({
    userId: "user-id", // required, The user id which you want to remove.
});
```

### Server Side

```ts
const deletedUser = await auth.api.removeUser({
    body: {
        userId: "user-id", // required, The user id which you want to remove.
    },
    // This endpoint requires session cookies.
    headers: await headers(),
});
```

### Type Definition

```ts
type removeUser = {
    /**
     * The user id which you want to remove. 
     */
    userId: string = "user-id"
}
```

## Access Control [#access-control]

The admin plugin offers a highly flexible access control system, allowing you to manage user permissions based on their role. You can define custom permission sets to fit your needs.

### Roles [#roles]

By default, there are two roles:

`admin`: Users with the admin role have full control over other users.

`user`: Users with the user role have no control over other users.

<Callout>
  A user can have multiple roles. Multiple roles are stored as string separated by comma (",").
</Callout>

### Permissions [#permissions]

By default, there are two resources with the following permissions.

**user**:
`create` `list` `set-role` `ban` `impersonate` `impersonate-admins` `delete` `set-password` `set-email` `set-phone` `get` `update`

**session**:
`list` `revoke` `delete`

Users with the admin role have full control over all the resources and actions. Users with the user role have no control over any of those actions.

### Custom Permissions [#custom-permissions]

The plugin provides an easy way to define your own set of permissions for each role.

<Steps>
  <Step>
    #### Create Access Control [#create-access-control]

    You first need to create an access controller by calling the `createAccessControl` function and passing the statement object. The statement object should have the resource name as the key and the array of actions as the value.

    ```ts title="permissions.ts"
    import { createAccessControl } from "better-auth/plugins/access";

    /**
     * make sure to use `as const` so typescript can infer the type correctly
     */
    const statement = { // [!code highlight]
        project: ["create", "share", "update", "delete"], // [!code highlight]
    } as const; // [!code highlight]

    const ac = createAccessControl(statement); // [!code highlight]
    ```

    <Callout type="warning">
      To keep bundle sizes small, make sure to import from `better-auth/plugins/access` instead of `better-auth/plugins`.
    </Callout>
  </Step>

  <Step>
    #### Create Roles [#create-roles]

    Once you have created the access controller you can create roles with the permissions you have defined.

    ```ts title="permissions.ts"
    import { createAccessControl } from "better-auth/plugins/access";

    export const statement = {
        project: ["create", "share", "update", "delete"], // <-- Permissions available for created roles
    } as const;

    export const ac = createAccessControl(statement);

    export const user = ac.newRole({ // [!code highlight]
        project: ["create"], // [!code highlight]
    }); // [!code highlight]

    export const admin = ac.newRole({ // [!code highlight]
        project: ["create", "update"], // [!code highlight]
    }); // [!code highlight]

    export const myCustomRole = ac.newRole({ // [!code highlight]
        project: ["create", "update", "delete"], // [!code highlight]
        user: ["ban"], // [!code highlight]
    }); // [!code highlight]
    ```

    When you create custom roles for existing roles, the predefined permissions for those roles will be overridden. To add the existing permissions to the custom role, you need to import `defaultStatements` and merge it with your new statement, plus merge the roles' permissions set with the default roles.

    ```ts title="permissions.ts"
    import { createAccessControl } from "better-auth/plugins/access";
    import { defaultStatements, adminAc } from "better-auth/plugins/admin/access";

    const statement = {
        ...defaultStatements, // [!code highlight]
        project: ["create", "share", "update", "delete"],
    } as const;

    const ac = createAccessControl(statement);

    const admin = ac.newRole({
        project: ["create", "update"],
        ...adminAc.statements, // [!code highlight]
    });
    ```
  </Step>

  <Step>
    #### Pass Roles to the Plugin [#pass-roles-to-the-plugin]

    Once you have created the roles you can pass them to the admin plugin both on the client and the server.

    ```ts title="auth.ts"
    import { betterAuth } from "better-auth"
    import { admin as adminPlugin } from "better-auth/plugins"
    import { ac, admin, user } from "@/auth/permissions"

    export const auth = betterAuth({
        plugins: [
            adminPlugin({
                ac,
                roles: {
                    admin,
                    user,
                    myCustomRole
                }
            }),
        ],
    });
    ```

    You also need to pass the access controller and the roles to the client plugin.

    ```ts title="auth-client.ts"
    import { createAuthClient } from "better-auth/client"
    import { adminClient } from "better-auth/client/plugins"
    import { ac, admin, user, myCustomRole } from "@/auth/permissions"

    export const client = createAuthClient({
        plugins: [
            adminClient({
                ac,
                roles: {
                    admin,
                    user,
                    myCustomRole
                }
            })
        ]
    })
    ```
  </Step>
</Steps>

### Access Control Usage [#access-control-usage]

**Has Permission**:

To check a user's permissions, you can use the `hasPermission` function provided by the client.

**Endpoint:** `POST /admin/has-permission`

### Client Side

```ts
const { data, error } = await authClient.admin.hasPermission({
    userId: "user-id", // The user id which you want to check the permissions for.
    permission: { "project": ["create", "update"] } /* Must use this, or permissions */, // Optionally check if a single permission is granted. Must use this, or permissions.
    permissions, // Optionally check if multiple permissions are granted. Must use this, or permission.
});
```

### Server Side

```ts
const data = await auth.api.userHasPermission({
    body: {
        userId: "user-id", // The user id which you want to check the permissions for.
        role: "admin", // server-only, Check role permissions.
        permission: { "project": ["create", "update"] } /* Must use this, or permissions */, // Optionally check if a single permission is granted. Must use this, or permissions.
        permissions, // Optionally check if multiple permissions are granted. Must use this, or permission.
    },
});
```

### Type Definition

```ts
type userHasPermission = {
    /**
     * The user id which you want to check the permissions for. 
     */
    userId?: string = "user-id"
    /**
     * Check role permissions.
     * @serverOnly
     */
    role?: string = "admin"
    /**
     * Optionally check if a single permission is granted. Must use this, or permissions. 
     */
    permission?: Record<string, string[]> = { "project": ["create", "update"] } /* Must use this, or permissions */,
    /**
     * Optionally check if multiple permissions are granted. Must use this, or permission. 
     */
    permissions?: Record<string, string[]>
}
```

Example usage:

```ts
import { authClient } from "@/lib/auth-client";

const canCreateProject = await authClient.admin.hasPermission({
  permissions: {
    project: ["create"],
  },
});

// You can also check multiple resource permissions at the same time
const canCreateProjectAndCreateSale = await authClient.admin.hasPermission({
  permissions: {
    project: ["create"],
    sale: ["create"]
  },
});
```

If you want to check a user's permissions server-side, you can use the `userHasPermission` action provided by the `api` to check the user's permissions.

```ts title="permission.ts"
import { auth } from "@/lib/auth"

await auth.api.userHasPermission({
  body: {
    userId: 'id', //the user id
    permissions: {
      project: ["create"], // This must match the structure in your access control
    },
  },
});

// You can also just pass the role directly
await auth.api.userHasPermission({
  body: {
   role: "admin",
    permissions: {
      project: ["create"], // This must match the structure in your access control
    },
  },
});

// You can also check multiple resource permissions at the same time
await auth.api.userHasPermission({
  body: {
   role: "admin",
    permissions: {
      project: ["create"], // This must match the structure in your access control
      sale: ["create"]
    },
  },
});
```

**Check Role Permission**:

Use the `checkRolePermission` function on the client side to verify whether a given **role** has a specific **permission**. This is helpful after defining roles and their permissions, as it allows you to perform permission checks without needing to contact the server.

Note that this function does **not** check the permissions of the currently logged-in user directly. Instead, it checks what permissions are assigned to a specified role. The function is synchronous, so you don't need to use `await` when calling it.

```ts
import { authClient } from "@/lib/auth-client";

const canCreateProject = authClient.admin.checkRolePermission({
  permissions: {
    user: ["delete"],
  },
  role: "admin",
});

// You can also check multiple resource permissions at the same time
const canDeleteUserAndRevokeSession = authClient.admin.checkRolePermission({
  permissions: {
    user: ["delete"],
    session: ["revoke"]
  },
  role: "admin",
});
```

## Schema [#schema]

This plugin adds the following fields to the `user` table:



<DatabaseTable name="user" fields="adminUserTableFields" />

And adds one field in the `session` table:



<DatabaseTable name="session" fields="adminSessionTableFields" />

### Email Enumeration Protection [#email-enumeration-protection]

If you use [email enumeration protection](/docs/authentication/email-password#email-enumeration-protection) (`requireEmailVerification` or `autoSignIn: false`), you need to configure `customSyntheticUser` to include the admin plugin fields in the fake sign-up response:

```ts title="auth.ts"
export const auth = betterAuth({
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
      ...coreFields,
      // Admin plugin fields (in schema order)
      role: "user", // or your configured defaultRole
      banned: false,
      banReason: null,
      banExpires: null,
      ...additionalFields,
      id,
    }),
  },
  plugins: [admin()],
});
```

## Options [#options]

### Default Role [#default-role]

The default role for a user. Defaults to `user`.

```ts title="auth.ts"
admin({
  defaultRole: "regular",
});
```

### Admin Roles [#admin-roles]

Specifies which roles are considered admin roles. Defaults to `["admin"]`. Custom roles (for example, `superadmin`) must be defined in custom access control.

```ts title="auth.ts"
admin({
  // Requires custom access control with `superadmin` defined in `roles`
  adminRoles: ["admin", "superadmin"],
});
```

<Callout type="warning">
  **Note:** The `adminRoles` option is **not required** when using custom access control (via `ac` and `roles`). When you define custom roles with specific permissions, those roles will have exactly the permissions you grant them through the access control system.

  **Warning:** When **not** using custom access control, only `admin` and `user` exist as valid roles. Any role that isn't in the `adminRoles` list will **not** be able to perform admin operations.
</Callout>

### Admin userIds [#admin-userids]

You can pass an array of userIds that should be considered as admin. Default to `[]`

```ts title="auth.ts"
admin({
    adminUserIds: ["user_id_1", "user_id_2"]
})
```

If a user is in the `adminUserIds` list, they will be able to perform any admin operation.

### impersonationSessionDuration [#impersonationsessionduration]

The duration of the impersonation session in seconds. Defaults to 1 hour.

```ts title="auth.ts"
admin({
  impersonationSessionDuration: 60 * 60 * 24, // 1 day
});
```

### Default Ban Reason [#default-ban-reason]

The default ban reason for a user created by the admin. Defaults to `No reason`.

```ts title="auth.ts"
admin({
  defaultBanReason: "Spamming",
});
```

### Default Ban Expires In [#default-ban-expires-in]

The default ban expires in for a user created by the admin in seconds. Defaults to `undefined` (meaning the ban never expires).

```ts title="auth.ts"
admin({
  defaultBanExpiresIn: 60 * 60 * 24, // 1 day
});
```

### bannedUserMessage [#bannedusermessage]

The message to show when a banned user tries to sign in. Defaults to "You have been banned from this application. Please contact support if you believe this is an error."

You can also pass a synchronous or asynchronous function that receives the banned user and returns the message.

```ts title="auth.ts"
admin({
  bannedUserMessage: "Custom banned user message",
});
```

```ts title="auth.ts"
admin({
  bannedUserMessage: (user) => {
    return user.banReason
      ? `You have been banned. Reason: ${user.banReason}`
      : "You have been banned.";
  },
});
```

# Whatsapp Verification 


# Phone Number (/docs/plugins/phone-number)

Phone number plugin



The phone number plugin extends the authentication system by allowing users to sign in and sign up using their phone number. It includes OTP (One-Time Password) functionality to verify phone numbers.

## Installation [#installation]

<Steps>
  <Step>
    ### Add Plugin to the server [#add-plugin-to-the-server]

    ```ts title="auth.ts"
    import { betterAuth } from "better-auth"
    import { phoneNumber } from "better-auth/plugins" // [!code highlight]

    const auth = betterAuth({
        plugins: [ 
            phoneNumber({  // [!code highlight]
                sendOTP: ({ phoneNumber, code }, ctx) => { // [!code highlight]
                    // Implement sending OTP code via SMS // [!code highlight]
                } // [!code highlight]
            }) // [!code highlight]
        ] 
    })
    ```
  </Step>

  <Step>
    ### Migrate the database [#migrate-the-database]

    Run the migration or generate the schema to add the necessary fields and tables to the database.

    <Tabs items="[&#x22;migrate&#x22;, &#x22;generate&#x22;]">
      <Tab value="migrate">
        <CodeBlockTabs defaultValue="npm" groupId="persist-install">
          <CodeBlockTabsList>
            <CodeBlockTabsTrigger value="npm">
              npm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="pnpm">
              pnpm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="yarn">
              yarn
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="bun">
              bun
            </CodeBlockTabsTrigger>
          </CodeBlockTabsList>

          <CodeBlockTab value="npm">
            ```bash
            npx auth migrate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="pnpm">
            ```bash
            pnpm dlx auth migrate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="yarn">
            ```bash
            yarn dlx auth migrate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="bun">
            ```bash
            bun x auth migrate
            ```
          </CodeBlockTab>
        </CodeBlockTabs>
      </Tab>

      <Tab value="generate">
        <CodeBlockTabs defaultValue="npm" groupId="persist-install">
          <CodeBlockTabsList>
            <CodeBlockTabsTrigger value="npm">
              npm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="pnpm">
              pnpm
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="yarn">
              yarn
            </CodeBlockTabsTrigger>

            <CodeBlockTabsTrigger value="bun">
              bun
            </CodeBlockTabsTrigger>
          </CodeBlockTabsList>

          <CodeBlockTab value="npm">
            ```bash
            npx auth generate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="pnpm">
            ```bash
            pnpm dlx auth generate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="yarn">
            ```bash
            yarn dlx auth generate
            ```
          </CodeBlockTab>

          <CodeBlockTab value="bun">
            ```bash
            bun x auth generate
            ```
          </CodeBlockTab>
        </CodeBlockTabs>
      </Tab>
    </Tabs>

    See the [Schema](#schema) section to add the fields manually.
  </Step>

  <Step>
    ### Add the client plugin [#add-the-client-plugin]

    ```ts title="auth-client.ts"
    import { createAuthClient } from "better-auth/client"
    import { phoneNumberClient } from "better-auth/client/plugins" // [!code highlight]

    const authClient = createAuthClient({
        plugins: [
            phoneNumberClient() // [!code highlight]
        ]
    })
    ```
  </Step>
</Steps>

## Usage [#usage]

### Send OTP for Verification [#send-otp-for-verification]

To send an OTP to a user's phone number for verification, you can use the `sendVerificationCode` endpoint.

**Endpoint:** `POST /phone-number/send-otp`

### Client Side

```ts
const { data, error } = await authClient.phoneNumber.sendOtp({
    phoneNumber: "+1234567890", // required, Phone number to send OTP.
});
```

### Server Side

```ts
const data = await auth.api.sendPhoneNumberOTP({
    body: {
        phoneNumber: "+1234567890", // required, Phone number to send OTP.
    },
});
```

### Type Definition

```ts
type sendPhoneNumberOTP = {
    /**
     * Phone number to send OTP. 
     */
    phoneNumber: string = "+1234567890"
}
```

### Verify Phone Number [#verify-phone-number]

After the OTP is sent, users can verify their phone number by providing the code.

**Endpoint:** `POST /phone-number/verify`

### Client Side

```ts
const { data, error } = await authClient.phoneNumber.verify({
    phoneNumber: "+1234567890", // required, Phone number to verify.
    code: "123456", // required, OTP code.
    disableSession: false, // Disable session creation after verification.
    updatePhoneNumber: false, // Update the phone number of an existing logged-in user. Requires an active session.
});
```

### Server Side

```ts
const data = await auth.api.verifyPhoneNumber({
    body: {
        phoneNumber: "+1234567890", // required, Phone number to verify.
        code: "123456", // required, OTP code.
        disableSession: false, // Disable session creation after verification.
        updatePhoneNumber: false, // Update the phone number of an existing logged-in user. Requires an active session.
    },
});
```

### Type Definition

```ts
type verifyPhoneNumber = {
    /**
     * Phone number to verify.
     */
    phoneNumber: string = "+1234567890"
    /**
     * OTP code.
     */
    code: string = "123456"
    /**
     * Disable session creation after verification.
     */
    disableSession?: boolean = false
    /**
     * Update the phone number of an existing logged-in user.
     * Requires an active session.
     */
    updatePhoneNumber?: boolean = false
}
```

### Consume an OTP on the Server [#consume-an-otp-on-the-server]

For custom sign-up or account-linking flows, consume an OTP without creating or
updating a user or session. This server-only API is exposed through `auth.api`;
it does not register an HTTP route or generate an `authClient` method.

```ts title="auth.ts"
const result = await auth.api.consumePhoneNumberOTP({
    body: {
        phoneNumber: "+1234567890",
        code: "123456"
    }
})
```

This method uses the same validation and consumption behavior as
`verifyPhoneNumber`; it does not introduce a stronger concurrency guarantee.
If your server flow can receive parallel redemption attempts and requires
strict single-use acceptance, configure [`verifyOTP`](#verifyotp) with a
provider that atomically consumes accepted codes.

Call this method inside the server-side flow that uses the verification result;
it does not return a session or reusable proof of verification. Validate any
inputs that do not depend on successful OTP verification first. If you expose
this capability through your own public endpoint, apply rate limiting and
appropriate abuse protection there.

### Allow Sign-Up with Phone Number [#allow-sign-up-with-phone-number]

To allow users to sign up using their phone number, you can pass `signUpOnVerification` option to your plugin configuration. It requires you to pass `getTempEmail` function to generate a temporary email for the user.

```ts title="auth.ts"
import { betterAuth } from "better-auth";
import { phoneNumber } from "better-auth/plugins"

export const auth = betterAuth({
    plugins: [
        phoneNumber({
            sendOTP: ({ phoneNumber, code }, ctx) => {
                // Implement sending OTP code via SMS
            },
            signUpOnVerification: {
                getTempEmail: (phoneNumber) => {
                    return `${phoneNumber}@my-site.com`
                },
                //optionally, you can also pass `getTempName` function to generate a temporary name for the user
                getTempName: (phoneNumber) => {
                    return phoneNumber //by default, it will use the phone number as the name
                }
            }
        })
    ]
})
```

<Callout>
  We highly recommend not awaiting the `sendOTP` function. If you await it, it'll slow down the request and could cause timing attacks. For serverless platforms, you can use `waitUntil` to ensure the OTP is sent.
</Callout>

If you have additional required fields in your user schema, you can pass them in the verify request body:

```ts title="auth-client.ts"
await authClient.phoneNumber.verify({
    phoneNumber: "+1234567890",
    code: "123456",
    customField: "custom-value", // additional field [!code highlight]
})
```

### Sign In with Phone Number [#sign-in-with-phone-number]

In addition to signing in a user using send-verify flow, you can also use phone number as an identifier and sign in a user using phone number and password.

<Callout type="warn">
  To sign in with a phone number and password, the user must have a corresponding record in the `account` table with the `providerId` set specifically to `"credential"`. If you are migrating from another auth provider or seeding users manually, ensure this record exists.
</Callout>

**Endpoint:** `POST /sign-in/phone-number`

### Client Side

```ts
const { data, error } = await authClient.signIn.phoneNumber({
    phoneNumber: "+1234567890", // required, Phone number to sign in.
    password, // required, Password to use for sign in.
    rememberMe: true, // Remember the session.
});
```

### Server Side

```ts
const data = await auth.api.signInPhoneNumber({
    body: {
        phoneNumber: "+1234567890", // required, Phone number to sign in.
        password, // required, Password to use for sign in.
        rememberMe: true, // Remember the session.
    },
});
```

### Type Definition

```ts
type signInPhoneNumber = {
    /**
     * Phone number to sign in. 
     */
    phoneNumber: string = "+1234567890"
    /**
     * Password to use for sign in. 
     */
    password: string
    /**
     * Remember the session. 
     */
    rememberMe?: boolean = true
}
```

### Update Phone Number [#update-phone-number]

Already logged-in users can change their phone number to a new one. First, send an OTP to the new phone number:

```ts
import { authClient } from "@/lib/auth-client";

await authClient.phoneNumber.sendOtp({
    phoneNumber: "+1234567890" // New phone number // [!code highlight]
})
```

Then verify the new phone number with `updatePhoneNumber: true`:

```ts
import { authClient } from "@/lib/auth-client";

const isVerified = await authClient.phoneNumber.verify({
    phoneNumber: "+1234567890",
    code: "123456",
    updatePhoneNumber: true // [!code highlight]
})
```

### Remove Phone Number [#remove-phone-number]

Logged-in users can release their phone number by passing `null` to `updateUser`. The plugin atomically clears the phone number and resets the verified flag, freeing the number so another account can claim it through the standard verification flow.

```ts
import { authClient } from "@/lib/auth-client";

await authClient.updateUser({
    phoneNumber: null // [!code highlight]
})
```

For security, a phone number is only set by verifying it. Non-null updates through `updateUser` and a `phoneNumber` sent to a sign-up or sign-in route are rejected, and a number mapped from a social profile is not stored, including on account linking. Changing to a different phone number always requires OTP verification via `verify` with `updatePhoneNumber: true`.

### Disable Session Creation [#disable-session-creation]

By default, the plugin creates a session for the user after verifying the phone number. You can disable this behavior by passing `disableSession: true` to the `verify` method.

```ts
import { authClient } from "@/lib/auth-client";

const isVerified = await authClient.phoneNumber.verify({
    phoneNumber: "+1234567890",
    code: "123456",
    disableSession: true // [!code highlight]
})
```

### Request Password Reset [#request-password-reset]

To initiate a request password reset flow using `phoneNumber`, you can start by calling `requestPasswordReset` on the client to send an OTP code to the user's phone number.

**Endpoint:** `POST /phone-number/request-password-reset`

### Client Side

```ts
const { data, error } = await authClient.phoneNumber.requestPasswordReset({
    phoneNumber: "+1234567890", // required, The phone number which is associated with the user.
});
```

### Server Side

```ts
const data = await auth.api.requestPasswordResetPhoneNumber({
    body: {
        phoneNumber: "+1234567890", // required, The phone number which is associated with the user.
    },
});
```

### Type Definition

```ts
type requestPasswordResetPhoneNumber = {
    /**
     * The phone number which is associated with the user. 
     */
    phoneNumber: string = "+1234567890"
}
```

Then, you can reset the password by calling `resetPassword` on the client with the OTP code and the new password.

**Endpoint:** `POST /phone-number/reset-password`

### Client Side

```ts
const { data, error } = await authClient.phoneNumber.resetPassword({
    otp: "123456", // required, The one time password to reset the password.
    phoneNumber: "+1234567890", // required, The phone number to the account which intends to reset the password for.
    newPassword: "new-and-secure-password", // required, The new password.
});
```

### Server Side

```ts
const data = await auth.api.resetPasswordPhoneNumber({
    body: {
        otp: "123456", // required, The one time password to reset the password.
        phoneNumber: "+1234567890", // required, The phone number to the account which intends to reset the password for.
        newPassword: "new-and-secure-password", // required, The new password.
    },
});
```

### Type Definition

```ts
type resetPasswordPhoneNumber = {
    /**
     * The one time password to reset the password. 
     */
    otp: string = "123456"
    /**
     * The phone number to the account which intends to reset the password for. 
     */
    phoneNumber: string = "+1234567890"
    /**
     * The new password. 
     */
    newPassword: string = "new-and-secure-password"
}
```

If the new password is rejected, the user can try again with the same OTP. If the reset fails after that, they may need a new one. See [Failed Password Resets](/docs/authentication/email-password#failed-password-resets).

With a custom [`verifyOTP`](#verifyotp), your provider usually spends the code when it checks it. If the reset fails after that for any reason, the user needs a new code.

## Options [#options]

### `otpLength` [#otplength]

The length of the OTP code to be generated. Default is `6`.

### `sendOTP` [#sendotp]

A function that sends the OTP code to the user's phone number. It takes the phone number and the OTP code as arguments.

### `expiresIn` [#expiresin]

The time in seconds after which the OTP code expires. Default is `300` seconds.

### `callbackOnVerification` [#callbackonverification]

A function that is called after the phone number is verified. It takes the phone number and the user object as the first argument and a request object as the second argument.

```ts
import { betterAuth } from "better-auth";
import { phoneNumber } from "better-auth/plugins"

export const auth = betterAuth({
    plugins: [
        phoneNumber({
            sendOTP: ({ phoneNumber, code }, ctx) => {
                // Implement sending OTP code via SMS
            },
            callbackOnVerification: async ({ phoneNumber, user }, ctx) => { // [!code highlight]
                // Implement callback after phone number verification // [!code highlight]
            } // [!code highlight]
        })
    ]
})
```

### `sendPasswordResetOTP` [#sendpasswordresetotp]

A function that sends the OTP code to the user's phone number for password reset. It takes the phone number and the OTP code as arguments.

### `phoneNumberValidator` [#phonenumbervalidator]

A custom function to validate the phone number. It takes the phone number as an argument and returns a boolean indicating whether the phone number is valid.

### `verifyOTP` [#verifyotp]

A custom function to verify the OTP code. When provided, this function will be used instead of the default internal verification logic. This is useful when you want to integrate with external SMS providers that handle OTP verification (e.g., Twilio Verify, AWS SNS). The function takes an object with `phoneNumber` and `code` properties and a request object, and returns a boolean or a promise that resolves to a boolean indicating whether the OTP is valid.

The function checks the codes for phone number verification, [`consumePhoneNumberOTP`](#consume-an-otp-on-the-server), and [password reset](#request-password-reset). If `sendPasswordResetOTP` sends the code Better Auth generates rather than a code from your provider, `verifyOTP` must accept that code too.

```ts
import { betterAuth } from "better-auth";
import { phoneNumber } from "better-auth/plugins"

export const auth = betterAuth({
    plugins: [
        phoneNumber({
            sendOTP: ({ phoneNumber, code }, ctx) => {
                // Send OTP via your SMS provider
            },
            verifyOTP: async ({ phoneNumber, code }, ctx) => { // [!code highlight]
                // Verify OTP with your desired logic (e.g., Twilio Verify) // [!code highlight]
                // This is just an example, not a real implementation. // [!code highlight]
                const isValid = await twilioClient.verify // [!code highlight]
                    .services('YOUR_SERVICE_SID') // [!code highlight]
                    .verificationChecks // [!code highlight]
                    .create({ to: phoneNumber, code }); // [!code highlight]
                return isValid.status === 'approved'; // [!code highlight]
            } // [!code highlight]
        })
    ]
})
```

<Callout type="warn">
  When using this option, ensure that proper validation is implemented, as it overrides our internal verification logic.
</Callout>

### `signUpOnVerification` [#signuponverification]

An object with the following properties:

* `getTempEmail`: A function that generates a temporary email for the user. It takes the phone number as an argument and returns the temporary email.
* `getTempName`: A function that generates a temporary name for the user. It takes the phone number as an argument and returns the temporary name.

### `requireVerification` [#requireverification]

When enabled, users cannot sign in with their phone number until it has been verified. If an unverified user attempts to sign in, the server will respond with a 401 error (PHONE\_NUMBER\_NOT\_VERIFIED) and automatically trigger an OTP send to start the verification process.

Password reset also needs a verified number. No reset code is sent to an unverified number, and `resetPassword` returns a 400 error (PHONE\_NUMBER\_PENDING\_VERIFICATION) without adding or changing a password.

## Schema [#schema]

The plugin requires 2 fields to be added to the user table

### User Table [#user-table]



<DatabaseTable name="user" fields="phoneNumberUserTableFields" />

### OTP Verification Attempts [#otp-verification-attempts]

The phone number plugin includes a built-in protection against brute force attacks by limiting the number of verification attempts for each OTP code.

```typescript
phoneNumber({
  allowedAttempts: 3, // default is 3
  // ... other options
})
```

When a user exceeds the allowed number of verification attempts:

* The OTP code is automatically deleted
* Further verification attempts will return a 403 (Forbidden) status with "Too many attempts" message
* The user will need to request a new OTP code to continue

Example error response after exceeding attempts:

```json
{
  "error": {
    "status": 403,
    "message": "Too many attempts"
  }
}
```

<Callout type="warning">
  When receiving a 403 status, prompt the user to request a new OTP code
</Callout>

