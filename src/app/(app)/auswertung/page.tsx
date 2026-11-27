import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Auswertung" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Auswertung"
      intro="Wie sich deine Ausgaben über die Monate entwickeln."
    />
  );
}
