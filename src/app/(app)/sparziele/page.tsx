import type { Metadata } from "next";
import { GoalsPage } from "@/components/goals/GoalsPage";

export const metadata: Metadata = { title: "Sparziele" };

/** Savings goals after Sparziele.dc.html; the layout checks the session. */
export default function Page() {
  return <GoalsPage />;
}
