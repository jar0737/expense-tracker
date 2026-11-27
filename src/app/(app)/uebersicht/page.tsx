import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Übersicht" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Übersicht"
      intro="Ausgaben, Budget und Prognose des Monats auf einen Blick."
    />
  );
}
