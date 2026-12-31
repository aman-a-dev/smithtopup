---
name: motion-react-project-best-practices
description: Motion for React animation, gesture, layout, scroll, performance, and accessibility guidance for this project. Use when implementing or reviewing animations and interactive transitions.
---

# Motion for React Best Practices

## Project compatibility

- The project declares `motion: ^13.2.0`. Confirm the exact resolved package version in the lockfile.
- This is the `motion` package (Motion for React), not an instruction to install or import the legacy `framer-motion` package.
- Use imports from `motion/react` for Client Components and follow the official React Server Component guidance for server-rendered use.
- Do not copy old Framer Motion examples without checking whether the API and import path apply to the installed Motion version.

## Choosing the right tool

- Use CSS transitions for simple hover, focus, color, and small opacity changes.
- Use Motion for coordinated sequences, spring physics, gestures, scroll-linked effects, layout changes, and enter/exit transitions.
- Do not animate every element. Motion should clarify hierarchy, state changes, and feedback.
- Prefer short, purposeful transitions. Avoid delaying access to important content.

## Component and import strategy

- Import React APIs from `motion/react` in client-side React code.
- For Next.js Server Components, check the current Motion documentation for `motion/react-client` and the installed package's support before using it.
- Keep interactive animation logic inside a small Client Component boundary.
- Use `LazyMotion` and feature loading when bundle size matters and the chosen API supports it.
- Do not add `"use client"` to an entire route just to animate one small child component.

## Animation patterns

- Prefer declarative `initial`, `animate`, `exit`, `transition`, and `variants` over imperative animation code for ordinary UI.
- Use variants to coordinate parent/child sequences and reuse named visual states.
- Use `AnimatePresence` for exit animations when elements are removed from the React tree; verify the current API and component placement rules.
- Use spring transitions for natural movement when appropriate; use duration/easing transitions for simple UI feedback.
- Keep animation values deterministic and avoid tying React state updates to every animation frame.
- Use `layout` for genuine layout transitions and `layoutId` for shared-element transitions. Apply them only where the visual continuity helps users understand a state change.
- Be careful with nested layout animations, scroll containers, transforms, and elements whose dimensions change frequently.
- For list reordering, use stable React keys.

## Gestures

- Use Motion's documented hover, tap, focus, pan, drag, and in-view gesture APIs.
- Use `whileHover`, `whileTap`, `whileFocus`, `whileDrag`, and `whileInView` when their semantics fit.
- Do not rely on hover as the only way to reveal controls; touch and keyboard users need equivalent access.
- Keep drag interactions constrained and provide a clear completion/cancel affordance.
- Avoid hijacking native scrolling or text selection.
- Use `useDragControls` or other advanced APIs only after checking the installed version's documentation.
- Ensure interactive gesture targets remain real semantic controls when they trigger actions.

## Scroll animation

- Use `whileInView` for reveal-on-scroll effects. Set viewport options such as `once` when the effect should not replay.
- Use `useScroll` and MotionValues for progress indicators or parallax tied to scroll position.
- Avoid excessive parallax and large movement that can disorient users.
- Do not create a scroll-linked animation if a simple sticky element or CSS effect is sufficient.
- Check nested scroll roots and target refs when animating inside scroll containers.
- Avoid expensive React state updates on every scroll tick; keep animation values in MotionValues.

## Performance

- Prefer transform and opacity animations; they are generally more efficient than animating layout-affecting properties.
- Avoid continuously animating width, height, top, left, large shadows, blur, and filters unless necessary.
- Use `will-change` sparingly and only for known bottlenecks.
- Avoid mounting many off-screen animated components unnecessarily.
- Reduce animation complexity on low-powered devices when appropriate.
- Profile before adding optimizations or custom animation engines.
- Avoid unnecessary rerenders caused by recreating large variant objects or updating state every frame.

## Accessibility and reduced motion

- Respect the operating system's reduced-motion preference.
- Use `MotionConfig` with the documented reduced-motion behavior or `useReducedMotion` for custom alternatives.
- For reduced-motion users, remove or simplify large transforms, parallax, and spatial movement; retain necessary state feedback with opacity or instant changes.
- Do not autoplay attention-grabbing or looping motion without a user benefit and a way to stop it.
- Never make animation the only way to communicate success, failure, selection, or navigation.
- Ensure focus is not lost or obscured during animated dialogs and menus.
- Keep motion from delaying keyboard interaction or blocking content.

## Next.js and hydration

- Keep browser-dependent animation logic in Client Components.
- Avoid reading `window`, `document`, or layout measurements during server rendering.
- Prevent hydration mismatches by using stable initial render values.
- Be careful with viewport-dependent initial states; use Motion's in-view APIs rather than assuming a viewport size on the server.
- Test route transitions and conditional mounting with React Strict Mode enabled.

## Common mistakes

- Importing from `framer-motion` when the project uses `motion`.
- Making a whole page a Client Component for a small animation.
- Animating layout properties continuously.
- Using hover-only interactions.
- Ignoring reduced-motion preferences.
- Using unstable list keys with exit/reorder animations.
- Triggering React state updates on every animation frame.
- Adding complex motion where CSS is enough.

## Required agent workflow

1. Inspect the installed Motion version and existing animation patterns.
2. Decide whether CSS or Motion is appropriate.
3. Keep the client boundary small.
4. Implement reduced-motion behavior.
5. Test mouse, keyboard, touch, narrow screens, and conditional unmounting.
6. Check performance on a representative mobile device.
7. Run type checks and production build.

## Official documentation

- Motion for React: https://motion.dev/docs/react
- Motion component: https://motion.dev/docs/react-motion-component
- Animation: https://motion.dev/docs/react-animation
- Gestures: https://motion.dev/docs/react-gestures
- Scroll animations: https://motion.dev/docs/react-scroll-animations
- Layout animations: https://motion.dev/docs/react-layout-animations
- Accessibility: https://motion.dev/docs/react-accessibility
- MotionConfig: https://motion.dev/docs/react-motion-config
- LazyMotion: https://motion.dev/docs/react-lazy-motion
