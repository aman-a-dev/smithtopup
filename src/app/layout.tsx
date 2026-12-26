import "./globals.css";
import { Toaster } from "@/components/ui/toast"
import Script from "next/script";
import { TelegramInit } from "@/components/common/telegram-init";
import { ThemeProvider } from "@/components/common/context";
import { Sora } from "next/font/google";

export const sora = Sora({
  subsets: ["latin"],
  variable: "--font-heading",
  weight: ["400", "600", "700", "800"],
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${sora.variable}`}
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
