---
name: project-stack-best-practices
description: Version-aware engineering rules for this project's Next.js, React, TypeScript, Prisma, PostgreSQL, Better Auth, shadcn/ui, Base UI, and Tailwind CSS stack. Use when creating, reviewing, refactoring, or debugging code in this repository.
---

# Project Stack Best Practices

## 1. Purpose and authority

This file is the project's consolidated coding-agent guide. Follow the installed package versions and the existing repository configuration rather than assuming examples from newer or older releases.

**Priority order**
1. Existing project code and configuration.
2. The installed package versions and lockfile.
3. Official documentation linked in this file.
4. These general rules.

Before using an API, prop, config option, or CLI flag, verify that it exists in the installed version. Do not invent APIs or silently upgrade dependencies.

## 2. Package versions detected from package.json

The uploaded `package.json` declares:

| Package | Declared version |
|---|---:|
| `next` | `16.3.5` |
| `react` | `19.2.8` |
| `react-dom` | `19.2.8` |
| `prisma` | `^7.10.0` |
| `@prisma/client` | `^7.10.0` |
| `@prisma/adapter-pg` | `^7.10.0` |
| `pg` | `^8.23.0` |
| `@base-ui/react` | `^1.8.0` |
| `shadcn` | `^4.21.0` |
| `tailwindcss` | `^4` |
| `@tailwindcss/postcss` | `^4` |
| `better-auth` | `^1.7.4` |
| `zod` | `^4.6.5` |
| `typescript` | `^5` |
| `motion` | `^13.2.0` |
| `next-themes` | `^0.4.6` |
| `@tabler/icons-react` | `^3.46.0` |
| `recharts` | `^3.11.1` |
| `@vercel/blob` | `^2.9.0` |
| `grammy` | `^1.46.0` |

