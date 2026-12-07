import type { Metadata } from "next";
import { BudgetsPage } from "@/components/budgets/BudgetsPage";
import { currentTime } from "@/lib/clock";
import { monthOf } from "@/lib/dates";

export const metadata: Metadata = { title: "Budgets" };

/** Budgets and categories after Budgets.dc.html; the layout checks the session. */
export default function Page() {
  return <BudgetsPage month={monthOf(currentTime())} />;
}
