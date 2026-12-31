---
name: shadcn-ui-project-best-practices
description: Project-aware shadcn/ui component, CLI, theming, composition, and accessibility guidance. Use when adding, customizing, or reviewing shadcn components and design-system code.
---

# shadcn/ui Best Practices

## Project compatibility

- The project declares `shadcn: ^4.21.0`, Tailwind CSS `^4`, React `19.2.8`, and `@base-ui/react: ^1.8.0`.
- Confirm exact resolved versions in the lockfile before relying on patch-level behavior.
- shadcn/ui is a component source and tooling approach: generated components are copied into the application and are intended to be inspected and owned by the project.
- This repository has Base UI installed. Inspect `components.json` to confirm whether shadcn is configured with the Base UI (`base`) primitive set. Do not silently generate Radix-based components into a Base UI project.
- Read the actual `components.json`, global CSS, `lib/utils.ts`, and existing `components/ui/*` files before generating or changing components.

## Configuration and CLI

- Treat `components.json` as the CLI's project contract: inspect style, base, RSC, TSX, Tailwind CSS path, CSS variables, aliases, prefix, and icon library.
- For Tailwind v4, the `tailwind.config` path is normally blank; the CSS file path is important.
- Keep aliases in `components.json` aligned with `tsconfig.json` or the project's package imports.
- Use the package manager already used by the repository.
- Before using a CLI flag, check `npx shadcn --help` or the official CLI docs for the installed version.
- Prefer adding a component with the CLI when it matches the project setup, then inspect and adapt the generated source.
- Do not overwrite customized components or reinitialize the project without explicit approval.
- Review registry code before adding it. Third-party registries are not automatically official or safe.

## Component architecture

- Reuse installed components before creating duplicates.
- Keep application-specific business logic outside generic UI primitives.
- Keep primitive components small and composable; build domain-specific components on top of them.
- Preserve the generated component's accessibility behavior, keyboard interactions, focus handling, and data attributes.
- Prefer semantic HTML elements: buttons for actions, links for navigation, labels for form controls, and headings in a logical hierarchy.
- Do not turn a non-interactive element into a button-like control using styling alone.
- Use the project's configured icon library. This project declares `@tabler/icons-react`; do not assume `lucide-react` is installed or switch icon systems without checking the configuration.
- Use the existing `cn` helper and variant patterns. Avoid adding a second class-merging abstraction.

## Base UI integration

- If `components.json` selects Base UI, generated components should use Base UI primitives and their documented API.
- Do not mix Base UI and Radix primitive props, event contracts, or composition patterns.
- Base UI is headless; the shadcn component layer provides the project's visual design.
- Keep Base UI state attributes and generated `data-slot` attributes where the component uses them; they are useful styling hooks and may be relied on by selectors.
- For custom rendering, ensure refs and props reach the actual DOM element.
- Test menus, dialogs, popovers, selects, and tooltips with keyboard navigation and focus return.

## Styling and design system

- Prefer CSS variables and semantic theme tokens for reusable components.
- Use tokens such as `bg-background`, `text-foreground`, `bg-primary`, `text-primary-foreground`, `border-border`, and `ring-ring` when they exist in the project's theme.
- Keep light and dark mode changes in the token layer rather than duplicating component classes.
- Preserve the established radius, spacing, typography, and color scale.
- Use Tailwind v4 CSS-first conventions. Do not copy Tailwind v3 setup instructions into this project.
- Use `data-slot` and Base UI state attributes to target component parts and states rather than brittle descendant selectors.
- Avoid hard-coded colors in shared components unless the design specifically requires a one-off brand color.

## Forms

- Every input needs a programmatic accessible name.
- Associate labels, descriptions, and error messages with the relevant field.
- Use native form semantics and browser validation where appropriate.
- Validate data on the server; client-side validation is for feedback, not security.
- Show pending, success, and error states.
- Prevent duplicate submission when an operation is in progress.
- Ensure errors are understandable and associated with the relevant input.
- Use the project's chosen validation library (Zod 4 is declared) and form library if one is already installed; do not add a competing stack casually.

## Accessibility and interaction

- Preserve keyboard support, focus visibility, and logical focus order.
- Dialogs must have an accessible title/description strategy and return focus appropriately.
- Menus and listboxes should follow the expected keyboard interaction pattern; do not rebuild them with click handlers on arbitrary divs.
- Ensure disabled and loading states are communicated semantically.
- Check color contrast and reduced-motion behavior.
- Test at mobile sizes and with touch input.
- Do not remove ARIA attributes or event handlers without understanding why the primitive provides them.

## Updating components

- Before replacing a component, inspect its local modifications and all imports/usages.
- Avoid broad search-and-replace on generated components.
- Keep public component props stable where possible.
- When changing a shared primitive, test all call sites and visual states.
- Avoid editing `node_modules`; customize source files in the repository.

## Required agent workflow

1. Inspect `components.json`, aliases, global CSS, utility helpers, and existing UI components.
2. Confirm the configured primitive base and icon library.
3. Search for an existing component before adding one.
4. Use official docs and installed package declarations for API details.
5. Implement the smallest consistent change.
6. Test keyboard, focus, responsive, loading, empty, error, and disabled states as applicable.
7. Run type-check, lint, and production build when available.

## Official documentation

- Official resources: https://ui.shadcn.com/docs/official
- Documentation: https://ui.shadcn.com/docs
- CLI: https://ui.shadcn.com/docs/cli
- components.json: https://ui.shadcn.com/docs/components-json
- Theming: https://ui.shadcn.com/docs/theming
- Tailwind v4: https://ui.shadcn.com/docs/tailwind-v4
- Manual installation: https://ui.shadcn.com/docs/installation/manual
- Dark mode: https://ui.shadcn.com/docs/dark-mode
