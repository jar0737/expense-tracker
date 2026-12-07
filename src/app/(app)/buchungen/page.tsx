import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TransactionsPage } from "@/components/transactions/TransactionsPage";
import { currentTime } from "@/lib/clock";
import { monthOf } from "@/lib/dates";
import { auth } from "@/server/auth/auth";
import { listCategories } from "@/server/services/categories";

export const metadata: Metadata = { title: "Buchungen" };

/** The bookings after Buchungen.dc.html. Filters live in the URL. */
export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/anmelden?weiter=/buchungen");
  const currentMonth = monthOf(currentTime());
  const categories = await listCategories(session.user.id);
  return (
    <Suspense>
      <TransactionsPage
        categories={JSON.parse(JSON.stringify(categories))}
        currentMonth={currentMonth}
      />
    </Suspense>
  );
}
