import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EntryPage } from "@/components/transactions/EntryPage";
import { currentTime } from "@/lib/clock";
import { berlinDay } from "@/lib/dates";
import { auth } from "@/server/auth/auth";
import { listCategories } from "@/server/services/categories";

export const metadata: Metadata = { title: "Buchung erfassen" };

/** Entering bookings after Erfassen.dc.html and M_Erfassen.dc.html. */
export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/anmelden?weiter=/erfassen");
  const categories = await listCategories(session.user.id);
  return (
    <EntryPage
      categories={JSON.parse(JSON.stringify(categories))}
      today={berlinDay(currentTime())}
    />
  );
}
