"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { isActive, NAV_ITEMS } from "./nav";
import { Wordmark } from "./Wordmark";

export interface ShellUser {
  name: string;
}

export function SignOut({ className }: { className?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy || undefined}
      className={cn(
        "min-h-11 text-left text-[13px] text-text-2 underline decoration-line-strong underline-offset-4 hover:text-text",
        className,
      )}
      onClick={async () => {
        setBusy(true);
        const { error } = await authClient.signOut();
        if (error) {
          setBusy(false);
          toast("Abmelden hat nicht geklappt. Bitte versuche es noch einmal.", "error");
          return;
        }
        router.replace("/anmelden");
        router.refresh();
      }}
    >
      Abmelden
    </button>
  );
}

/** Navigation on the left from 768 px on, as in Sidebar.dc.html. */
function Sidebar({ user, pathname }: { user: ShellUser; pathname: string }) {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-line bg-nav py-6 md:flex"
    >
      <Link href="/uebersicht" className="mx-5 rounded-cell">
        <Wordmark stacked />
      </Link>
      <div className="px-5">
        <Link href="/erfassen" className={cn(buttonClasses("primary"), "w-full")}>
          <Icon name="plus" size={16} strokeWidth={2.6} />
          Buchung erfassen
        </Link>
      </div>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 px-3">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[46px] items-center gap-3 rounded-cell px-4 text-[14.5px] transition-colors duration-150",
                  active
                    ? "bg-raised font-semibold text-text"
                    : "font-medium text-text-2 hover:bg-raised/60 hover:text-text",
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-full bg-primary"
                  />
                )}
                <Icon name={item.icon} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex items-center gap-3 border-t border-line px-5 pt-4">
        <span
          aria-hidden="true"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-raised font-bold"
        >
          {user.name.charAt(0).toUpperCase()}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{user.name}</span>
          <SignOut className="min-h-0" />
        </div>
      </div>
    </nav>
  );
}

/** Tab bar at the bottom under 768 px, with the „+“ in the middle, as in M_Uebersicht.dc.html. */
function TabBar({ pathname }: { pathname: string }) {
  const tabs = NAV_ITEMS.filter((item) => item.mobile);
  const tab = (item: (typeof tabs)[number]) => {
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-cell text-[11px]",
          active ? "font-semibold text-text" : "font-medium text-text-2",
        )}
      >
        {active && (
          <span aria-hidden="true" className="absolute top-0 h-[3px] w-8 rounded-full bg-primary" />
        )}
        <Icon name={item.icon} size={22} />
        {item.label}
      </Link>
    );
  };
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center border-t border-line bg-glass px-1 pb-[max(10px,env(safe-area-inset-bottom))] backdrop-blur-[16px] md:hidden"
    >
      {tabs.slice(0, 2).map(tab)}
      <Link
        href="/erfassen"
        aria-label="Buchung erfassen"
        className="-mt-5 mx-2 inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-ink shadow-[var(--shadow-float)]"
      >
        <Icon name="plus" size={24} strokeWidth={2.6} />
      </Link>
      {tabs.slice(2).map(tab)}
    </nav>
  );
}

export function AppShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-dvh">
      <a
        href="#inhalt"
        className="fixed top-3 left-3 z-[70] -translate-y-24 rounded-control bg-text px-4 py-2 font-semibold text-bg focus-visible:translate-y-0"
      >
        Zum Inhalt springen
      </a>
      <Sidebar user={user} pathname={pathname} />
      <main id="inhalt" className="min-w-0 flex-1 pb-28 md:pb-0">
        {children}
      </main>
      <TabBar pathname={pathname} />
    </div>
  );
}
