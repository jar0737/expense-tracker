import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Providers } from "@/components/Providers";
import { AppShell } from "@/components/shell/AppShell";
import { HelpProvider } from "@/components/help/HelpTip";
import { ThemeSync } from "@/components/shell/ThemeSync";
import { auth } from "@/server/auth/auth";
import { getProfile } from "@/server/services/profile";

/** The signed-in part of the app. The proxy only looks at the cookie; this checks the session. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/anmelden");
  if (!session.user.emailVerified) redirect("/email-bestaetigen");

  const { user, settings } = await getProfile(session.user.id);
  return (
    <Providers>
      <AppShell user={{ name: user.firstName || user.name }}>
        <ThemeSync setting={settings?.theme ?? "DARK"} />
        <HelpProvider show={settings?.showHelp ?? true}>{children}</HelpProvider>
      </AppShell>
    </Providers>
  );
}
