import type { IconName } from "@/components/ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Shown in the tab bar under 768 px, as in M_Uebersicht.dc.html. */
  mobile?: boolean;
}

/** The main navigation in the order of Sidebar.dc.html. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/uebersicht", label: "Übersicht", icon: "overview", mobile: true },
  { href: "/buchungen", label: "Buchungen", icon: "list", mobile: true },
  { href: "/erfassen", label: "Erfassen & Belege", icon: "receipt" },
  { href: "/budgets", label: "Budgets", icon: "budgets" },
  { href: "/auswertung", label: "Auswertung", icon: "analysis" },
  { href: "/prognose", label: "Prognose", icon: "forecast", mobile: true },
  { href: "/sparziele", label: "Sparziele", icon: "goals" },
  { href: "/konto", label: "Konto", icon: "account", mobile: true },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
