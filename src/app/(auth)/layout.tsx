import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AuthAside } from "@/components/auth/AuthAside";
import { Providers } from "@/components/Providers";
import { Wordmark } from "@/components/shell/Wordmark";
import { auth } from "@/server/auth/auth";

/** Login, registration and password pages: the message on the left, the form on the right. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/uebersicht");

  return (
    <Providers>
      <div className="grid min-h-dvh bg-bg md:grid-cols-[1.2fr_1fr]">
        {/* On a phone the form comes first; the message follows below it. */}
        <main className="flex items-center justify-center p-[clamp(24px,5vw,64px)] md:order-2">
          <div className="w-full max-w-[400px]">
            {/* On a phone the brand comes first, above the form. */}
            <Wordmark className="mb-6 md:hidden" />
            {children}
          </div>
        </main>
        <AuthAside />
      </div>
    </Providers>
  );
}
