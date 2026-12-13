import "./globals.css";
import { Toaster } from "@/components/ui/toast"
import Script from "next/script";
import { TelegramInit } from "@/components/common/telegram-init";
import { ThemeProvider } from "@/components/common/context";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col pb-30">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
      <TelegramInit />
    </html>
  );
}