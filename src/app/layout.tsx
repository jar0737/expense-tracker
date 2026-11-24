import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Expenses Tracker",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Pages are rendered per request, because their scripts carry the nonce of src/proxy.ts.
  await connection();
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
