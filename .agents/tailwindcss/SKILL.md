---
name: tailwindcss-v4-project-best-practices
description: Tailwind CSS v4 utility, CSS-first configuration, responsive design, theme, and source-detection rules for this project. Use when styling or refactoring UI and global CSS.
---

# Tailwind CSS v4 Best Practices

## Project compatibility

- The project declares `tailwindcss: ^4` and `@tailwindcss/postcss: ^4`.
- This is Tailwind CSS v4, not v3. Verify the exact resolved version in the lockfile.
- Read `postcss.config.*`, the global stylesheet, `components.json`, and existing design tokens before changing setup.
- Do not apply v3 setup instructions (`@tailwind` layer directives, `npx tailwindcss init -p`, content globs in a config file) to this v4 project unless intentionally using a documented compatibility path.

## CSS-first configuration

- Import Tailwind with `@import "tailwindcss";` in the project's main stylesheet.
- Configure the PostCSS integration using `@tailwindcss/postcss` in the existing PostCSS config.
- Prefer CSS-first configuration with `@theme`, `@theme inline`, `@utility`, `@variant`, `@custom-variant`, and `@source` where appropriate.
- Define reusable design tokens in CSS instead of scattering arbitrary values across components.
- Use `@theme` for tokens that should create Tailwind utility APIs. Use ordinary CSS custom properties for runtime values that do not need utility generation.
- Do not create a `tailwind.config.js` just because an older tutorial has one. Tailwind v4 can still load legacy JS config in supported cases, but it is not automatically detected; use `@config` only when the project genuinely needs it.
- Keep one clear source of truth for colors, typography, spacing, radii, shadows, and breakpoints.

## Utility class composition

- Prefer standard utilities for common styling and semantic component variants for repeated patterns.
- Use arbitrary values for unique design requirements, not to recreate values already represented by theme tokens.
- Keep class lists readable and group related utilities consistently (layout, sizing, spacing, typography, color, effects, states).
- Use the project's `cn` helper and class-variance-authority patterns if already present. Do not introduce a second class-merging utility.
- Avoid conflicting utilities whose winner depends on class ordering.
- Do not dynamically build partial class names such as `bg-${color}-500`; Tailwind scans source as text and may not detect them. Use complete class strings or explicit maps.
- Keep conditional classes explicit and statically discoverable.
- Extract a component or variant when a repeated class pattern represents a reusable design concept. Do not abstract every one-off element.

## Responsive design

- Use mobile-first styles: unprefixed utilities define the base layout, then breakpoint variants enhance it.
- Use breakpoints intentionally; do not add a breakpoint override for every small visual difference.
- Prefer fluid sizing (`min()`, `max()`, `clamp()`) and grid/flex behavior when it makes layouts adapt naturally.
- Test narrow mobile widths, tablet widths, desktop, and large screens.
- Avoid fixed widths that cause horizontal overflow. Use `min-w-0`, wrapping, `max-w-*`, and responsive grid patterns where needed.
- Use container queries when a component's layout depends on its own available space rather than the viewport.

## States and accessibility

- Include hover, focus-visible, active, disabled, invalid, and selected states when relevant.
- Do not communicate state through color alone.
- Ensure text/background contrast and visible keyboard focus.
- Use semantic HTML; Tailwind classes do not make an inaccessible element accessible.
- Respect `prefers-reduced-motion` for animated transitions.
- Avoid disabling outlines globally. Use clear `focus-visible` styling.
- Ensure interactive targets are usable on touch devices, not only hover.

## Design tokens and theming

- Prefer semantic tokens such as background, foreground, primary, muted, border, input, and ring over hard-coded colors in reusable components.
- In shadcn-based projects, align Tailwind theme tokens with the CSS variables in the project's global stylesheet.
- Use OKLCH or the project's established color format consistently.
- For dark mode, override semantic CSS variables in the configured dark selector or variant. Avoid maintaining unrelated light/dark color definitions in every component.
- Do not rename or remove theme tokens without searching all their usages.
- Use `@theme inline` when a utility should reference an existing CSS variable rather than registering a separate static value.

## Source detection and monorepos

- Tailwind v4 automatically detects class names in source files, subject to its documented ignore rules.
- If classes in an external package or ignored directory are missing, register that source with `@source`.
- Use `source("...")` or explicit `@source` paths for monorepo setups where the default working directory is not correct.
- Use `@source not` to exclude known paths when useful.
- Do not assume files in `node_modules` are scanned automatically.
- Keep complete utility class names in source so the scanner can find them.

## Animation and effects

- Prefer transform and opacity transitions for common UI motion.
- Avoid animating expensive properties such as large blur, box-shadow, or layout dimensions continuously.
- Use `transition-*`, `duration-*`, and easing utilities for simple interactions; use Motion for complex choreography, gestures, and layout transitions.
- Do not add `will-change` everywhere; apply it only after profiling or when a known animation benefits.
- Avoid excessive backdrop blur, huge shadows, and unnecessary filters on mobile.

## Common mistakes to avoid

- Mixing Tailwind v3 config examples with v4 CSS-first configuration.
- Adding partial/dynamic class names that the scanner cannot detect.
- Defining the same color or spacing token in multiple places.
- Using arbitrary values instead of existing semantic tokens.
- Overusing `!important` or important modifiers to compensate for conflicting styles.
- Styling only hover states and forgetting keyboard focus.
- Applying global selectors that unexpectedly affect third-party components.
- Assuming a class exists without checking the installed Tailwind version and generated CSS.

## Required agent workflow

1. Inspect the global CSS, PostCSS config, `components.json`, and existing component styles.
2. Confirm Tailwind v4 and the resolved package version from the lockfile.
3. Reuse existing tokens and conventions before adding new ones.
4. Test responsive and interactive states.
5. Run the production build to catch CSS processing and source-detection issues.
6. If a class does not render, inspect source detection and generated CSS before inventing a workaround.

## Official documentation

- Documentation: https://tailwindcss.com/docs
- Installation with Next.js: https://tailwindcss.com/docs/installation/framework-guides/nextjs
- Functions and Directives: https://tailwindcss.com/docs/functions-and-directives
- Theme Variables: https://tailwindcss.com/docs/theme
- Responsive Design: https://tailwindcss.com/docs/responsive-design
- Hover, Focus, and Other States: https://tailwindcss.com/docs/hover-focus-and-other-states
- Detecting Classes in Source Files: https://tailwindcss.com/docs/detecting-classes-in-source-files
- Adding Custom Styles: https://tailwindcss.com/docs/adding-custom-styles