**Version caveat:** a caret (`^`) is a semver range, not an exact installed version. The lockfile determines the actual resolved version. Check `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, or `bun.lock` before relying on a patch-level behavior. Do not claim every package is pinned to the listed number.

## 3. Next.js 16.3.5 + React 19.2.8

### App architecture
- Prefer the App Router conventions already used by the repository.
- Use React Server Components by default. Add `"use client"` only at the smallest boundary that needs state, effects, event handlers, browser APIs, or client-only libraries.
- Keep data access, secrets, authorization, and privileged operations on the server.
- Keep Client Components focused on interaction. Pass serializable data from Server Components where practical.
- Use layouts and route segments to share UI; use loading, error, and not-found conventions where appropriate.
- Use `next/link` for internal navigation and `next/image` for optimized images when appropriate.
- Use route handlers for HTTP endpoints. Keep request parsing, validation, authorization, and response handling explicit.
- Treat route parameters, search parameters, cookies, and headers as asynchronous APIs where required by Next.js 16. Await them; do not copy old synchronous examples without checking.
- Next.js 16 uses `proxy.ts` / `proxy` for the request interception convention formerly called middleware. Check the exact Next.js 16 docs before adding or migrating this file.
- Do not use Proxy as the only authorization boundary. Re-check authorization in the protected page, Server Action, route handler, or data-access function.

### Data fetching and caching
- Fetch data in Server Components when it does not need browser interaction.
- Avoid duplicate requests and N+1 database patterns. Batch queries and select only required fields.
- Be explicit about caching and revalidation. Do not assume old Next.js caching defaults.
- Do not cache personalized or permission-sensitive responses publicly.
- Use streaming and Suspense for genuinely independent or slow sections; avoid adding Suspense boundaries without a UX reason.

### Server Actions and security
- Treat every Server Action as a public-facing mutation endpoint.
- Validate all inputs on the server, authenticate the caller, and authorize the requested resource on every mutation.
- Never trust hidden form fields, client-supplied user IDs, role values, prices, balances, or ownership claims.
- Return safe, serializable results. Do not expose stack traces, secrets, tokens, or internal database errors to clients.
- Keep secrets in server-only modules and environment variables. Never prefix secrets with `NEXT_PUBLIC_`.
- Use `server-only` for modules that must never enter a client bundle when useful.

### Performance and quality
- Minimize client JavaScript and avoid making an entire page a Client Component for one interactive widget.
- Lazy-load heavy client-only components when it improves initial loading.
- Avoid unnecessary `useEffect` for values that can be derived during render or handled by server data fetching.
- Use stable keys in lists and avoid unnecessary state duplication.
- Test production builds, not only the development server.

Official references:
- https://nextjs.org/docs/app
- https://nextjs.org/docs/app/guides/production-checklist
- https://nextjs.org/docs/app/guides/upgrading/version-16

## 4. Prisma ORM 7.10 + PostgreSQL + pg adapter

### Prisma 7 requirements
- Use the `prisma` CLI, `@prisma/client`, and the matching PostgreSQL driver adapter already declared in the project.
- Prisma 7 requires a driver adapter for direct database connections. Use `PrismaPg` with `@prisma/adapter-pg` for this PostgreSQL stack.
- Keep the Prisma schema, Prisma config, generated-client output, and imports consistent with the actual repository. Do not assume the default generated-client import path.
- Prisma 7.10 may use `prisma7.config.ts`; inspect the existing config and CLI behavior before renaming or creating config files.
- Keep CLI datasource configuration in the Prisma config file and provide the runtime connection string to the adapter when creating the client.
- Do not create a new PrismaClient per request or per function call. Reuse a singleton in the server runtime.
- Do not call `$disconnect()` after every web request in a long-running or serverless warm runtime.

### Schema design
- Use singular PascalCase model names and camelCase field names.
- Model relationships explicitly and add indexes for common filters, sorting, joins, and foreign-key lookup paths.
- Use enums for stable, finite state sets; use strings or related tables when values are expected to change frequently.
- Add unique constraints for true business invariants (for example, external provider IDs or one-per-user relationships).
- Choose Decimal for money and exact financial values; do not use floating-point types for balances, prices, or accounting.
- Store timestamps consistently (normally UTC) and define deletion behavior intentionally.
- Use nullable fields only when absence is a valid domain state.
- Avoid storing derived values unless there is a clear consistency and audit strategy.
- Name constraints and indexes clearly when supported and useful.
- Use `@map` / `@@map` when the application naming convention should differ from existing database names.

### Query patterns
- Use `select` to return only fields the caller needs. Never return password hashes, private tokens, or internal secrets to UI code.
- Use `include` or batched `in` queries to avoid N+1 patterns.
- Use cursor pagination for large or continuously growing datasets; use offset pagination for small datasets where arbitrary page jumps are required.
- Wrap related writes in `$transaction` when they must succeed or fail together.
- Use atomic increments/decrements for concurrent counters and balances; avoid read-then-write race conditions.
- Enforce critical invariants in the database with unique constraints, foreign keys, and transactions—not only in UI validation.
- Prefer Prisma's typed query API. Use raw SQL only when needed, and parameterize all untrusted values. Never concatenate user input into SQL.
- Add indexes based on real query patterns; avoid indexing every column.

### Migrations and operations
- Development: use `prisma migrate dev` to create and apply migrations.
- Production: commit migration files and use `prisma migrate deploy`.
- Do not use `db push` as the normal production migration strategy.
- Review generated migration SQL before applying risky schema changes.
- Back up production data before destructive migrations. Use expand-and-contract migrations for changes that must preserve compatibility.
- Run `prisma generate` after schema changes when required by the project's scripts/workflow.

### Example PostgreSQL client pattern
Adapt the import path to the generator output configured in this repository:

```ts
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

Do not copy this blindly: verify the generated client path, module system, runtime, and existing singleton before editing.

Official references:
- https://www.prisma.io/docs/orm/v7/more/best-practices
- https://www.prisma.io/docs/v7/prisma-orm/add-to-existing-project/postgresql
- https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/database-drivers
- https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql

## 5. shadcn/ui 4.21 + Base UI

### Project-aware component use
- Read `components.json` before adding or modifying shadcn components.
- Respect the configured aliases, CSS file, style, icon library, RSC setting, and primitive base.
- Do not assume `lucide-react`; this package includes `@tabler/icons-react`. Use the project's configured icon library and existing icon conventions.
- Do not assume every shadcn component is installed. Check the source files in the project before importing.
- Prefer the project's existing components and patterns over generating duplicate components.
- Use the shadcn CLI with the repository's package manager and verify CLI flags against the installed CLI version.
- shadcn components are source code in the application. Review generated code and maintain it consistently with local conventions.
- Do not mix Radix-based and Base UI-based component APIs without an explicit reason.

