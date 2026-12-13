"use client"

import {
  ThemeProvider as NextThemesProvider,
  useTheme as useNextTheme,
  type ThemeProviderProps,
} from "next-themes"

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider
      // Tailwind v4 class-based dark mode
      attribute="class"
      defaultTheme="system"
      enableSystem
      // Matches the key AnimatedThemeToggler falls back to when uncontrolled
      storageKey="theme"
      {...props}
    >
      {children}
    </NextThemesProvider>
  )
}

export function useTheme() {
  return useNextTheme()
}

export type { ThemeProviderProps }