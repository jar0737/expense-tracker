import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Konto" };

export default function Page() {
  return (
    <PagePlaceholder title="Konto" intro="Profil, Einstellungen, Datenexport und Konto löschen." />
  );
}