### Base UI behavior and accessibility
- Base UI is headless and unstyled: own the visual styling while preserving its interaction and accessibility behavior.
- Use the documented component API for the installed `@base-ui/react` version. Check official docs before using unfamiliar props or compound component patterns.
- Preserve keyboard navigation, focus management, labels, accessible names, and appropriate ARIA semantics.
- Prefer the component's built-in state and event APIs over recreating complex menu, dialog, popover, select, or tooltip behavior manually.
- When composing with the `render` prop, custom components must forward refs and spread received props onto the underlying DOM element.
- Test dialogs, popovers, menus, and tooltips with keyboard-only navigation and focus return.
- Check portal stacking and clipping. Base UI popups use portals; follow the official setup guidance where the app's layout needs an isolated stacking context.
- Do not remove accessibility attributes or event handlers supplied by Base UI.

### UI composition
- Keep components small and reusable, but do not abstract one-off UI prematurely.
- Separate data/business logic from presentation where it improves maintainability.
- Use semantic HTML first; use a button for actions and a link for navigation.
- Include loading, empty, error, disabled, and success states for interactive workflows.
- Ensure forms have labels, clear validation messages, and keyboard-accessible controls.
- Prefer design tokens and shared variants over repeated arbitrary values.

Official references:
- https://ui.shadcn.com/docs
- https://ui.shadcn.com/docs/tailwind-v4
- https://base-ui.com/react/overview/about
- https://base-ui.com/react/overview/accessibility
- https://base-ui.com/react/handbook/composition
- https://base-ui.com/react/overview/quick-start

## 6. Tailwind CSS 4

- Use Tailwind v4's CSS-first configuration. Start with `@import "tailwindcss";`.
- Define design tokens with CSS theme variables and `@theme` / `@theme inline` as appropriate.
- Keep global theme variables in the existing global CSS file. Do not create a second competing design-token system.
- Do not blindly add a Tailwind v3 `tailwind.config.js` configuration; v4 has a different CSS-first model. Use legacy JS config only when the project intentionally loads it for a supported compatibility need.
- Use the installed `@tailwindcss/postcss` integration and inspect `postcss.config.*` before changing build configuration.
- Use responsive variants mobile-first and avoid unnecessary breakpoint overrides.
- Prefer reusable semantic component variants for repeated styles; avoid very long duplicated class strings.
- Use arbitrary values for genuine one-off needs, not as a substitute for a coherent design system.
- Keep contrast, focus-visible styles, reduced-motion preferences, and responsive behavior in mind.
- Avoid dynamic class construction that Tailwind's source scanner cannot detect. Use complete class names or explicit maps.
- Do not mix v3 directives/config examples into this v4 project without checking compatibility.

Official references:
- https://tailwindcss.com/docs
- https://tailwindcss.com/blog/tailwindcss-v4
- https://ui.shadcn.com/docs/tailwind-v4

## 7. Better Auth 1.7.4

- Follow the installed Better Auth version's official documentation; authentication APIs and options can change.
- Keep the auth instance in a server-only module and keep the client auth instance separate.
- For Next.js App Router, mount the handler at the catch-all auth route using the documented Next.js integration.
- Derive user/session types from Better Auth where possible instead of maintaining duplicate handwritten types.
- Never trust a client-provided user ID, role, email verification status, or session claims.
- Perform authorization on the server for every protected read and write. Authentication alone does not prove the user can access a particular resource.
- Use secure cookie settings appropriate to production HTTPS and the documented Better Auth defaults.
- Keep secrets and provider credentials in environment variables; never expose them to the browser.
- Use Proxy only for optimistic redirects if appropriate; enforce real authorization in the page, route handler, Server Action, or data layer.

Official reference:
- https://better-auth.com/docs/integrations/next

## 8. TypeScript, Zod, and validation

