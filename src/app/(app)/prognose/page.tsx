import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Prognose" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Prognose"
      intro="Wohin deine Ausgaben und Sparziele in den nächsten Monaten laufen."
    />
  );
}
