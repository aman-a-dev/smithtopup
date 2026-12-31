---
name: nextjs-16-app-router-best-practices
description: Version-aware Next.js App Router guidance for this project. Use when creating routes, layouts, Server and Client Components, data access, mutations, caching, metadata, Proxy, or deployment code.
---

# Next.js App Router Best Practices

## Project compatibility

- The project declares `next: 16.3.5`, `react: 19.2.8`, and `react-dom: 19.2.8`.
- `eslint-config-next` is declared as `16.3.5`.
- Check the lockfile and `npx next --version` for the exact installed version.
- Current online docs may describe a later Next.js 16 patch/minor. Verify version-sensitive behavior against the installed package types, changelog, and docs before using it.
- Follow the App Router structure already in the repository. Do not migrate routing architecture as part of an unrelated task.

## App Router structure

- Use `app/` route conventions: `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `route.ts`, and nested route segments as appropriate.
- Use route groups and private folders for organization without changing URL structure.
- Keep layouts focused on shared UI and persistent state.
- Use `Link` from `next/link` for internal navigation.
- Use `redirect`, `notFound`, and navigation APIs from `next/navigation` in the correct server/client context.
- Do not create duplicate route files that resolve to the same URL.
- Keep route handlers for HTTP endpoints and external integrations; do not use them as a default replacement for Server Actions or direct server data access.

## Server and Client Components

- Server Components are the default. Do not add `"use client"` unless the component needs state, effects, event handlers, browser APIs, or a client-only library.
- Keep the client boundary as low and narrow as possible.
- Fetch private data and access databases in Server Components or server-only modules.
- Never import secrets, database clients, or privileged modules into client code.
- Pass only serializable props across the Server/Client Component boundary.
- Use Client Components for interactive islands, not whole pages by default.
- Avoid unnecessary effects; derive values during render when possible.
- Use `server-only` to protect modules that must not enter the client bundle.

## Data fetching

- Prefer server-side data access close to the route or component that needs it.
- Next.js `fetch` behavior and caching defaults are version/configuration-sensitive. Do not assume old defaults; inspect current docs and explicitly choose caching/revalidation behavior.
- For ORM/database calls, enforce authentication and authorization in the data-access layer.
- Select only the fields needed by the UI. Avoid leaking private fields.
- Avoid N+1 queries; batch or join data where appropriate.
- Use Suspense and streaming for independently loadable content, not as decoration.
- Keep request-specific data out of shared caches.
- Do not cache personalized responses publicly.

## Caching and revalidation

- Inspect `next.config.*` to see whether Cache Components or other caching features are enabled.
- Use the caching model supported by this app's configuration; do not mix examples from different caching models.
- Make cache boundaries explicit for data that can safely be reused.
- Revalidate after successful mutations using the documented APIs and correct cache tags/paths.
- Never cache secrets, authorization decisions, or user-specific data in a shared cache.
- Test cache behavior in production mode; development behavior may differ.

## Mutations and Server Actions

- Treat every Server Action as a network-accessible endpoint.
- Validate all inputs on the server.
- Authenticate and authorize every operation; do not rely only on hiding buttons or protecting a page.
- Never trust client-supplied user IDs, role claims, price, balance, product eligibility, or ownership.
- Use database transactions for related writes.
- Make payment, order, webhook, and other retryable mutations idempotent.
- Return safe serializable values. Do not expose stack traces or internal errors.
- Revalidate affected data only after a successful mutation.
- Use Route Handlers when an HTTP contract is needed for third parties, webhooks, or non-Next clients.

## Route Handlers and Proxy

- Use Route Handlers for HTTP endpoints and external service integrations.
- Validate request bodies, query parameters, headers, and uploaded files.
- Apply authentication, authorization, rate limiting, and safe error handling.
- In Next.js 16, the request interception convention is `proxy.ts` / `proxy` (formerly Middleware). Verify the installed version's docs before migration.
- Use Proxy for request-level rewrites, redirects, headers, or optimistic checks—not slow data fetching or the sole authorization boundary.
- Re-check authorization in the protected server operation.

## Dynamic APIs and request data

- Check the installed Next.js 16 types and docs for asynchronous request APIs.
- Await `params`, `searchParams`, `cookies()`, and `headers()` where required by the installed version.
- Do not copy synchronous examples from older Next.js tutorials without verification.
- Validate and normalize route/query input before using it in database queries.

## Rendering, navigation, and performance

- Use `loading.tsx` or Suspense for meaningful loading boundaries.
- Use `error.tsx` for route-segment error recovery; remember client error boundaries have client requirements.
- Provide useful empty, error, and not-found states.
- Use `next/image` for image optimization where appropriate; configure remote image sources intentionally.
- Use `next/font` where appropriate to avoid unnecessary external font requests.
- Set metadata using the Metadata API; avoid hand-building duplicate title/description tags.
- Minimize client JavaScript and avoid shipping large dependencies to the browser unnecessarily.
- Use dynamic imports for heavy client-only features when they improve initial loading.
- Avoid layout shifts by reserving image/media dimensions.

## Security

- Keep secrets in server-only environment variables. Never expose them through `NEXT_PUBLIC_`.
- Validate and authorize at the data boundary, not just the UI.
- Protect Server Actions and Route Handlers against unauthorized access and abuse.
- Use secure cookies and HTTPS in production.
- Avoid logging tokens, session cookies, payment data, or unnecessary personal information.
- Restrict upload sizes and validate file contents, not just file extensions.
- Use parameterized database queries; never concatenate untrusted input into SQL.

## Required agent workflow

Before editing:
1. Inspect route tree, `next.config.*`, `tsconfig.json`, lint config, global CSS, and nearby patterns.
2. Check installed Next.js and React versions.
3. Determine server/client runtime and whether the route is dynamic, cached, or user-specific.
4. Read official docs for any version-sensitive API.

After editing:
1. Run lint, type checks, tests, and production build where available.
2. Test the route in production mode for caching and rendering behavior when relevant.
3. Check browser console and server logs.
4. Report exactly which checks were run.

## Official documentation

- App Router: https://nextjs.org/docs/app
- Project structure: https://nextjs.org/docs/app/getting-started/project-structure
- Layouts and pages: https://nextjs.org/docs/app/getting-started/layouts-and-pages
- Server and Client Components: https://nextjs.org/docs/app/getting-started/server-and-client-components
- Fetching data: https://nextjs.org/docs/app/getting-started/fetching-data
- Mutating data: https://nextjs.org/docs/app/getting-started/mutating-data
- Caching: https://nextjs.org/docs/app/getting-started/caching
- Revalidating: https://nextjs.org/docs/app/getting-started/revalidating
- Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- Proxy (Next.js 16): https://nextjs.org/docs/app/getting-started/proxy
- Production checklist: https://nextjs.org/docs/app/guides/production-checklist
