---
name: base-ui-react-project-best-practices
description: Base UI React headless component guidance for composition, styling, accessibility, forms, state, and TypeScript. Use when building or customizing components based on @base-ui/react.
---

# Base UI React Best Practices

## Project compatibility

- The project declares `@base-ui/react: ^1.8.0`. Confirm the exact resolved version in the lockfile.
- Base UI is a headless React component library: it provides interaction behavior and accessibility without prescribing visual styling.
- Use the installed `@base-ui/react` package and its documented exports. Do not mix APIs from Radix UI, Reach UI, or older Base UI releases.
- Check the official component API reference for the exact component, part, prop, state, data attribute, and CSS variable before using it.
- If shadcn/ui is configured with the Base UI base, preserve that primitive choice when adding or editing components.

## Component architecture and imports

- Import components from their documented package entry points, for example `@base-ui/react/dialog` or `@base-ui/react/menu`.
- Use the compound component structure shown in the component's official docs (for example Root, Trigger, Portal, Popup, and related parts).
- Prefer Base UI's built-in behavior over hand-rolled click handlers, focus traps, keyboard navigation, or positioning logic.
- Keep domain-specific business logic outside generic primitive wrappers.
- Do not assume every component uses the same part names or props. Read each component's API reference.
- Use controlled state (`open`, `onOpenChange`, value callbacks) when application state must own the component; otherwise prefer the component's uncontrolled defaults.
- Avoid duplicating internal state in React when Base UI already manages the interaction state.

## Composition and custom rendering

- Use the documented `render` prop to render a custom element or component where supported.
- A custom component used through `render` must forward its ref and spread all received props onto the actual underlying DOM node.
- Do not swallow event handlers, `aria-*` attributes, `data-*` attributes, IDs, or refs supplied by Base UI.
- When composing nested triggers, ensure the intended event and focus behavior is preserved.
- Use the `asChild` patterns of other libraries only if that API is explicitly supported by the specific Base UI component; do not assume Radix compatibility.
- Prefer small wrapper components with well-defined prop types.

## Styling

- Base UI does not include component styles. Style the rendered elements using the project's Tailwind CSS v4 utilities or existing CSS system.
- Use `className` and `style` props on the documented parts.
- Where supported, use state-aware `className` or `style` callbacks.
- Prefer documented data attributes such as open, closed, checked, disabled, highlighted, or selected states when styling.
- Check each component's API for the exact data attributes; do not guess attribute names.
- Use exposed CSS variables for dynamic dimensions and positioning (for example available popup height or anchor width) instead of hard-coded measurements.
- Keep styles in the application's component source, not in `node_modules`.
- Use semantic design tokens from the project's theme rather than hard-coded colors in reusable primitives.
- Check portal stacking contexts and clipping when styling popups, dialogs, and menus.

## Portals and layering

- Base UI uses portals for popup-like components such as Dialog and Popover.
- Inspect the app's root layout and stacking contexts.
- Follow the official setup recommendation for an isolated application root when needed so portaled content appears above page content.
- Avoid arbitrary high z-index values as a substitute for understanding stacking contexts.
- Test nested dialogs/popovers, scroll containers, and overflow-hidden ancestors.
- Check platform-specific behavior when a backdrop must cover the visual viewport.

## Accessibility

- Accessibility is a core part of Base UI. Preserve its roles, ARIA attributes, keyboard interactions, pointer behavior, and focus management.
- Do not remove accessibility props or replace a semantic control with a generic div.
- Ensure every input-like control has an accessible name using the documented Field.Label or native label strategy.
- Provide accessible titles and descriptions for dialogs and other announced surfaces.
- Verify keyboard behavior: Tab, Shift+Tab, arrows, Home, End, Enter, Space, and Escape as appropriate for the component.
- Ensure focus returns to the trigger after closing overlays when expected.
- Make disabled, invalid, selected, and expanded states perceivable.
- Do not rely on color alone to communicate state.
- Test with keyboard-only navigation and at least one screen reader when possible.

## Forms

- Base UI form controls integrate with native constraint validation.
- Use Field components and the documented labeling strategy for each control.
- Associate help text and validation messages with the correct control.
- Use the component's documented `name`, `value`, `defaultValue`, and change callback behavior.
- Integrate with React Hook Form or TanStack Form only if the project already uses it or there is a clear requirement; do not add another form library casually.
- Validate trusted business rules on the server regardless of browser/native validation.
- Provide pending, success, and error feedback for submissions.

## TypeScript

- Use Base UI's exported component namespace types when wrapping components (for example `Component.Root.Props` and `Component.Root.State` where documented).
- Preserve generic component types and callback parameter types instead of widening to `any`.
- Use the `State` type for state-aware render callbacks where the API documents it.
- Avoid manually duplicating Base UI prop definitions.
- Do not cast custom components to bypass missing refs or prop errors; implement correct ref forwarding and prop spreading.
- Check installed `.d.ts` declarations if live documentation and package behavior appear different.

## Testing and common mistakes

- Test open/close behavior, controlled and uncontrolled usage, focus management, keyboard interactions, and outside-click behavior.
- Test portals in the actual app layout, not only an isolated component story.
- Test at mobile breakpoints and with touch input.
- Avoid nesting interactive controls incorrectly (for example, a button inside another button).
- Avoid adding custom focus traps or keyboard handlers that conflict with Base UI.
- Avoid styling against undocumented internal DOM structure.
- Do not assume every part accepts `className`; check the API.
- Do not remove the library's event handlers when composing a custom render component.

## Required agent workflow

1. Inspect `@base-ui/react` version, current component wrappers, and the app's portal/root layout.
2. Read the official API reference for the exact component.
3. Reuse existing shadcn/Base UI wrappers if present.
4. Preserve refs, props, ARIA attributes, and state data attributes.
5. Style using documented hooks and existing design tokens.
6. Test keyboard, focus, pointer, touch, form validation, and portal layering.
7. Run type checks, lint, and production build.

## Official documentation

- Overview: https://base-ui.com/react/overview/about
- Quick start: https://base-ui.com/react/overview/quick-start
- Components: https://base-ui.com/react/components
- Accessibility: https://base-ui.com/react/overview/accessibility
- Composition: https://base-ui.com/react/handbook/composition
- Styling: https://base-ui.com/react/handbook/styling
- Forms: https://base-ui.com/react/handbook/forms
- TypeScript: https://base-ui.com/react/handbook/typescript
