---
name: typescript-project-best-practices
description: Type-safe TypeScript engineering rules for this repository. Use when writing, reviewing, refactoring, or debugging TypeScript, TSX, types, configuration, or JavaScript interoperability.
---

# TypeScript Best Practices

## Project compatibility

- This project declares `typescript: ^5`. That means TypeScript 5.x within the semver range, not one exact compiler patch.
- Before using a feature or compiler option, inspect the lockfile and run `npx tsc --version`.
- Read the project's `tsconfig.json`; do not replace its settings with a generic template.
- Use the TypeScript documentation matching the installed compiler major/minor where possible. If live docs describe a newer compiler feature, verify support before using it.
- Do not add dependencies or change compiler settings without a reason.

## Core type-system rules

1. Prefer inference when the type is obvious from the initializer or function context. Add annotations at public boundaries and where inference becomes unclear.
2. Prefer `unknown` over `any` for untrusted data. Narrow `unknown` with runtime checks or schema validation before use.
3. Avoid `any`, non-null assertions (`!`), and broad type assertions (`as X`). When unavoidable, isolate them and explain why.
4. Use `satisfies` to validate object shapes while preserving useful literal inference.
5. Use `as const` for immutable literal data when it improves type precision; do not use it as a substitute for a proper domain model.
6. Model optionality accurately. `property?: T` means the property may be absent; `property: T | null` means it is present but may explicitly be null.
7. Prefer `type` for unions/intersections and `interface` for extensible object contracts when that distinction helps readability. Do not create duplicate aliases for the same shape.
8. Use discriminated unions for finite states and workflows instead of unrelated booleans or loosely typed string flags.
9. Use `never` and exhaustive switch checks for important state machines.
10. Avoid enums when literal unions or `as const` objects fit the project's conventions better.

## Functions and API design

- Type parameters, return values, and errors should communicate the contract clearly.
- Prefer narrow parameter types over `object`, `{}`, or `Function`.
- Use function overloads only when they materially improve call-site inference; otherwise use unions or generics.
- Use generics when a function preserves a relationship between input and output types, not merely to make code look advanced.
- Use `readonly` for data that should not be mutated through a given reference.
- Prefer immutable transformations and avoid mutating caller-owned objects.
- Use `Promise<T>` explicitly for exported async APIs when it clarifies the contract.
- Do not type every callback manually if contextual typing already infers it correctly.

## Narrowing and runtime validation

- Narrow with `typeof`, `in`, `instanceof`, equality checks, user-defined type guards, and discriminant fields.
- Remember TypeScript types disappear at runtime. Never treat a type annotation or assertion as validation.
- Validate HTTP bodies, query parameters, form submissions, environment variables, webhooks, local storage, and third-party API responses at runtime.
- Use the repository's Zod 4 dependency for runtime schemas where appropriate. Infer static types from schemas (`z.infer<typeof schema>`) rather than maintaining duplicate definitions.
- Keep validation close to the trust boundary. Validate on the server even when the client also validates for UX.
- Do not trust client-provided roles, prices, balances, ownership, or user IDs.

## Modules and imports

- Follow the existing module system and path aliases.
- For Next.js applications bundled by Next.js, use the project's existing `module` and `moduleResolution` configuration; do not switch to NodeNext or Bundler resolution casually.
- Use `import type` for type-only imports when it improves clarity or is required by compiler settings.
- Avoid circular dependencies. Put shared domain types in a stable module that does not import application UI.
- Keep server-only code, secrets, and database modules out of client-importable modules.
- Avoid barrel exports that create circular imports or accidentally expose server-only modules to client code.
- Respect package `exports` maps. Do not import undocumented internal package paths.

## React and TSX

- Type component props with a clear named type when the shape is non-trivial or reused.
- Let React infer event types from JSX where possible. If annotating, use the appropriate React event type rather than `any`.
- Type `children` only when a component actually accepts children.
- Do not use `React.FC` automatically; follow the repository's established component convention.
- Use `ComponentProps`, `ComponentPropsWithoutRef`, or library-exported prop types to wrap native/library components when appropriate.
- Do not hand-roll ref types for third-party components without checking their current declarations.
- Avoid overly broad polymorphic component abstractions unless there is a concrete use case.
- Keep Server Component props serializable when crossing the Next.js server/client boundary.

## Compiler and quality settings

- Keep `strict` enabled unless the project has a documented reason not to.
- Avoid disabling checks such as `strictNullChecks`, `noImplicitAny`, or `noUncheckedIndexedAccess` just to silence errors.
- Consider `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` when introducing new code, but first assess compatibility with the existing codebase.
- Use `unknown` in catch clauses and narrow errors before reading properties.
- Prefer `Error` instances for thrown errors; do not throw strings or arbitrary objects.
- Use lint rules and formatting already configured by the project. Do not add overlapping formatters without need.

## Common anti-patterns

- `as any` to bypass a type error.
- `!` to silence a nullability error without proving non-nullness.
- Duplicating types already inferable from Zod, Prisma, React, or another source of truth.
- Using `string` for finite domain states that should be a literal union.
- Assuming a value from JSON, a URL, or a browser API has the declared type.
- Exposing database-generated or internal types directly as public API contracts without reviewing fields.
- Using `@ts-ignore`; if suppression is truly required, prefer a narrowly scoped `@ts-expect-error` with an explanation.

## Required agent workflow

Before editing:
1. Read `tsconfig.json`, lint configuration, package manifest, and nearby code.
2. Check the installed TypeScript version and relevant library declarations.
3. Identify whether code runs on the server, browser, edge runtime, or multiple environments.
4. Inspect existing domain types and validation schemas before creating new ones.

After editing:
1. Run the repository's type-check script, or `npx tsc --noEmit` if no script exists and the project supports it.
2. Run lint and relevant tests.
3. Do not claim a check passed unless it was executed.
4. Report any remaining type assertions, suppressions, or assumptions.

## Official documentation

- Handbook: https://www.typescriptlang.org/docs/handbook/intro.html
- Everyday Types: https://www.typescriptlang.org/docs/handbook/2/everyday-types.html
- Narrowing: https://www.typescriptlang.org/docs/handbook/2/narrowing.html
- Creating Types from Types: https://www.typescriptlang.org/docs/handbook/2/types-from-types.html
- Generics: https://www.typescriptlang.org/docs/handbook/2/generics.html
- Functions: https://www.typescriptlang.org/docs/handbook/2/functions.html
- Modules: https://www.typescriptlang.org/docs/handbook/modules/introduction.html
- TSConfig Reference: https://www.typescriptlang.org/tsconfig
- Choosing Compiler Options: https://www.typescriptlang.org/docs/handbook/modules/guides/choosing-compiler-options.html
