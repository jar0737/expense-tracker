import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { THEME_COOKIE, themeFromSetting } from "@/lib/theme";
import "./globals.css";

const satoshi = localFont({
  src: "./fonts/Satoshi-Variable.woff2",
  weight: "300 900",
  display: "swap",
  variable: "--font-satoshi",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: { default: "Expenses Tracker", template: "%s · Expenses Tracker" },
  description: "Erfasse Ausgaben, setz Budgets und sieh heute, wo dein Monat endet.",
};

export const viewport: Viewport = {
  themeColor: "#050811",
  colorScheme: "dark light",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Pages are rendered per request, because their scripts carry the nonce of src/proxy.ts.
  await connection();
  const theme = themeFromSetting((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="de" data-theme={theme} className={`${satoshi.variable} ${jetbrains.variable}`}>
      <body>
        {/* Providers sit in the layouts that need them, so the start page ships without them. */}
        {children}
      </body>
    </html>
  );
}