- Keep TypeScript strict and avoid `any`. Prefer `unknown` at untrusted boundaries and narrow it with validation.
- Infer types from schemas or library types instead of maintaining duplicate interfaces.
- Use Zod 4 APIs documented for the installed version. Do not paste Zod 3-only examples without checking compatibility.
- Validate all external input: forms, route params, query strings, webhooks, third-party API responses, and environment variables.
- Parse and validate on the server even if the client also validates for user experience.
- Return useful field-level validation errors without leaking internal details.
- Use discriminated unions for stateful workflows and exhaustive checks for important domain states.

## 9. Security, payments, and external services

- Treat every browser input, webhook payload, Telegram update, uploaded file, and third-party API response as untrusted.
- Verify webhook signatures using the provider's documented algorithm and compare signatures safely.
- Make payment/order operations idempotent. Record provider transaction identifiers and prevent duplicate fulfillment.
- Calculate prices, discounts, balances, and permissions on the server. Never accept the final amount from the client.
- Use database transactions for related order, payment, inventory, and balance changes.
- Store monetary values as Decimal or integer minor units according to the currency/provider contract.
- Apply rate limits and abuse controls to authentication, payment, and expensive endpoints.
- Restrict upload size and accepted content types; validate file metadata and never trust the filename.
- Log useful operational events, but redact credentials, session tokens, personal data, and payment secrets.
- Handle external API timeouts, retries, rate limits, and temporary failures. Use bounded retries with backoff; do not retry non-idempotent actions blindly.

## 10. React, Motion, charts, and icons

- Use React state for UI state and derive values rather than duplicating them.
- Clean up subscriptions, timers, and browser event listeners.
- Respect React's rendering model; do not mutate props or state.
- Use Motion only for meaningful transitions. Respect `prefers-reduced-motion` and avoid animating layout-heavy properties when a transform/opacity transition works.
- Use Recharts responsively and provide accessible labels/legends or an equivalent textual summary for important chart data.
- Import icons from `@tabler/icons-react` according to the project's existing conventions.

## 11. Required workflow for the coding agent

Before changing code:
1. Inspect the relevant files, `package.json`, lockfile, `tsconfig.json`, `next.config.*`, `postcss.config.*`, global CSS, `components.json`, Prisma schema/config, and existing patterns.
2. Identify the actual package manager and resolved versions.
3. Read the official documentation for any uncertain or version-sensitive API.
4. Make the smallest coherent change. Do not upgrade dependencies unless explicitly requested.
5. Preserve existing architecture and naming conventions.

After changing code:
1. Run the most relevant type check, lint, and tests available in the repository.
2. Run a production build when practical.
3. Review the diff for accidental dependency, generated-file, environment, or formatting changes.
4. Report what changed, what checks passed, and any checks that could not be run.
5. Never claim a command passed unless it was actually run.

## 12. Rules against outdated or fabricated guidance

- Do not use Next.js 14/15 examples as if they automatically apply to Next.js 16.
- Do not use Prisma 6 setup instructions for this Prisma 7 project.
- Do not omit the PostgreSQL driver adapter when constructing Prisma Client.
- Do not assume Tailwind v3 configuration in a Tailwind v4 project.
- Do not assume Radix primitives when the project is configured for Base UI.
- Do not invent component names, props, exports, CLI options, or undocumented behavior.
- If the installed version and current online documentation disagree, prioritize the installed version's compatible documentation and changelog.
- If uncertain, inspect the installed package types/source or ask before making a risky change.

## 13. Official documentation index

- Next.js App Router: https://nextjs.org/docs/app
- Next.js 16 upgrade guide: https://nextjs.org/docs/app/guides/upgrading/version-16
- Next.js production checklist: https://nextjs.org/docs/app/guides/production-checklist
- React: https://react.dev/
- Prisma ORM 7 best practices: https://www.prisma.io/docs/orm/v7/more/best-practices
- Prisma ORM 7 PostgreSQL setup: https://www.prisma.io/docs/v7/prisma-orm/add-to-existing-project/postgresql
- shadcn/ui: https://ui.shadcn.com/docs
- Base UI: https://base-ui.com/react
- Tailwind CSS: https://tailwindcss.com/docs
- Better Auth: https://better-auth.com/docs
- Zod: https://zod.dev/

---
Generated from the uploaded package.json. Re-check the lockfile and official versioned documentation when dependencies change.
