import type { Metadata } from "next";
import { Suspense } from "react";
import { ForecastPage } from "@/components/analysis/ForecastPage";
import { currentTime } from "@/lib/clock";
import { monthOf } from "@/lib/dates";

export const metadata: Metadata = { title: "Prognose" };

/** Forecast after Prognose.dc.html; the horizon is in the URL: /prognose?monate=6. */
export default function Page() {
  return (
    <Suspense>
      <ForecastPage currentMonth={monthOf(currentTime())} />
    </Suspense>
  );
}
