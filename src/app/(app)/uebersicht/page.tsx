import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { introCookie } from "@/components/overview/motion";
import { Overview } from "@/components/overview/Overview";
import { currentTime } from "@/lib/clock";
import { monthOf } from "@/lib/dates";
import { monthSchema } from "@/lib/validation";
import { auth } from "@/server/auth/auth";
import { getDashboard } from "@/server/services/dashboard";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Übersicht" };

/** The overview after Main.dc.html. The month is in the URL: /uebersicht?monat=2026-10. */
export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ monat?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/anmelden?weiter=/uebersicht");

  const currentMonth = monthOf(currentTime());
  const requested = monthSchema.safeParse((await searchParams).monat);
  // Months after the running one have nothing to show yet.
  const month = requested.success && requested.data <= currentMonth ? requested.data : currentMonth;

  const [dashboard, profile] = await Promise.all([
    getDashboard(session.user.id, month),
    getProfile(session.user.id),
  ]);
  const seen = (await cookies()).has(introCookie("uebersicht"));

  return (
    <Overview
      initial={JSON.parse(JSON.stringify(dashboard))}
      currentMonth={currentMonth}
      firstName={profile.user.firstName || profile.user.name}
      intro={!seen}
    />
  );
}
