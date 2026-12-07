import type { Metadata } from "next";
import { Suspense } from "react";
import { AnalysisPage } from "@/components/analysis/AnalysisPage";
import { currentTime } from "@/lib/clock";
import { monthOf } from "@/lib/dates";

export const metadata: Metadata = { title: "Auswertung" };

/** Analysis after Auswertung.dc.html; the period is in the URL: /auswertung?zeitraum=12. */
export default function Page() {
  return (
    <Suspense>
      <AnalysisPage currentMonth={monthOf(currentTime())} />
    </Suspense>
  );
}
