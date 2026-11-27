import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Buchungen" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Buchungen"
      intro="Alle Einnahmen und Ausgaben, mit Suche und Filtern."
    />
  );
}
