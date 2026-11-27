import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Erfassen & Belege" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Erfassen & Belege"
      intro="Neue Buchung erfassen und Belege hinzufügen."
    />
  );
}
